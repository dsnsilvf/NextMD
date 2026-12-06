import { describe, expect, it } from 'vitest';
import { createDefaultRegistry } from '@nextmd/components';
import { compile } from '@nextmd/runtime';
import { createHost } from '@nextmd/host';

const reg = createDefaultRegistry();
const codes = (src: string) => compile(src, reg).diagnostics.map((d) => d.code);
const cols = (src: string, w: number): unknown => {
  const i: any = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); i.runtime.setSurface({ width: w });
  const find = (n: any): any => (n?.name === 'grid' ? n : (n?.children ?? []).map(find).find(Boolean));
  return find({ children: i.runtime.render().nodes })?.props?.cols;
};
const G = (a: string) => `@grid(${a}) {\n@badge("a")\n}`;

describe('responsive semantics: breakpoints are MAX-width, the unprefixed value is the widest layout (deterministic viewports)', () => {
  const desktopFirst = G('cols=4, md.cols=2, sm.cols=1');
  it.each([[400, 1], [640, 1], [648, 2], [1024, 2], [1032, 4], [1280, 4], [1600, 4]])('desktop-first ladder at %ipx -> %i columns', (w, c) => expect(cols(desktopFirst, w)).toBe(c));
  it('surface width is rounded to 8px, so a breakpoint edge is decided on the rounded width (641 counts as 640)', () => {
    expect(cols(desktopFirst, 641)).toBe(1); expect(cols(desktopFirst, 644)).toBe(2); expect(cols(desktopFirst, 1025)).toBe(2);
  });
  it('the smallest matching breakpoint wins; lg is only up to 1280', () => {
    const s = G('cols=1, lg.cols=3, md.cols=2');
    expect([cols(s, 1200), cols(s, 900), cols(s, 1400)]).toEqual([3, 2, 1]);
  });
  it('a mobile-first ladder is accepted but warned about, with the desktop-first rewrite', () => {
    const mf = G('cols=1, md.cols=2, lg.cols=4');
    expect([cols(mf, 400), cols(mf, 1200), cols(mf, 1400)]).toEqual([2, 4, 1]);   // what it really does: 1 column on the WIDEST screens
    const d = compile(mf, reg).diagnostics.find((x) => x.code === 'breakpoint-mobile-first');
    expect(d?.severity).toBe('warning'); expect(d?.hint ?? d?.message).toMatch(/cols=4, md\.cols=2, sm\.cols=1/);
  });
  it('no warning for a correct desktop-first ladder, for equal values, for non-numeric values or for a single override', () => {
    for (const s of [desktopFirst, G('cols=2, md.cols=2, lg.cols=2'), G('cols=1, md.cols=2'), G('cols=2, lg.cols=1, md.cols=1'), '@box(pad=1, md.pad=2, lg.pad=3) {\n@badge("a")\n}'.replace('pad=1', 'bg="#e11"')]) expect(codes(s), s).not.toContain('breakpoint-mobile-first');
  });
});
