// @vitest-environment happy-dom
// Phase 2.7.5.1 — regression tests for every correction made after the semantic audit (each one failed before its fix).
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { compile } from '@nextmd/runtime';
import { createDefaultRegistry } from '@nextmd/components';

afterEach(cleanup);
const reg = createDefaultRegistry();
function mount(src: string) {
  const inst: any = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); inst.runtime.setSurface({ width: 800 });
  const view = render(createElement(NextMDView, { runtime: inst.runtime, allowUnisolated: true } as never));
  const diags = [...compile(src, reg).diagnostics, ...inst.runtime.render().diagnostics].filter((d: any) => d.severity !== 'info').map((d: any) => d.code as string);
  return { c: view.container as HTMLElement, diags, svg: () => view.container.querySelector('svg')?.innerHTML ?? '' };
}
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

describe('chart options that the renderer used to ignore', () => {
  const data = '{\n 1: 3\n 2: 5\n 3: 2\n}';
  it('scatter: grid=false removes the grid lines, axes=false removes the tick labels, both default to true', () => {
    const on = mount(`@chart.scatter ${data}`).svg(), noGrid = mount(`@chart.scatter(grid=false) ${data}`).svg(), noAxes = mount(`@chart.scatter(axes=false) ${data}`).svg();
    expect(count(on, /<line/g)).toBeGreaterThan(0); expect(count(noGrid, /<line/g)).toBe(0); expect(count(noGrid, /<text/g)).toBe(count(on, /<text/g));
    expect(count(noAxes, /<text/g)).toBe(0); expect(count(noAxes, /<line/g)).toBe(count(on, /<line/g));
  });
  it('radar: grid=false removes rings and spokes, axes=false removes the axis labels, tooltip=false removes the <title>', () => {
    const d = '{\n A: 3\n B: 5\n C: 2\n}';
    const on = mount(`@chart.radar ${d}`).svg(), noGrid = mount(`@chart.radar(grid=false) ${d}`).svg(), noAxes = mount(`@chart.radar(axes=false) ${d}`).svg(), noTip = mount(`@chart.radar(tooltip=false) ${d}`).svg();
    expect(count(on, /<line/g)).toBe(3); expect(count(on, /<polygon/g)).toBe(5);
    expect(count(noGrid, /<line/g)).toBe(0); expect(count(noGrid, /<polygon/g)).toBe(1);
    expect(count(noAxes, /<text/g)).toBe(0); expect(count(on, /<text/g)).toBe(3);
    expect(count(on, /<title/g)).toBeGreaterThan(0); expect(count(noTip, /<title/g)).toBe(0); expect(count(noTip, /<text/g)).toBe(3);
  });
});

describe('@outlet does not swallow properties silently', () => {
  const pages = '@page(home) {\n@text("p")\n}\n';
  it('a universal property written on @outlet is reported (it used to vanish)', () => { expect(mount(`${pages}@outlet(page="home", bg="#e11")`).diags).toContain('unsupported-prop'); });
  it('"home" (declared, never implemented) is reported; fallback, page and id stay silent', () => {
    expect(mount(`${pages}@outlet(page="home", home="home")`).diags).toContain('unsupported-prop');
    expect(mount(`${pages}@outlet(page="zzz", fallback="home", id=o)`).diags).not.toContain('unsupported-prop');
  });
  it('the registry documents that "home" has no effect', () => { expect(reg.get('outlet')!.props.find((p) => p.name === 'home')!.doc).toMatch(/Not implemented/); });
});

describe('@chip: the default tint no longer beats the author\'s own colours', () => {
  const html = (src: string) => { const inst: any = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); return renderToStaticMarkup(createElement(NextMDView, { runtime: inst.runtime })); };   // raw style strings: a DOM parser would drop color-mix()
  const chipStyle = (src: string) => /<span class="inline-flex[^"]*"(?: style="([^"]*)")?/.exec(html(src))?.[1] ?? '';
  it('without bg/fg/border the chip keeps its tint', () => { const s = chipStyle('@chip("c", color=green)'); expect(s).toMatch(/(^|;)color:/); expect(s).toMatch(/background:/); expect(s).toMatch(/border-color:/); });
  it('an author fg / bg / border removes the matching inline default so the style sheet wins', () => {
    expect(chipStyle('@chip("c", fg="#00aa00")')).not.toMatch(/(^|;)color:/); expect(chipStyle('@chip("c", fg="#00aa00")')).toMatch(/background:/);
    expect(chipStyle('@chip("c", bg="#e11111")')).not.toMatch(/background:/); expect(chipStyle('@chip("c", bg="#e11111")')).toMatch(/(^|;)color:/);
    expect(chipStyle('@chip("c", border="#0000ff")')).not.toMatch(/border-color:/);
  });
});

describe('equivalent names are aliases, distinct concepts stay distinct', () => {
  const clean = (src: string) => compile(src, reg).diagnostics.filter((d) => d.severity !== 'info').map((d) => d.code);
  it('flow @text: color = fg (the text colour)', () => { expect(clean('@text("a", color="#e11")')).toEqual([]); const sx = (src: string) => { const inst: any = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); return JSON.stringify(inst.runtime.render().nodes[0].sx); }; expect(sx('@text("a", color="#e11")')).toContain('#e11'); expect(sx('@text("a", color="#e11")')).toBe(sx('@text("a", fg="#e11")')); });
  it('canvas @text / @icon: fg = color, canvas @text: fs = size', () => { expect(clean('@canvas(100, 50) {\n@text(5, 5, "a", fg="#e11", fs=20)\n@icon(1, 1, "user", fg="#0a0")\n}')).toEqual([]); });
  it('drawing shapes: w / h = width / height and give the same size (the @canvas surface is excluded on purpose: its w/h stays a diagnosed trap pinned by the 2.7.4 lab)', () => {
    expect(clean('@canvas(100, 50) {\n@rect(w=20, h=10)\n}')).toEqual([]);
    expect(clean('@canvas(w=100, h=50) {\n}')).toContain('unknown-prop');
    const props = (src: string) => { const inst: any = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); return JSON.stringify(inst.runtime.render().nodes[0].props); };
    expect(props('@canvas(120, 60) {\n@rect(w=20, h=10)\n}')).toBe(props('@canvas(120, 60) {\n@rect(20, 10)\n}').replace('"x":0,"y":0,', ''));
  });
  it('the accent `color` of @button/@badge is NOT merged with the text colour `fg`', () => { expect(clean('@button("a", color=green, fg=white)')).toEqual([]); const b = reg.get('button')!; expect(b.props.some((p) => p.name === 'color' && !p.universal)).toBe(true); expect(b.aliases).not.toHaveProperty('color'); });
  it('image keeps BOTH its own width/height and the universal w/h (different concepts)', () => { const i = reg.get('image')!; expect(i.props.some((p) => p.name === 'width' && !p.universal)).toBe(true); expect(i.props.some((p) => p.name === 'w' && p.universal)).toBe(true); });
});
