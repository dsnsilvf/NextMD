// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { createHost } from '@nextmd/host';
import { emptyThemeDef, type ThemeDef } from '@nextmd/core';
import { parseThemeFile } from '@nextmd/runtime';
import { createDefaultRegistry } from '@nextmd/components';
import { act, cleanup, mountDoc } from '../helpers/dom';

afterEach(cleanup);
const sheet = (m: { container: HTMLElement }) => m.container.querySelector('style[data-nmd-styles]')?.textContent ?? '';
const diag = (m: { inst: { diagnostics: { code: string }[] } }, code: string) => m.inst.diagnostics.some((d) => d.code === code);

describe('named styles, variants and states', () => {
  it('a named style becomes one generated rule for the component itself; states come after, with fixed precedence', () => {
    const m = mountDoc('@style(action) {\n  bg: primary\n  rounded: 12\n  pad: [2, 4]\n  @hover {\n    bg: danger\n  }\n  @disabled {\n    bg: muted\n  }\n}\n@button("Go", style=action)\n@button("Go2", style=action)', { security: { profile: 'trusted' } });
    const css = sheet(m);
    expect(css).toContain('background:var(--nmd-accent)'); expect(css).toContain('border-radius:12px'); expect(css).toContain('padding:calc(2 * var(--nmd-space, 4px)) calc(4 * var(--nmd-space, 4px))');
    expect(css.indexOf(':hover')).toBeLessThan(css.indexOf(':disabled'));      // later state wins: disabled after hover
    expect(css).toMatch(/:hover:not\(:disabled\)/);                            // a hover style can never apply to a disabled control
    expect(css.split('\n').filter(Boolean).length).toBe(3);                    // two buttons share one rule set (deduplicated)
    const wrappers = m.container.querySelectorAll('.nmd-root > [data-nmd-deco]');
    expect(wrappers).toHaveLength(2);
    expect(wrappers[0]!.className).toBe(wrappers[1]!.className);
  });
  it('a custom variant on a component that has built-in variants: built-ins keep working', () => {
    const m = mountDoc('@variant(button.neon) {\n  bg: none\n  border: "#22d3ee"\n  shadow: glow\n}\n@button("A", variant="neon")\n@button("B", variant="ghost")', { security: { profile: 'trusted' } });
    expect(sheet(m)).toContain('box-shadow:0 0 14px'); expect(sheet(m)).toContain('border-color:#22d3ee');
    expect(m.container.querySelectorAll('.nmd-btn-ghost')).toHaveLength(1);
    expect(diag(m, 'unknown-variant')).toBe(false);
  });
  it('unknown styles / variants / properties are diagnostics, never silently CSS', () => {
    const m = mountDoc('@style(x) {\n  colour: red\n  bg: 5\n}\n@button("A", style=nope, variant="zzz")\n@card(style=x) {\n  a\n}', { security: { profile: 'trusted' } });
    expect(diag(m, 'unknown-style')).toBe(true); expect(diag(m, 'unknown-variant')).toBe(true); expect(diag(m, 'unknown-style-prop')).toBe(true); expect(diag(m, 'bad-style-value')).toBe(true);
  });
  it('a style named like a component is that component\'s default style (document theme layer)', () => {
    const m = mountDoc('@style(badge) {\n  bg: "#111111"\n  fg: white\n}\n@badge("x")\n@badge("y", bg="#222222")', { security: { profile: 'trusted' } });
    const css = sheet(m);
    expect(css).toContain('background:#111111'); expect(css).toContain('background:#222222');     // the second badge's own property wins over the default
  });
  it('composition: later named styles win; extends starts from another style', () => {
    const m = mountDoc('@style(a) {\n  bg: red\n  fg: white\n}\n@style(b) {\n  bg: blue\n}\n@style(c, extends="a") {\n  rounded: 4\n}\n@card(style="a b") {\n  x\n}\n@card(style=c) {\n  y\n}', { security: { profile: 'trusted' } });
    const css = sheet(m);
    expect(css).toContain('background:#2563eb'); expect(css).toContain('color:#ffffff'); expect(css).toContain('border-radius:4px'); expect(css).toContain('background:#dc2626');
  });
});

