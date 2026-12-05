// @vitest-environment happy-dom
// Phase 2.7.1: state overrides as direct props (`hover.bg=`, `active.scale=`), linear()/radial(), multiple/inner shadows.
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';

function mount(source: string) {
  const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never);
  const { container } = render(createElement(NextMDView, { runtime: inst.runtime }));
  return { css: [...container.querySelectorAll('style')].map((s) => s.textContent).join('\n'), codes: inst.runtime.render().diagnostics.map((d) => d.code), html: container.innerHTML };
}
describe('direct state props', () => {
  it('hover.bg / pressed.scale / focus.shadow become real state rules', () => {
    const m = mount('@button("a", hover.bg="#00ff00", pressed.scale=0.95, focus.shadow=[0, 0, 4, "#0000ff"])');
    expect(m.css).toMatch(/:hover[^{]*\{[^}]*background(-color)?:\s*#00ff00/);
    expect(m.css).toMatch(/:active[^{]*\{[^}]*scale:0\.95/);
    expect(m.css).toMatch(/:focus[^{]*\{[^}]*box-shadow:/);
    expect(m.codes).toEqual([]);
  });
  it('an unknown property after a state is diagnosed with a suggestion (never silently ignored)', () => {
    const m = mount('@box(hover.bgg="#f00", w=10) {\n  x\n}');
    expect(m.codes).toContain('unknown-state-prop');
  });
  it('control: no state props → no :hover rule', () => { expect(mount('@box(bg="#f00") {\n  x\n}').css).not.toMatch(/:hover/); });
});
describe('gradients and shadows', () => {
  it('linear() and radial() produce native CSS gradients (2–8 stops), bad input is diagnosed', () => {
    expect(mount('@box(bg=linear("#f00", "#00f", 45)) {\n  x\n}').css).toContain('linear-gradient(45deg, #f00, #00f)');
    expect(mount('@box(bg=radial("#f00", "#00f")) {\n  x\n}').css).toContain('radial-gradient(circle, #f00, #00f)');
    expect(mount('@box(bg=linear("#f00")) {\n  x\n}').codes.length).toBeGreaterThan(0);
  });
  it('multiple and inner shadows', () => {
    const css = mount('@box(shadow=[[0, 1, 2, "#000"], ["inset", 0, 2, 4, "#111"]]) {\n  x\n}').css;
    expect(css).toMatch(/box-shadow:\s*0px 1px 2px 0px #000, inset 0px 2px 4px 0px #111/);
    expect(mount('@box(shadow=[[0,1,2,"#000"],[0,1,2,"#000"],[0,1,2,"#000"],[0,1,2,"#000"],[0,1,2,"#000"]]) {\n  x\n}').codes).toContain('bad-style-value');
  });
});
