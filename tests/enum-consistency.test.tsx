// @vitest-environment happy-dom
/** Phase 2.7.6.3.2.1 — a property whose implementation accepts a CLOSED set is an enum in the registry (so the validator, the generated docs and the renderer agree);
 *  unrestricted strings stay strings. Covers the corrections: chart `format`, `@sidebar.side`, `@navigation.direction`, `@splitpane.direction` (and 2.7.6.3.2's `@scrollarea.direction`). */
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { cleanup, mountDoc } from './helpers/dom';
import { createDefaultRegistry } from '@nextmd/components';

afterEach(cleanup);
const reg: any = createDefaultRegistry();
const prop = (c: string, n: string) => reg.get(c)!.props.find((x: any) => x.name === n)!;
const all = (inst: any) => [...inst.diagnostics, ...inst.runtime.render().diagnostics];
const bad = (inst: any) => all(inst).filter((d: any) => d.severity !== 'info');
const CHARTS = ['chart.bar', 'chart.line', 'chart.area', 'chart.donut', 'chart.pie', 'chart.scatter', 'chart.radar', 'chart.gauge'];
const FIXED: Array<[string, string, string[], string]> = [...CHARTS.map((c) => [c, 'format', ['number', 'currency', 'percent'], 'number'] as [string, string, string[], string]),
  ['sidebar', 'side', ['left', 'right'], 'left'], ['navigation', 'direction', ['column', 'row'], 'column'], ['splitpane', 'direction', ['row', 'column'], 'row'], ['scrollarea', 'direction', ['y', 'x', 'both'], 'y']];

describe('registry', () => {
  it.each(FIXED)('%s.%s is an enum with the implemented values and default', (c, n, values, def) => { const p = prop(c, n); expect(p.type).toBe('enum'); expect(p.values).toEqual(values); expect(p.default).toBe(def); });
  it('guard: no string property documents itself as a closed list ("a | b | c") — such a set must be an enum', () => {
    const offenders: string[] = [];
    for (const s of reg.all()) for (const p of s.props) if (!p.universal && p.type === 'string' && /^\s*[\w-]+(\s*\|\s*[\w-]+)+\s*$/.test(p.doc)) offenders.push(`${s.name}.${p.name}: "${p.doc}"`);
    expect(offenders).toEqual([]);
  });
  it('unrestricted strings stay strings (labels, ids, icons, free-form values)', () => {
    for (const [c, n] of [['badge', 'text'], ['button', 'icon'], ['image', 'ratio'], ['animation', 'repeat'], ['datepicker', 'min'], ['theme', 'font'], ['chart.bar', 'xlabel'], ['outlet', 'page'], ['form', 'submitText']]) expect(prop(c, n).type, `${c}.${n}`).toBe('string');
  });
});

describe('validation: valid values (quoted, bare, expression) are clean; invalid closed-set values are diagnosed', () => {
  const cases: Array<[string, string, string[], string]> = [
    ['@sidebar side', 'side', ['left', 'right'], '@shell {\n  @sidebar(side=V) {\n    A\n  }\n  @main {\n    B\n  }\n}'],
    ['@navigation direction', 'direction', ['column', 'row'], '@state n = 0\n@navigation(direction=V) {\n  @navitem("A", click=n++)\n}'],
    ['@splitpane direction', 'direction', ['row', 'column'], '@splitpane(direction=V, height=200) {\n  A\n  B\n}'],
    ['@chart.bar format', 'format', ['number', 'currency', 'percent'], '@chart.bar(format=V) {\n  A: 1\n}'],
    ['@chart.gauge format', 'format', ['number', 'currency', 'percent'], '@chart.gauge(value=50, format=V)'],
  ];
  for (const [name, , values, tpl] of cases) {
    it(`${name}: ${values.join(' | ')}`, () => {
      for (const v of values) for (const form of [`"${v}"`, v]) expect(bad(mountDoc(tpl.replace('V', form)).inst).map((d: any) => d.code), `${name}=${form}`).toEqual([]); cleanup();
      for (const v of ['"diagonal"', 'diagonal', '"LEFT"', '""', '5']) { const d = all(mountDoc(tpl.replace('V', v)).inst).find((x: any) => x.code === 'invalid-value'); cleanup(); expect(d, `${name}=${v}`).toBeTruthy(); expect(d.severity).toBe('error'); expect(d.message).toContain(values.join(', ')); }
      const dyn = mountDoc(`@state d = "${values[1]}"\n${tpl.replace('V', 'd')}`); expect(bad(dyn.inst).map((d: any) => d.code)).toEqual([]); cleanup();
      const dynBad = mountDoc(`@state d = "nope"\n${tpl.replace('V', 'd')}`); expect(all(dynBad.inst).some((d: any) => d.code === 'bad-prop')).toBe(true);   // reported at render time, with the accepted values
    });
  }
  it('defaults: omitting the property is clean', () => { for (const [, , , tpl] of cases) { expect(bad(mountDoc(tpl.replace(/(, )?(side|direction|format)=V(, )?/, (m, a, b, c) => (a && c ? ', ' : ''))).inst)).toEqual([]); cleanup(); } });
});

