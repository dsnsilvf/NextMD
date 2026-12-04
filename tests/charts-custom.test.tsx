// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';

function mount(source: string) {
  const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never);
  const { container } = render(createElement(NextMDView, { runtime: inst.runtime }));
  return { c: container, codes: [...inst.diagnostics, ...inst.runtime.render().diagnostics].map((d) => d.code + ':' + d.message) };
}
const body = '{\n  A: 10\n  B: 20\n  C: 15\n}';

describe('§15 chart customization (every option has a visible effect and a bounded range)', () => {
  it('aspect sets the viewBox height; height is the fallback', () => {
    expect(mount(`@chart.bar(aspect=2) ${body}`).c.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 480 240');
    expect(mount(`@chart.bar(height=300) ${body}`).c.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 480 300');
    expect(mount(`@chart.bar(aspect=99) ${body}`).c.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 480 96');   // clamped to 5
  });
  it('colors, color, stroke, curve, gradient, markers, grid, axes, tooltip', () => {
    const l = mount(`@chart.line(color="#ff0000", stroke=5, curve=true, gradient=true, markers=false) ${body}`).c;
    expect(l.querySelector('path[stroke="#ff0000"]')).toBeTruthy(); expect(l.querySelector('path')!.getAttribute('stroke-width')).toBe('5');
    expect(l.querySelector('linearGradient, lineargradient')).toBeTruthy(); expect(l.querySelectorAll('circle').length).toBe(0);
    const g = mount(`@chart.bar(grid=false, axes=false, tooltip=false) ${body}`).c;
    expect(g.querySelectorAll('line').length).toBe(0); expect(g.querySelectorAll('title').length).toBe(0);
    expect(g.textContent).not.toMatch(/\bA\b/);
    const b = mount(`@chart.bar(colors=["#111111", "teal"]) ${body}`).c;
    expect([...b.querySelectorAll('rect')].map((r) => r.getAttribute('fill'))).toEqual(['#111111', 'teal', '#111111']);
  });
  it('domain and ticks: ymax/ymin fix the scale; ticks sets the number of grid intervals', () => {
    const c = mount(`@chart.bar(ymax=100, ticks=5) ${body}`).c;
    expect(c.querySelectorAll('line').length).toBe(6); expect(c.textContent).toContain('100');
  });
  it('donut legend can be hidden', () => {
    expect(mount('@chart.donut(legend=false) {\n  A: 1\n  B: 2\n}').c.querySelector('ul')).toBeNull();
    expect(mount('@chart.donut {\n  A: 1\n  B: 2\n}').c.querySelector('ul')).toBeTruthy();
  });
  it('hostile values never reach the SVG: unsafe colors fall back to the theme palette; huge numbers are clamped', () => {
    const c = mount(`@chart.bar(colors=["red;}body{x:1", "url(https://evil.test/a)", "</style>"], stroke=99999, ticks=9999, radius=99999) ${body}`).c;
    expect(c.innerHTML).not.toMatch(/evil|body\{|<\/style/);
    expect(c.querySelectorAll('line').length).toBe(11);                       // ticks clamped to 10
    expect(c.querySelector('rect')!.getAttribute('rx')).toBe('40');            // radius clamped
  });
});
