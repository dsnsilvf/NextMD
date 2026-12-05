// @vitest-environment happy-dom
// Phase 2.7.1: documented cascade order (docs/phase-2.7.1/style-cascade.md): theme component < variant < named style < component props < state props.
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';

const css = (source: string) => { const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never); const c = render(createElement(NextMDView, { runtime: inst.runtime })).container; return [...c.querySelectorAll('style')].map((s) => s.textContent).join('\n'); };
const THEME = '@theme {\n  @style(box) {\n    bg: "#111111"\n  }\n  @style(fancy) {\n    bg: "#222222"\n  }\n  @variant(box.alt) {\n    bg: "#555555"\n  }\n}\n';
describe('style cascade order', () => {
  it('theme component style applies by itself', () => { expect(css(THEME + '@box {\n  x\n}')).toContain('#111111'); });
  it('named style beats the theme component style, and a variant sits between them', () => { expect(css(THEME + '@box(variant=alt) {\n  x\n}')).toContain('#555555'); const s = css(THEME + '@box(style=fancy) {\n  x\n}'); expect(s).toContain('#222222'); expect(s).not.toContain('#111111'); });
  it('component props beat the named style', () => { const s = css(THEME + '@box(style=fancy, bg="#333333") {\n  x\n}'); expect(s).toContain('#333333'); expect(s).not.toContain('#222222'); });
  it('state overrides are separate rules: they never replace the base value', () => { const s = css('@box(bg="#333333", hover.bg="#444444") {\n  x\n}'); expect(s).toContain('#333333'); expect(s).toMatch(/:hover[^{]*\{background:#444444/); });
});
