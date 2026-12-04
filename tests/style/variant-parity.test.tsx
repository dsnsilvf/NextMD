// @vitest-environment happy-dom
// L8 (benchmark): `@variant(button.ghost)` seemed to work in an external .nmdtheme but not in an inline @theme. Minimal reproductions, both sources, same assertions.
import { describe, expect, it } from 'vitest';
import { createHost } from '@nextmd/host';
import { createDefaultRegistry } from '@nextmd/components';
import { parseThemeFile } from '@nextmd/runtime';

const THEME_BODY = '  @variant(button.ghost) {\n    bg: "#ff0000"\n  }\n  @variant(button.neon) {\n    bg: "#00ff00"\n  }\n';
const bg = (inst: ReturnType<ReturnType<typeof createHost>['create']>) => (inst.inspectStyle('b').style as { self?: Record<string, string> }).self?.background;
const host = () => createHost({ security: { profile: 'trusted' } } as never);

describe('variant overrides: inline @theme and external theme share one resolution', () => {
  for (const v of ['neon', 'ghost']) {
    it(`inline @theme: @variant(button.${v}) styles @button(variant=${v})`, () => {
      const i = host().create({ source: `@theme(t) {\n${THEME_BODY}}\n@useTheme(t)\n@button("x", id=b, variant=${v})` });
      expect(bg(i)).toBe(v === 'ghost' ? '#ff0000' : '#00ff00');
    });
    it(`external theme library: the same declaration gives the same result for variant=${v}`, () => {
      const lib = parseThemeFile(`@theme(t) {\n${THEME_BODY}}`, createDefaultRegistry());
      const i = host().create({ source: `@useTheme("t")\n@button("x", id=b, variant=${v})`, styling: { library: { t: lib.themes.t! }, allowExternalThemes: true } } as never);
      expect(bg(i)).toBe(v === 'ghost' ? '#ff0000' : '#00ff00');
    });
  }
  it('negative control: without the declaration a built-in variant has no inline background rule', () => {
    const i = host().create({ source: '@button("x", id=b, variant=ghost)' });
    expect(bg(i)).toBeUndefined();
  });
});
