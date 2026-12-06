/** Phase 2.7.6.3.2.2 — identifier collisions on the 12 properties converted from `string` to `enum` (2.7.6.3.2, 2.7.6.3.2.1).
 *  ADR-2.7-02: in an enum property a bare identifier that is a declared value is ALWAYS that literal, even when a state has the same name. Before the conversion these properties
 *  were `string` (a state of that name WON). This file pins the behaviour of every form so a future change is deliberate: bare = literal, quoted = literal, any other expression = state/value. */
import { describe, expect, it } from 'vitest';
import { createHost } from '@nextmd/host';

type Row = [comp: string, prop: string, tpl: string, values: string[]];
const CHARTS = ['bar', 'line', 'area', 'donut', 'pie', 'scatter', 'radar'];
const ROWS: Row[] = [
  ['navigation', 'direction', '@navigation(direction=V) {\n  @navitem("A", click=n++)\n}', ['column', 'row']],
  ['sidebar', 'side', '@shell {\n  @sidebar(side=V) {\n    A\n  }\n  @main {\n    B\n  }\n}', ['left', 'right']],
  ['splitpane', 'direction', '@splitpane(direction=V, height=200) {\n  A\n  B\n}', ['row', 'column']],
  ['scrollarea', 'direction', '@scrollarea(direction=V, height=100) {\n  A\n}', ['y', 'x', 'both']],
  ...CHARTS.map((k): Row => [`chart.${k}`, 'format', `@chart.${k}(format=V) {\n  A: 1\n  B: 2\n}`, ['number', 'currency', 'percent']]),
  ['chart.gauge', 'format', '@chart.gauge(value=50, format=V)', ['number', 'currency', 'percent']],
];
const find = (ns: any[], name: string): any => { for (const n of ns) { if (n.type === 'element' && n.name === name) return n; const c = n.children && find(n.children, name); if (c) return c; } };
const resolve = (src: string, comp: string, prop: string) => { const i = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); i.runtime.setSurface({ width: 1200 }); const r: any = i.runtime.render();
  return { value: find(r.nodes, comp)?.props?.[prop], codes: [...i.diagnostics, ...r.diagnostics].filter((x: any) => x.severity !== 'info').map((x: any) => x.code) }; };

describe('the 12 converted properties (8 charts counted once per kind): collisions, quoted literals, explicit expressions', () => {
  it('covers every converted property', () => { expect(ROWS.map(([c, p]) => `${c}.${p}`).sort()).toEqual(['chart.area.format', 'chart.bar.format', 'chart.donut.format', 'chart.gauge.format', 'chart.line.format', 'chart.pie.format', 'chart.radar.format', 'chart.scatter.format', 'navigation.direction', 'scrollarea.direction', 'sidebar.side', 'splitpane.direction']); });
  for (const [comp, prop, tpl, values] of ROWS) describe(`${comp}.${prop}`, () => {
    for (const v of values) {
      const other = values.find((x) => x !== v)!;
      const doc = (arg: string, state = true) => `@state n = 0\n${state ? `@state ${v} = "${other}"\n` : ''}${tpl.replace('V', arg)}`;
      it(`state "${v}" = "${other}" (collision): bare ${v} → the LITERAL "${v}" (enum rule)`, () => { const r = resolve(doc(v), comp, prop); expect(r.value).toBe(v); expect(r.codes).toEqual([]); });
      it(`  same collision, quoted "${v}" → the literal "${v}"`, () => { expect(resolve(doc(`"${v}"`), comp, prop)).toMatchObject({ value: v, codes: [] }); });
      it(`  same collision, explicit expressions read the STATE: ${v} + "" / ${v} ?? "${v}" → "${other}"`, () => {
        for (const e of [`${v} + ""`, `${v} ?? "${v}"`]) expect(resolve(doc(e), comp, prop), e).toMatchObject({ value: other, codes: [] });
      });
      it(`  no colliding state: bare ${v} is the literal (unchanged by the conversion)`, () => { expect(resolve(doc(v, false), comp, prop)).toMatchObject({ value: v, codes: [] }); });
    }
    it('a state whose NAME is not a declared value is still read as a reference (negative control), also via an unrelated name', () => {
      const other = values[1]!;
      expect(resolve(`@state n = 0\n@state kind = "${other}"\n${tpl.replace('V', 'kind')}`, comp, prop)).toMatchObject({ value: other, codes: [] });
    });
  });

  it('documents the one known difference vs. the string era: a bare identifier equal to a declared value used to read the same-named state, and parentheses do not escape (the parser drops them)', () => {
    const r = resolve('@state n = 0\n@state row = "column"\n@navigation(direction=(row)) {\n  @navitem("A", click=n++)\n}', 'navigation', 'direction');
    expect(r.value).toBe('row');   // string era: "column". Use `row + ""` (or rename the state) to read the state.
  });
});
