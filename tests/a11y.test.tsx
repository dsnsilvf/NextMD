// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { createHost, contrastRatio, parseColor } from '@nextmd/host';

const host = createHost({ legacyUnrestricted: true });
describe('accessibility diagnostics', () => {
  it('contrast ratio follows WCAG (black/white = 21, same color = 1)', () => {
    expect(contrastRatio(parseColor('#000')!, parseColor('white')!)).toBeCloseTo(21, 1);
    expect(contrastRatio(parseColor('#777')!, parseColor('#777777')!)).toBeCloseTo(1, 5);
    expect(contrastRatio(parseColor('#767676')!, parseColor('#fff')!)).toBeGreaterThan(4.5);
  });
  it('reports low contrast on static colors (inherited background), missing names and alt; passes good content', () => {
    const bad = host.create({ source: '@card(bg="#777777", fg="#888888") {\n  @button("ok")\n  @image("asset://x")\n  @input(bind=v)\n}\n@state v = ""' }).accessibilityReport();
    const codes = bad.issues.map((i) => i.code);
    expect(codes).toContain('low-contrast'); expect(codes).toContain('image-alt'); expect(codes).toContain('input-name');
    const good = host.create({ source: '@card(bg="#ffffff", fg="#111111") {\n  @button("ok")\n}' }).accessibilityReport();
    expect(good.issues).toEqual([]); expect(good.checked).toBeGreaterThan(0);
  });
  it('skips (and counts) colors it cannot evaluate statically instead of guessing', () => {
    const r = host.create({ source: '@state c = "#fff"\n@card(bg=c, fg="#000") {\n  x\n}' }).accessibilityReport();
    expect(r.issues.filter((i) => i.code === 'low-contrast')).toEqual([]);
  });
});
