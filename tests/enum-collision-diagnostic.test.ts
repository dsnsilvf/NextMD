/** Phase 2.7.6.3.2.3 — decision A + C: ADR-2.7-02 precedence is preserved (no resolved value changes) and an unquoted enum literal that collides with a declared variable is reported
 *  by the info diagnostic `enum-collision`, with the two verified fixes. One rule for every registry enum. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHost } from '@nextmd/host';

type Row = [comp: string, prop: string, tpl: string, values: string[]];
const ROWS: Row[] = [
  ['navigation', 'direction', '@navigation(direction=V) {\n  @navitem("A", click=n++)\n}', ['column', 'row']],
  ['sidebar', 'side', '@shell {\n  @sidebar(side=V) {\n    A\n  }\n  @main {\n    B\n  }\n}', ['left', 'right']],
  ['splitpane', 'direction', '@splitpane(direction=V, height=200) {\n  A\n  B\n}', ['row', 'column']],
  ['scrollarea', 'direction', '@scrollarea(direction=V, height=100) {\n  A\n}', ['y', 'x', 'both']],
  ...['bar', 'line', 'area', 'donut', 'pie', 'scatter', 'radar'].map((k): Row => [`chart.${k}`, 'format', `@chart.${k}(format=V) {\n  A: 1\n  B: 2\n}`, ['number', 'currency', 'percent']]),
  ['chart.gauge', 'format', '@chart.gauge(value=50, format=V)', ['number', 'currency', 'percent']],
];
const find = (ns: any[], name: string): any => { for (const n of ns) { if (n.type === 'element' && n.name === name) return n; const c = n.children && find(n.children, name); if (c) return c; } };
const run = (src: string, comp?: string, prop?: string) => {
  const i = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); i.runtime.setSurface({ width: 1200 }); const r: any = i.runtime.render();
  const all = [...i.diagnostics, ...r.diagnostics]; return { value: comp ? find(r.nodes, comp)?.props?.[prop!] : undefined, collisions: all.filter((d: any) => d.code === 'enum-collision'), rest: all.filter((d: any) => d.code !== 'enum-collision' && d.severity !== 'info'), inst: i, renderDiags: r.diagnostics };
};

describe('every converted property: collision → one info diagnostic, resolved value unchanged', () => {
  for (const [comp, prop, tpl, values] of ROWS) for (const v of values) {
    const other = values.find((x) => x !== v)!;
    for (const kind of ['state', 'computed'] as const) {
      const decl = kind === 'state' ? `@state ${v} = "${other}"` : `@computed ${v} = "${other}"`;
      const doc = (arg: string) => `@state n = 0\n${decl}\n${tpl.replace('V', arg)}`;
      it(`${comp}.${prop} · ${kind} "${v}" · bare ${v}`, () => {
        const r = run(doc(v), comp, prop);
        expect(r.value).toBe(v);                                                    // ADR-2.7-02: the literal still wins (no change of resolved values)
        expect(r.collisions).toHaveLength(1); const d = r.collisions[0]; expect(d.severity).toBe('info'); expect(d.message).toContain(`"${v}" is a declared value of ${prop}`); expect(d.message).toContain('literal');
        expect(d.hint).toContain(`${prop}="${v}"`); expect(d.hint).toContain(`${prop}=${v} + ""`);
        expect(r.rest).toEqual([]);
      });
      it(`${comp}.${prop} · ${kind} "${v}" · both suggested fixes are verified: the quoted literal keeps "${v}", the expression reads the variable ("${other}"); neither is diagnosed`, () => {
        const q = run(doc(`"${v}"`), comp, prop), e = run(doc(`${v} + ""`), comp, prop);
        expect(q.value).toBe(v); expect(e.value).toBe(other);
        for (const r of [q, e]) { expect(r.collisions).toEqual([]); expect(r.rest).toEqual([]); }
      });
    }
  }
});

describe('no collision, no diagnostic', () => {
  it('non-colliding identifiers: unrelated variable name, no variable at all, quoted literal, global function name', () => {
    const t = (src: string) => run(src, 'navigation', 'direction');
    const nav = (arg: string, pre = '') => `@state n = 0\n${pre}@navigation(direction=${arg}) {\n  @navitem("A", click=n++)\n}`;
    expect(t(nav('kind', '@state kind = "row"\n'))).toMatchObject({ value: 'row', collisions: [] });   // a variable that is NOT a declared value: still a reference
    expect(t(nav('row'))).toMatchObject({ value: 'row', collisions: [] });                              // no variable of that name
    expect(t(nav('"row"', '@state row = "column"\n'))).toMatchObject({ value: 'row', collisions: [] }); // quoted
    expect(run('@state n = 0\n@chart.bar(format=number) {\n  A: 1\n}', 'chart.bar', 'format')).toMatchObject({ value: 'number', collisions: [] });   // `number` is a built-in function, not a declared variable
  });
  it('an unrelated declared variable with another name on the same document does not trigger it', () => { expect(run('@state n = 0\n@state rowCount = 3\n@navigation(direction=row) {\n  @navitem("A", click=n++)\n}').collisions).toEqual([]); });
});

describe('consistency across enums (no per-property exception)', () => {
  it('any registry enum, not just the 12: input type, badge/alert enums, align…', () => {
    const r = run('@state email = ""\n@input("E", bind=email, type=email)'); expect(r.collisions).toHaveLength(1); expect(r.collisions[0].hint).toContain('type="email"');
    expect(run('@state email = ""\n@input("E", bind=email, type="email")').collisions).toEqual([]);
  });
  it('loop variables and component parameters collide the same way (the runtime rule is by name)', () => {
    expect(run('@state l = ["a"]\n@for row in l key=row {\n  @navigation(direction=row) {\n    @navitem("A")\n  }\n}').collisions).toHaveLength(1);
    expect(run('@component C(row) {\n  @navigation(direction=row) {\n    @navitem("A")\n  }\n}\n@C("column")').collisions).toHaveLength(1);
  });
  it('`variant` is resolved by its own path (value-dependent); since 2.7.6.3.3.2 it IS reported, with its own accurate message (see bareword-diagnostics.test.ts)', () => {
    const c = run('@state primary = "neon"\n@button("a", variant=primary)').collisions; expect(c).toHaveLength(1); expect(c[0].message).toContain('built-in variant');
  });
});

describe('deduplication', () => {
  const doc = '@state n = 0\n@state row = "column"\n@navigation(direction=row) {\n  @navitem("A", click=n++)\n}';
  it('one diagnostic per source occurrence: re-rendering (new surface widths) does not multiply it, and the render pass does not repeat what the compile pass said', () => {
    const r = run(doc); expect(r.collisions).toHaveLength(1); expect(r.renderDiags.filter((d: any) => d.code === 'enum-collision')).toEqual([]);
    for (let k = 0; k < 3; k++) { r.inst.runtime.setSurface({ width: 700 + k * 100 }); r.inst.runtime.render(); }
    expect([...r.inst.diagnostics].filter((d: any) => d.code === 'enum-collision')).toHaveLength(1);
  });
  it('the same collision inside @for is still ONE diagnostic (not one per iteration)', () => {
    const r = run('@state n = 0\n@state row = "column"\n@state l = [1, 2, 3, 4]\n@for i in l key=i {\n  @navigation(direction=row) {\n    @navitem("A", click=n++)\n  }\n}'); expect(r.collisions).toHaveLength(1);
  });
  it('two separate occurrences are two diagnostics at different positions', () => {
    const r = run('@state n = 0\n@state row = "column"\n@navigation(direction=row) {\n  @navitem("A", click=n++)\n}\n@navigation(direction=row) {\n  @navitem("B", click=n++)\n}');
    expect(r.collisions).toHaveLength(2); expect(new Set(r.collisions.map((d: any) => d.span?.start?.line)).size).toBe(2);
  });
});

describe('documentation and migration guidance', () => {
  it('Core, spec and the ADR addendum explain precedence, both fixes and the migration', () => {
    expect(readFileSync('docs/ai/v2/core.txt', 'utf8')).toMatch(/enum value always means the literal even if a variable has that name \(info `enum-collision`\): write `v \+ ""`/);
    expect(readFileSync('docs/spec.md', 'utf8')).toMatch(/`enum-collision`[^\n]*quote it, or write `name \+ ""`/);
    const adr = readFileSync('docs/decisions.md', 'utf8'); expect(adr).toContain('ADR-2.7-02 addendum (Phase 2.7.6.3.2.3)'); expect(adr).toMatch(/must write `direction=row \+ ""`/); expect(adr).toContain('`stateWins` was rejected');
  });
});