describe('tokens and themes', () => {
  it('dotted tokens with references; cycles are reported and dropped', () => {
    const m = mountDoc('@theme {\n  color.brand: "#ff0066"\n  color.accent: color.brand\n  color.a: color.b\n  color.b: color.a\n  spacing.md: 12\n}\n@card(bg=color.accent) {\n  x\n}', { security: { profile: 'trusted' } });
    const root = m.root;
    expect(root.style.getPropertyValue('--nmd-t-color-brand')).toBe('#ff0066');
    expect(root.style.getPropertyValue('--nmd-t-color-accent')).toBe('#ff0066');
    expect(root.style.getPropertyValue('--nmd-t-spacing-md')).toBe('12px');
    expect(root.style.getPropertyValue('--nmd-t-color-a')).toBe('');
    expect(diag(m, 'token-cycle')).toBe(true);
    expect(sheet(m)).toContain('background:var(--nmd-t-color-accent)');
  });
  it('named themes switch reactively through @useTheme and keep state, input values and DOM identity', async () => {
    const SRC = '@state mode = "dark"\n@state name = ""\n@theme(dark) {\n  background: "#111827"\n  @style(card) {\n    bg: "#1f2937"\n  }\n}\n@theme(light) {\n  background: "#ffffff"\n  @style(card) {\n    bg: "#f3f4f6"\n  }\n}\n@useTheme(mode)\n@card {\n  @input("Nome", bind=name)\n}\n@button("Alternar", click=mode = mode == "dark" ? "light" : "dark")';
    const m = mountDoc(SRC, { security: { profile: 'trusted' } });
    const input = m.container.querySelector('input') as HTMLInputElement;
    await act(async () => { await userEvent.setup().type(input, 'Ana'); });
    expect(m.root.style.getPropertyValue('--nmd-bg')).toBe('#111827');
    expect(sheet(m)).toContain('background:#1f2937');
    await act(async () => { await userEvent.setup().click(m.getByText('Alternar')); });
    expect(m.root.style.getPropertyValue('--nmd-bg')).toBe('#ffffff');
    expect(sheet(m)).toContain('background:#f3f4f6'); expect(sheet(m)).not.toContain('background:#1f2937');      // the old rule is released, not accumulated
    expect(m.container.querySelector('input')).toBe(input);                                                    // same DOM node
    expect(input.value).toBe('Ana');
    expect(m.inst.runtime.snapshot().state.name).toBe('Ana');
  });
  it('@scope applies a named theme to a subtree only', () => {
    const m = mountDoc('@theme(dark) {\n  background: "#000000"\n  primary: "#ff00ff"\n}\n@card {\n  fora\n}\n@scope(theme="dark") {\n  @card {\n    dentro\n  }\n}', { security: { profile: 'trusted' } });
    const scoped = m.container.querySelector('[data-nmd-pass][style*="--nmd-accent"]') as HTMLElement;
    expect(scoped).not.toBeNull(); expect(scoped.textContent).toContain('dentro'); expect(scoped.textContent).not.toContain('fora');
    expect(m.root.style.getPropertyValue('--nmd-accent')).toBe('');
  });
  it('legacy documents are unchanged: @theme dark is still the dark scheme tokens', () => {
    const m = mountDoc('@theme {\n  primary: "#6366f1"\n}\n@theme dark {\n  background: "#09090b"\n}\n@card {\n  x\n}', { security: { profile: 'trusted' } });
    expect(m.inst.runtime.render().theme.dark.background).toBe('#09090b');
    expect(m.inst.runtime.render().theme.base.primary).toBe('#6366f1');
  });
});

describe('host design system: extend / replace / unstyled', () => {
  const ds: ThemeDef = { ...emptyThemeDef('brand'), tokens: { base: { 'color.brand': '#00aa88' }, light: {}, dark: {} }, components: { button: { props: { bg: 'color.brand', fg: 'white', rounded: 'full' }, states: { hover: { bg: 'primary' } } } } };
  it('extend: the design system styles components on top of the defaults; replace/unstyled mark the root so decoration is reset', () => {
    const extend = mountDoc('@button("Ok")', { designSystem: { mode: 'extend', source: ds } });
    expect(sheet(extend)).toContain('background:var(--nmd-t-color-brand)'); expect(sheet(extend)).toContain('border-radius:9999px');
    expect(extend.root.hasAttribute('data-nmd-ds')).toBe(false);
    expect(extend.root.style.getPropertyValue('--nmd-t-color-brand')).toBe('#00aa88');
    const replace = mountDoc('@button("Ok")', { designSystem: { mode: 'replace', source: ds } });
    expect(replace.root.getAttribute('data-nmd-ds')).toBe('replace');
    const bare = mountDoc('@button("Ok")', { designSystem: { mode: 'unstyled' } });
    expect(bare.root.getAttribute('data-nmd-ds')).toBe('unstyled');
    expect(bare.container.querySelector('button')).not.toBeNull();       // structure, behavior and semantics are intact
  });
  it('the design system can be switched at runtime without touching state', async () => {
    const m = mountDoc('@state n = 0\n@button("inc", click=n++)', { designSystem: { mode: 'extend', source: ds } });
    await act(async () => { await userEvent.setup().click(m.getByText('inc')); });
    const btn = m.container.querySelector('button')!;
    act(() => { m.inst.setStyling({ designSystem: { mode: 'extend', source: { ...ds, components: { button: { props: { bg: 'danger' } } } } } }); });
    expect(sheet(m)).toContain('background:var(--nmd-err)');
    expect(m.container.querySelector('button')).toBe(btn);
    expect(m.inst.runtime.snapshot().state.n).toBe(1);
  });
  it('document values sit above the host design system in the cascade; origins can be inspected', () => {
    const m = mountDoc('@style(button) {\n  rounded: 2\n}\n@button("Ok", bg="red")', { designSystem: { mode: 'extend', source: ds }, styling: { trace: true } });
    const el = m.inst.runtime.render().nodes.find((n) => n.type === 'element' && n.name === 'button') as { sx?: { origins?: Record<string, string> } };
    expect(el.sx!.origins).toMatchObject({ bg: 'component properties', fg: 'host design system', rounded: 'document theme', 'hover:bg': 'host design system' });
  });
});

