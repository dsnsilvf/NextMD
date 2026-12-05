// @vitest-environment happy-dom
// Phase 2.7.3: axis titles, logarithmic value axis, locale-aware number formatting and the localised empty state.
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';

const mount = (source: string, props: Record<string, unknown> = {}) => { const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never); return { inst, c: render(createElement(NextMDView, { runtime: inst.runtime, ...props } as never)).container }; };
const texts = (c: HTMLElement) => [...c.querySelectorAll('svg text')].map((x) => x.textContent);
describe('chart axes (2.7.3)', () => {
  for (const kind of ['bar', 'line', 'area']) it(`chart.${kind}: xlabel/ylabel draw titles; no diagnostics`, () => {
    const { c, inst } = mount(`@chart.${kind}("V", xlabel="Mês", ylabel="Receita (R$)") {\n  Jan: 10\n  Fev: 25\n}`);
    expect(texts(c)).toContain('Mês'); expect(texts(c)).toContain('Receita (R$)');
    expect(c.querySelector('text[transform*="rotate(-90)"]')).not.toBeNull();
    expect(inst.runtime.render().diagnostics.filter((d: { severity: string }) => d.severity === 'error')).toEqual([]);
  });
  it('no titles unless asked', () => { expect(mount('@chart.bar("V") {\n  a: 1\n}').c.querySelector('text[transform]')).toBeNull(); });
  it('yscale=log: ticks are decades, a value of 1000 is taller than 10 by exactly one third of the span per decade', () => {
    const { c } = mount('@chart.bar("V", yscale="log") {\n  a: 10\n  b: 100\n  c: 1000\n}');
    const ticks = texts(c).filter((x) => /^\d/.test(x ?? '') && ['10', '100', '1.000', '1000'].includes(x!));
    expect(ticks.length).toBeGreaterThanOrEqual(3);
    const h = [...c.querySelectorAll('svg rect')].map((r) => Number(r.getAttribute('height')));
    expect(h[1]! - h[0]!).toBeCloseTo(h[2]! - h[1]!, 0);                     // equal steps per decade
    expect(h[0]!).toBeGreaterThan(0);
  });
  it('yscale=log with zero/negative values does not throw or produce NaN', () => {
    const { c } = mount('@chart.line("V", yscale="log") {\n  a: 0\n  b: 5\n  c: 500\n}');
    expect(c.innerHTML).not.toContain('NaN');
  });
  it('invalid yscale is diagnosed', () => { const { inst } = mount('@chart.bar("V", yscale="sqrt") {\n  a: 1\n}'); expect(inst.runtime.render().diagnostics.some((d: { code: string }) => d.code === 'bad-prop' || d.code === 'bad-enum')).toBe(true); });
  it('numbers follow the host locale; empty state is localised', () => {
    const en = mount('@chart.bar("V") {\n  a: 2.5\n}', { locale: 'en' }).c, pt = mount('@chart.bar("V") {\n  a: 2.5\n}', { locale: 'pt-BR' }).c;
    expect(texts(en).join('|')).toContain('2.5'); expect(texts(pt).join('|')).toContain('2,5');
    expect(mount('@chart.bar("x")', { locale: 'pt-BR' }).c.textContent).toContain('Sem dados'); expect(mount('@chart.bar("x")').c.textContent).toContain('No data');
  });
});

describe('heatmap legibility (2.7.3)', () => {
  it('high-intensity cells use the accent foreground token (readable in light AND dark), never a fixed white', () => {
    const { c } = mount('@chart.heatmap {\n  x | A | B\n  r1 | 1 | 9\n}');
    const style = (title: string) => c.querySelector(`[title="${title}"]`)!.getAttribute('style') ?? '';
    expect(style('r1 / B: 9')).toContain('var(--nmd-accent-fg)');                // strongest cell: foreground that pairs with the accent in either scheme
    expect(style('r1 / A: 1')).toContain('var(--nmd-fg)');                       // weakest cell: normal text colour
    expect(c.innerHTML).not.toMatch(/color:\s*(#fff|white)/);
  });
});

describe('pie geometry (2.7.3)', () => {
  it('slices are placed by cumulative share on ONE circle and cover the whole disc (no hole, no gap)', () => {
    const { c } = mount('@chart.pie {\n  A: 60\n  B: 40\n}');
    const cs = [...c.querySelectorAll('svg circle')]; expect(cs).toHaveLength(2);
    const r = Number(cs[0]!.getAttribute('r')), sw = Number(cs[0]!.getAttribute('stroke-width')), circ = 2 * Math.PI * r;
    expect(sw).toBeCloseTo(2 * r, 5);                                              // stroke width = diameter of the stroke circle → solid disc
    const dash = cs.map((x) => Number(x.getAttribute('stroke-dasharray')!.split(' ')[0])), off = cs.map((x) => Number(x.getAttribute('stroke-dashoffset')));
    expect(dash[0]! / circ).toBeCloseTo(0.6, 5); expect(dash[1]! / circ).toBeCloseTo(0.4, 5);
    expect(-off[1]! / circ).toBeCloseTo(0.6, 5);                                    // the second slice starts exactly where the first ends
  });
  it('donut is unchanged: ring of width 28 on radius 70, share = fraction of the circumference', () => {
    const { c } = mount('@chart.donut {\n  A: 65\n  B: 35\n}'); const cs = [...c.querySelectorAll('svg circle')];
    expect(Number(cs[0]!.getAttribute('r'))).toBe(70); expect(Number(cs[0]!.getAttribute('stroke-width'))).toBe(28);
    expect(Number(cs[0]!.getAttribute('stroke-dasharray')!.split(' ')[0]) / (2 * Math.PI * 70)).toBeCloseTo(0.65, 5);
  });
});
