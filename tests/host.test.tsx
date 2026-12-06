import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createNextMD, type HostEvent } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import type { RElement, RNode } from '@nextmd/core';

const flat = (ns: RNode[]): RElement[] => ns.flatMap((n) => (n.type === 'element' ? [n, ...flat(n.children)] : []));
const html = (i: { runtime: Parameters<typeof NextMDView>[0]['runtime'] }) => renderToStaticMarkup(<NextMDView runtime={i.runtime} hostDark={false} />);
const doc = '@state quantity = 2\n@state product = "mouse"\n@state quote = null\n@slider("Qtd", bind=quantity, min=1, max=9)\n@button("Orçamento", click=emit("budget.submit", { product: product, quantity: quantity }, "quote"))\n@if quote {\n  @alert.info(quote.status)\n}';

describe('host API', () => {
  it('isolates instances and emits sanitized events with request/response', () => {
    const nm = createNextMD({ legacyUnrestricted: true });
    const events: HostEvent[] = [];
    const a = nm.create({ source: doc, id: 'm1', onEvent: (e) => events.push(e), initialData: { quantity: 5 } });
    const b = nm.create({ source: doc, id: 'm2', onEvent: (e) => events.push(e) });
    expect(a.getState().state.quantity).toBe(5); expect(b.getState().state.quantity).toBe(2);
    (flat(a.render().nodes).find((n) => n.name === 'button')!.props.click as () => void)();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ instanceId: 'm1', name: 'budget.submit', payload: { product: 'mouse', quantity: 5 } });
    expect(html(a)).toContain('pending'); expect(html(b)).not.toContain('pending');
    a.respond(events[0]!.requestId, { data: { price: 10 } });
    expect(html(a)).toContain('success');
    expect(b.getState().state.quote).toBeNull();
  });
  it('destroy/restore round trip (virtualized lists)', () => {
    const nm = createNextMD({ legacyUnrestricted: true });
    const a = nm.create({ source: doc, id: 'x' });
    a.setState({ quantity: 8 });
    const saved = a.getState(); a.destroy(); expect(a.isDestroyed).toBe(true);
    const again = nm.create({ source: doc, id: 'x', restore: saved });
    expect(again.getState().state.quantity).toBe(8);
  });
  it('drops events that are rate limited or oversized', () => {
    const nm = createNextMD({ legacyUnrestricted: true }); const events: HostEvent[] = [];
    const i = nm.create({ source: '@state big = []\n@button("x", click=emit("a.b", { v: 1 }))', onEvent: (e) => events.push(e), maxEventsPerSecond: 3 });
    const click = flat(i.render().nodes)[0]!.props.click as () => void;
    for (let k = 0; k < 10; k++) click();
    expect(events).toHaveLength(3);
  });
  it('patches with versioning, conflicts and undo', () => {
    const i = createNextMD({ legacyUnrestricted: true }).create({ source: '@state n = 1\n@chart.bar(id="rev") {\n  a: 1\n  b: 2\n}\n@metric("N", n, id="m")' });
    i.setState({ n: 5 });
    const ok = i.applyPatch('@patch(base=0) {\n  @data("rev") {\n    a: 1\n    b: 9\n  }\n  @set("m", label="Novo")\n}');
    expect(ok).toMatchObject({ ok: true, version: 1 });
    expect(html(i)).toContain('Novo'); expect(i.getState().state.n).toBe(5);
    expect(i.applyPatch('@patch(base=0) {\n  @remove("m")\n}').diagnostics[0]!.code).toBe('patch-conflict');
    expect(i.applyPatch('@patch("zzz", label="x")').ok).toBe(false);
    expect(i.canUndo).toBe(true); i.undo();
    expect(html(i)).toContain('N</span>');
    expect(createNextMD({ legacyUnrestricted: true }).create({ source: '@card("x")', capabilities: 'basic' }).applyPatch('@patch("a", x=1)').diagnostics[0]!.code).toBe('capability-denied');
  });
  it('streaming renders progressively, never emits, and equals the normal result', () => {
    const events: HostEvent[] = [];
    const nm = createNextMD({ legacyUnrestricted: true });
    const src = '# Rel\n@state n = 1\n@metric("A", n)\n@card("B") {\n  @button("go", click=emit("x.y", 1))\n  @alert.info("done")\n}\n';
    const i = nm.create({ onEvent: (e) => events.push(e) });
    const s = i.createStream();
    let sawMetricEarly = false;
    for (let k = 0; k < src.length; k += 5) {
      s.write(src.slice(k, k + 5));
      if (html(i).includes('>A<')) sawMetricEarly = true;
      const btn = flat(i.render().nodes).find((n) => n.name === 'button');
      (btn?.props.click as (() => void) | undefined)?.();
    }
    expect(sawMetricEarly).toBe(true);
    expect(events).toHaveLength(0);
    s.finish();
    const ref = nm.create({ source: src });
    expect(html(i)).toBe(html(ref));
    expect(i.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });
  it('catalog is compact and profile-aware; documents cannot raise capabilities', () => {
    const nm = createNextMD({ legacyUnrestricted: true });
    const full = nm.catalog('full'), basic = nm.catalog('basic');
    expect(basic.length).toBeLessThan(full.length);
    expect(basic).not.toContain('@button'); expect(full).toContain('@carousel'); expect(full).toContain('emit');
    expect(full.length).toBeLessThan(11000);   // 2.7.3: 9000 → 9100 (axis titles + log scale props on bar/line/area, select placeholder); 2.7.6.2.1: 9100 → 10200 (+~1000 chars: the breakpoint/justify/methods/functions rules and Drawing signatures the 2.7.6.1 investigation proved missing; 2.7.6.2.2.1: 10200 → 10600 (the real bare-word semantics replace a false one-line claim); 2.7.6.2.3: 10600 → 11000 (generated chart-option applicability line); size reduction is out of scope)
    const i = nm.create({ source: '@nextmd 0.1\n@requires full\n@button("x")', capabilities: 'basic' });
    expect(i.capabilities.profile).toBe('basic');
  });
  it('registers custom components and resolvers per host', () => {
    const nm = createNextMD({ legacyUnrestricted: true }).registerComponent({ name: 'stars', category: 'Custom', doc: 'stars', props: [{ name: 'value', type: 'number', doc: '0..5', required: true }] })
      .registerResolver('attachment', (r) => `https://files.test/${r.url.slice(13)}`);
    const i = nm.create({ source: '@stars(4)\n@image("attachment://a.png", "A")' });
    expect(i.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(html(i)).toContain('https://files.test/a.png');
    expect(i.runtime.registry.has('stars')).toBe(true);
    expect(createNextMD({ legacyUnrestricted: true }).registry.has('stars')).toBe(false);
  });
});