describe('host policy', () => {
  it('allowDocumentThemes=false ignores document themes, styles and useTheme; allowComponentVariants=false ignores variants; reactive styles can be denied', () => {
    const SRC = '@state on = true\n@theme {\n  primary: "#ff0000"\n}\n@style(card) {\n  bg: red\n}\n@variant(button.x) {\n  bg: blue\n}\n@card {\n  a\n}\n@button("b", variant="x", bg=on ? "green" : "blue")';
    const off = mountDoc(SRC, { styling: { allowDocumentThemes: false } });
    expect(sheet(off)).not.toContain('#ef4444'); expect(off.inst.runtime.render().theme.base.primary).toBeUndefined(); expect(diag(off, 'document-themes-denied')).toBe(true);
    const nov = mountDoc(SRC, { styling: { allowComponentVariants: false } });
    expect(diag(nov, 'variants-denied')).toBe(true);
    const nore = mountDoc(SRC, { styling: { allowReactiveStyles: false } });
    expect(diag(nore, 'reactive-style-denied')).toBe(true);
  });
  it('protected tokens and properties cannot be set by documents; a surface or instance can narrow but not widen', () => {
    const SRC = '@theme {\n  security.warning: red\n  color.brand: "#123456"\n}\n@card(shadow=glow, bg=red) {\n  x\n}';
    const m = mountDoc(SRC, { styling: { protectedTokens: ['color.brand'], protectedProps: ['shadow'] } });
    expect(m.root.style.getPropertyValue('--nmd-t-color-brand')).toBe('');
    expect(diag(m, 'protected-token')).toBe(true); expect(diag(m, 'protected-style')).toBe(true);
    expect(sheet(m)).not.toContain('box-shadow'); expect(sheet(m)).toContain('background');
    const host = createHost({ styling: { allowComponentVariants: false } });
    const inst = host.create({ source: '@variant(card.x) {\n  bg: red\n}\n@card(variant="x") {\n  a\n}', styling: { allowComponentVariants: true } });
    expect(inst.getStyling().allowComponentVariants).toBe(false);          // the instance cannot widen what the host denied
  });
  it('external theme libraries need allowExternalThemes; @theme(x, extends=lib) and @useTheme(lib) work only then', () => {
    const lib = parseThemeFile('@theme(brand) {\n  primary: "#abcdef"\n  @style(card) {\n    bg: "#abcdef"\n  }\n}', createDefaultRegistry());
    expect(lib.ok).toBe(true);
    const SRC = '@useTheme("brand")\n@card {\n  x\n}';
    const denied = mountDoc(SRC, { styling: { library: { brand: lib.themes.brand! } } });
    expect(sheet(denied)).not.toContain('abcdef'); expect(diag(denied, 'unknown-theme')).toBe(true);
    const ok = mountDoc(SRC, { styling: { library: { brand: lib.themes.brand! }, allowExternalThemes: true } });
    expect(sheet(ok)).toContain('background:#abcdef'); expect(ok.root.style.getPropertyValue('--nmd-accent')).toBe('#abcdef');
  });
});

describe('theme files carry data only', () => {
  const reg = createDefaultRegistry();
  it('parses tokens, styles, variants and states; keeps the trust classification of whoever loads it', () => {
    const f = parseThemeFile('@theme(midnight) {\n  primary: "#818cf8"\n  color.surface: "#1f2937"\n  @style(button) {\n    bg: primary\n    @hover {\n      opacity: 0.9\n    }\n  }\n  @variant(button.neon) {\n    border: "#22d3ee"\n  }\n}\n@style(actionButton) {\n  bg: primary\n}', reg);
    expect(f.ok).toBe(true);
    expect(f.themes.midnight!.components.button!.props.bg).toBe('primary');
    expect(f.themes.midnight!.variants['button.neon']).toBeDefined();
    expect(f.base.styles.actionButton).toBeDefined();
  });
  it('rejects state, components, content, actions and reactive values', () => {
    for (const bad of ['@state x = 1\n@theme(a) {\n  primary: red\n}', '@button("x", click=1)', 'texto solto', '@component Box() {\n  @card {\n    x\n  }\n}']) {
      const f = parseThemeFile(bad, reg);
      expect(f.ok, bad).toBe(false);
      expect(f.diagnostics.some((d) => d.code === 'theme-file-content'), bad).toBe(true);
    }
    const r = parseThemeFile('@theme(a) {\n  @style(card) {\n    bg: x ? red : blue\n  }\n}', reg);
    expect(r.themes.a?.components.card?.props.bg).toBeUndefined();
  });
});
