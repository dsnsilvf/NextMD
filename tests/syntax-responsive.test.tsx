// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { act, render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { parse } from '@nextmd/parser';

const SRC = `@grid(cols=4, md.cols=2, sm.cols=1) {
  @for i in [1, 2, 3, 4] key=i {
    @card("c{{ i }}") {
      x
    }
  }
}`;
const cols = (c: HTMLElement) => (c.querySelector('.nmd-grid') as HTMLElement).style.getPropertyValue('--cols');
function mount(source: string, width: number | null) {
  const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source });
  if (width !== null) inst.runtime.setSurface({ width });
  const r = render(createElement(NextMDView, { runtime: inst.runtime }));
  return { ...r, inst, diags: () => [...inst.diagnostics, ...inst.runtime.render().diagnostics] };
}

describe('responsive arguments (container based: the SURFACE width, not the window)', () => {
  it('parses `md.cols=2` as a prefixed argument without duplicating the tree', () => {
    const g = parse(SRC).document.children[0]!;
    expect(g.type === 'Element' && g.args.map((a) => a.name)).toEqual(['cols', 'md.cols', 'sm.cols']);
  });
  it('wide / medium / narrow surfaces pick base, md and sm; smaller breakpoints win', () => {
    expect(cols(mount(SRC, 1400).container)).toBe('4');
    expect(cols(mount(SRC, 1000).container)).toBe('2');
    expect(cols(mount(SRC, 600).container)).toBe('1');
    expect(cols(mount(SRC, 1024).container)).toBe('2');      // at most 1024 → md
    expect(cols(mount(SRC, 1048).container)).toBe('4');      // just above → base (width is reported in 8px steps)
  });
  it('unmeasured surface uses base values (no guessing)', () => {
    expect(cols(mount(SRC, null).container)).toBe('4');
  });
  it('resizing the surface at run time re-resolves, without remounting the cards', async () => {
    const m = mount(SRC, 1400);
    const card = m.container.querySelector('section')!;
    await act(async () => { m.inst.runtime.setSurface({ width: 500 }); });
    expect(cols(m.container)).toBe('1');
    await act(async () => { m.inst.runtime.setSurface({ width: 1400 }); });
    expect(cols(m.container)).toBe('4');
    expect(m.container.querySelector('section')).toBe(card);    // same DOM node: no tree duplication, no remount
  });
  it('responsive visibility and direction work on any property', () => {
    const src = '@row(sm.visible=false) {\n  @badge("a")\n}\n@badge("tail")';
    const wide = mount(src, 1400), narrow = mount(src, 400);
    expect(wide.container.textContent).toContain('a'); expect(narrow.container.querySelector('[hidden]') ?? narrow.container.querySelector('[style*="display: none"]')).not.toBeNull();
  });
  it('diagnostics: unknown breakpoints and properties that cannot vary are errors, unknown properties after a prefix are reported', () => {
    expect(mount('@grid(xl9.cols=2) {\n  x\n}', 800).diags().map((d) => d.code)).toContain('unknown-breakpoint');
    expect(mount('@state a = 1\n@input("x", md.bind=a)', 800).diags().map((d) => d.code)).toContain('responsive-unsupported');
    expect(mount('@grid(md.colz=2) {\n  x\n}', 800).diags().map((d) => d.code)).toContain('unknown-prop');
  });
  it('resize storms are rate limited by the runtime (no reactive explosion)', () => {
    const m = mount(SRC, 1400);
    for (let i = 0; i < 100; i++) m.inst.runtime.setSurface({ width: 400 + (i % 2) * 800 });
    expect(m.diags().some((d) => d.code === 'surface-rate')).toBe(true);
  });
});