describe('rendering still honours every valid value', () => {
  it('sidebar side: right is placed last with the left border; left (default) is not', () => {
    const cls = (v: string) => { const { root } = mountDoc(`@shell {\n  @sidebar(${v}) {\n    A\n  }\n  @main {\n    B\n  }\n}`); const c = (root.querySelector('aside') as HTMLElement).className; cleanup(); return c; };
    expect(cls('side="right"')).toContain('order-last'); expect(cls('side="left"')).not.toContain('order-last'); expect(cls('')).not.toContain('order-last');
  });
  it('navigation direction: row lays the items out horizontally, column (default) vertically', () => {
    const cls = (v: string) => { const { root } = mountDoc(`@state n = 0\n@navigation(${v}) {\n  @navitem("A", click=n++)\n}`); const c = (root.querySelector('nav') as HTMLElement).className; cleanup(); return c; };
    expect(cls('direction="row"')).toContain('flex-row'); expect(cls('direction="column"')).toContain('flex-col'); expect(cls('')).toContain('flex-col');
  });
  it('splitpane direction: column stacks, row (default) is side by side', () => {
    const o = (v: string) => { const { root } = mountDoc(`@splitpane(${v}height=200) {\n  A\n  B\n}`); const s = root.querySelector('[role=separator]') as HTMLElement; const r = s.getAttribute('aria-orientation'); cleanup(); return r; };
    expect(o('direction="column", ')).toBe('horizontal'); expect(o('direction="row", ')).toBe('vertical'); expect(o('')).toBe('vertical');
  });
  it('chart format: currency / percent change the printed values, number is the default', () => {
    const txt = (v: string) => { const { root } = mountDoc(`@chart.bar(${v}) {\n  A: 0.5\n}`); const t = root.textContent ?? ''; cleanup(); return t; };
    expect(txt('format=currency')).toMatch(/R\$/); expect(txt('format=percent')).toContain('%'); expect(txt('format=number')).not.toMatch(/R\$|%/); expect(txt('')).toBe(txt('format=number'));
  });
});

describe('documentation', () => {
  it('generated docs list the accepted values', () => {
    const core = readFileSync('docs/ai/v2/core.txt', 'utf8'), all = readFileSync('docs/ai/v2/complete.txt', 'utf8'), comp = readFileSync('docs/components.md', 'utf8');
    expect(core).toContain('format=number|currency|percent(="number")'); expect(all).toContain('direction=column|row(="column")'); expect(all).toContain('side=left|right(="left")'); expect(all).toContain('direction=row|column(="row")');
    expect(comp).toMatch(/\| `side` \*\(named\)\* \| left \\\| right \| `"left"` \|/); expect(comp).toMatch(/\| `format` \*\(named\)\* \| number \\\| currency \\\| percent \| `"number"` \|/);
  });
});
