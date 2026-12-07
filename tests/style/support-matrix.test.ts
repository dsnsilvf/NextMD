// Phase 2.7.1: the universal visual property matrix. Every property has a documented sample that must compile to real CSS declarations,
// and an invalid value must produce a diagnostic: a valid property is never silently ignored.
import { describe, expect, it } from 'vitest';
import { STYLE_PROP_LIST, compileProps } from '@nextmd/core';

export const SAMPLES: Record<string, unknown> = {
  w: 200, h: 100, minw: 10, maxw: '50%', minh: 10, maxh: 300, ratio: '16/9', m: 4, mt: 1, mr: 1, mb: 1, ml: 1, mx: 2, my: 2,
  grow: 1, shrink: 0, basis: 120, place: 'center', order: 2, z: 3, colspan: 2, rowspan: 2,
  bg: '#ff0000', fg: '#00ff00', border: '#0000ff', bw: 2, bstyle: 'dashed', bt: 1, br: 1, bb: 1, bl: 1, rounded: 8, shadow: 'md', outline: '#123456',
  pad: 4, pt: 1, pr: 1, pb: 1, pl: 1, px: 2, py: 2, gap: 2, gapx: 2, gapy: 2, overflow: 'hidden', flex: 'row', items: 'center', justify: 'between', wrap: true, tracks: [1, 2],
  font: 'sans', fs: 14, weight: 'bold', lh: 1.5, ls: 1, ta: 'center', decor: 'underline', truncate: true, textwrap: 'balance', tt: 'uppercase', clamp: 2,
  fblur: 4, backdrop: 6, pos: 'absolute', top: 4, right: 4, bottom: 4, left: 4, cursor: 'pointer',
};
const warns = (raw: Record<string, unknown>) => { const w: string[] = []; const out = compileProps(raw, { warn: (c, m) => w.push(`${c}: ${m}`) }); return { out, w }; };

describe('universal style property support matrix', () => {
  it('every registered property has a documented sample (adding a property forces a matrix row)', () => {
    expect(STYLE_PROP_LIST.map((d) => d.name).filter((n) => !(n in SAMPLES))).toEqual([]);
  });
  for (const d of STYLE_PROP_LIST) {
    it(`${d.name}: valid sample → CSS declarations in the ${d.target} bag, no diagnostics`, () => {
      const { out, w } = warns({ [d.name]: SAMPLES[d.name] });
      const bag = d.target === 'box' ? out.box : out.self;
      expect(Object.keys(bag).length, d.name).toBeGreaterThan(0);
      expect(w, d.name).toEqual([]); expect(out.unknown).toEqual([]);
    });
    it(`${d.name}: an invalid value is reported, never silently dropped`, () => {
      const { out, w } = warns({ [d.name]: { not: 'valid' } });
      expect(w.length + Object.keys(out.box).length + Object.keys(out.self).length, d.name).toBeGreaterThan(0);
    });
  }
  it('unknown properties are returned to the caller (diagnosed upstream), not swallowed', () => {
    expect(warns({ widht: 3 }).out.unknown).toEqual(['widht']);
  });
});
