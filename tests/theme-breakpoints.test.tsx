// @vitest-environment happy-dom
// Phase 2.7.1: breakpoints defined by the theme (`breakpoint.<name>: px`), used as `<name>.prop=` exactly like sm/md/lg.
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';

const THEME = '@theme {\n  breakpoint.compact: 480\n  breakpoint.tablet: 800\n}\n';
const GRID = '@grid(cols=4, tablet.cols=2, compact.cols=1) {\n  @for i in [1, 2, 3, 4] key=i {\n    @card("c{{ i }}") {\n      x\n    }\n  }\n}';
const cols = (c: HTMLElement) => (c.querySelector('.nmd-grid') as HTMLElement).style.getPropertyValue('--cols');
function mount(source: string, width: number) {
  const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source });
  inst.runtime.setSurface({ width });
  const r = render(createElement(NextMDView, { runtime: inst.runtime }));
  return { ...r, codes: [...inst.diagnostics, ...inst.runtime.render().diagnostics].map((d) => d.code) };
}
describe('theme-defined breakpoints', () => {
  it('custom names apply by surface width; the smallest matching breakpoint wins', () => {
    expect(cols(mount(THEME + GRID, 1200).container)).toBe('4');
    expect(cols(mount(THEME + GRID, 800).container)).toBe('2');
    expect(cols(mount(THEME + GRID, 480).container)).toBe('1');
  });
  it('built-in sm/md/lg keep working next to custom ones', () => {
    expect(cols(mount(THEME + '@grid(cols=4, md.cols=3, compact.cols=1) {\n  x\n}', 1000).container)).toBe('3');
  });
  it('control: without the theme token the custom name is not a breakpoint (base value applies)', () => {
    const m = mount(GRID, 800); expect(cols(m.container)).toBe('4'); expect(m.codes).toContain('unknown-breakpoint');   // and it is reported, not silently ignored
  });
});
