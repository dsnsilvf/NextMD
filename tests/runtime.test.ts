import { exampleOf } from '@nextmd/components/examples';
import { describe, expect, it } from 'vitest';
import { createDefaultRegistry, allSpecs } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';
import type { RNode, RElement } from '@nextmd/core';

const registry = createDefaultRegistry();
const run = (src: string) => {
  const c = compile(src, registry);
  const rt = createRuntime(c.document, registry);
  return { c, rt, out: rt.render() };
};
const els = (nodes: RNode[]): RElement[] => nodes.filter((n): n is RElement => n.type === 'element');
const errors = (d: { severity: string }[]) => d.filter((x) => x.severity === 'error');

describe('components registry', () => {
  it('every example compiles without errors and renders', () => {
    for (const s of allSpecs) {
      const r = run(exampleOf(s));
      expect(errors(r.c.diagnostics), s.name).toEqual([]);
      expect(errors(r.out.diagnostics), s.name).toEqual([]);
    }
  });
});

describe('reactive runtime', () => {
  const calc = `@state quantity = 5
@state price = 49.90
@computed total = quantity * price
@slider("Q", bind=quantity, min=1, max=100)
@metric("Total", format.currency(total, "BRL"))
@if total > 500 {
  @alert.info("Frete grátis!")
}
@button("+", click=quantity += 100)`;
  it('computes, binds and re-renders', () => {
    const { rt, out } = run(calc);
    expect(out.diagnostics).toEqual([]);
    const metric = els(out.nodes).find((n) => n.name === 'metric')!;
    expect(String(metric.props.value)).toContain('249,50');
    expect(els(out.nodes).some((n) => n.name === 'alert.info')).toBe(false);
    (els(out.nodes).find((n) => n.name === 'button')!.props.click as () => void)();
    const out2 = rt.render();
    expect(els(out2.nodes).some((n) => n.name === 'alert.info')).toBe(true);
    const slider = els(out2.nodes).find((n) => n.name === 'slider')!;
    (slider.props.bind as { set(v: unknown): void }).set(1);
    expect(rt.snapshot().state.quantity).toBe(1);
  });
  it('supports @for with index and nested state paths', () => {
    const { rt, out } = run(`@state items = ["a","b"]
@state f = { name: "x" }
@for i, it in items {
  @badge(i + "-" + it)
}
@input("n", bind=f.name)`);
    expect(els(out.nodes).filter((n) => n.name === 'badge').map((n) => n.props.text)).toEqual(['0-a', '1-b']);
    ((els(out.nodes).find((n) => n.name === 'input')!.props.bind) as { set(v: unknown): void }).set('y');
    expect(rt.snapshot().state.f).toEqual({ name: 'y' });
  });
  it('expands user components with defaults and slots', () => {
    const { out, c } = run(`@component Product(name, price, stock=1) {
  @card {
    ### {{ name }}
    @if stock > 0 {
      @badge("Disponível", color=green)
    } @else {
      @badge("Esgotado", color=red)
    }
    @slot
  }
}

@grid(2) {
  @Product("Mouse", 129.90, 12)
  @Product("Pad", 49.9, 0) {
    extra
  }
}`);
    expect(errors(c.diagnostics)).toEqual([]);
    const badges: string[] = [];
    const walk = (ns: RNode[]) => ns.forEach((n) => { if (n.type === 'element') { if (n.name === 'badge') badges.push(String(n.props.text)); walk(n.children); } });
    walk(out.nodes);
    expect(badges).toEqual(['Disponível', 'Esgotado']);
    expect(JSON.stringify(out.nodes)).toContain('extra');
  });
  it('parses data bodies with interpolation', () => {
    const { out } = run(`@state a = 7
@chart.bar {
  Jan: {{ a }}
  Fev: 3
}`);
    expect(els(out.nodes)[0]!.data).toMatchObject({ kind: 'pairs', rows: [{ label: 'Jan', value: 7 }, { label: 'Fev', value: 3 }] });
  });
  it('preserves state across recompiles when declaration unchanged', () => {
    const a = run(`@state n = 1\n@state m = 2`).rt;
    a.store.set('n', 42);
    const c = compile(`@state n = 1\n@state m = 3`, registry);
    const b = createRuntime(c.document, registry, { preserve: a });
    expect(b.snapshot().state).toEqual({ n: 42, m: 3 });
  });
});

describe('semantic validation', () => {
  const codes = (src: string) => compile(src, registry).diagnostics.map((d) => d.code);
  it('flags unknown components with suggestion', () => {
    const d = compile('@metrc("a", 1)', registry).diagnostics[0]!;
    expect(d.code).toBe('unknown-component');
    expect(d.hint).toContain('metric');
    expect(d.span.start).toEqual({ line: 1, col: 1 });
  });
  it('flags undefined vars, bad props and types', () => {
    expect(codes('@metric("a", nope)')).toContain('undefined-variable');
    expect(codes('@badge("a", colour=red)')).toContain('unknown-prop');
    expect(codes('@progress("x")')).toContain('type-mismatch');
    expect(codes('@badge("a", color="javascript:alert(1)")')).toContain('invalid-color');
    expect(codes('@grid("x")')).toContain('type-mismatch');
  });
  it('flags bind to non-state, assignment in expressions, unknown functions', () => {
    expect(codes('@input("a", bind=zzz)')).toContain('bind-not-state');
    expect(codes('@state a = 1\n@computed b = a = 2')).toContain('assign-not-allowed');
    expect(codes('@metric("a", eval("1"))')).toContain('unknown-function');
  });
  it('detects circular computed', () => {
    expect(codes('@computed a = b + 1\n@computed b = a + 1')).toContain('circular');
  });
  it('flags state outside top level and orphan slot', () => {
    expect(codes('@card {\n  @state a = 1\n}')).toContain('decl-not-top-level');
    expect(codes('@slot')).toContain('slot-outside-component');
  });
});

describe('selective updates: parents inherit the dependencies of cached children (regression)', () => {
  it('a child served from cache still invalidates its ancestors when its own dependency changes', () => {
    const reg = createDefaultRegistry();
    const c = compile('@state open = false\n@state t = ""\n@card("c") {\n  @if open {\n    @metric("x", 1)\n  }\n  @metric("y", t)\n}', reg);
    const rt = createRuntime(c.document, reg);
    const vals = () => { const out: unknown[] = []; const w = (ns: any[]) => ns.forEach((n) => { if (n.name === 'metric') out.push(n.props.value); w(n.children ?? []); }); w(rt.render().nodes); return out; };
    expect(vals()).toEqual(['']);
    rt.store.set('open', true);          // re-resolves the card + @if branch while @metric("y") is a cache hit
    expect(vals()).toEqual([1, '']);
    rt.store.set('t', 'abc');            // y changed; its parent only ever saw it as a cache hit
    expect(vals()).toEqual([1, 'abc']);
  });
});
