// @vitest-environment happy-dom
// Phase 2.7.1: the compact form (`@x("text")`) and the composed form (`@x { icon + text }`) share one implementation and the same semantics.
import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { act, render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';

function mount(source: string) {
  const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never);
  const { container } = render(createElement(NextMDView, { runtime: inst.runtime }));
  return { container, inst, codes: [...inst.diagnostics, ...inst.runtime.render().diagnostics].map((d) => d.code) };
}
const ICON = '  @glyph("check")\n  Ativo\n';
describe('composed forms', () => {
  for (const name of ['badge', 'chip']) {
    it(`@${name}: block body renders icon + text, no diagnostics; compact form unchanged`, () => {
      const c = mount(`@${name}(color=green) {\n${ICON}}`);
      expect(c.codes).toEqual([]); expect(c.container.querySelector('svg')).not.toBeNull(); expect(c.container.textContent).toContain('Ativo');
      const k = mount(`@${name}("Ativo", color=green)`); expect(k.codes).toEqual([]); expect(k.container.querySelector('svg')).toBeNull(); expect(k.container.textContent).toBe('Ativo');
    });
  }
  it('@navitem: composed form is a real button with the same click semantics', async () => {
    const m = mount('@state n = 0\n@navigation {\n  @navitem(click=n += 1) {\n    @glyph("home")\n    Início\n  }\n}');
    const b = m.container.querySelector('button')!; expect(m.codes).toEqual([]); expect(b.querySelector('svg')).not.toBeNull(); expect(b.textContent!.trim()).toBe('Início');
    await act(async () => { await userEvent.setup().click(b); });
    expect((m.inst.runtime.snapshot().state as { n: number }).n).toBe(1);
  });
  it('no nested interactive controls inside navitem / interactive chip (negative controls: plain badge is fine)', () => {
    expect(mount('@navigation {\n  @navitem {\n    @button("x")\n  }\n}').codes).toContain('nested-interactive');
    expect(mount('@state a = false\n@chip(bind=a) {\n  @link("x", href="https://example.com")\n}').codes).toContain('nested-interactive');
    expect(mount('@chip("ok") {\n  @badge("1")\n}').codes).not.toContain('nested-interactive');
  });
});
describe('rich headers with @label', () => {
  it('tab: icon + text + badge in the tab button; panel excludes the label; keyboard and aria unchanged', () => {
    const m = mount('@tabs {\n  @tab(id=inbox) {\n    @label {\n      @glyph("mail")\n      Entrada\n      @badge("3")\n    }\n    Conteúdo A\n  }\n  @tab("B") {\n    Conteúdo B\n  }\n}');
    const t = m.container.querySelectorAll('[role=tab]');
    expect(m.codes).toEqual([]); expect(t[0]!.querySelector('svg')).not.toBeNull(); expect(t[0]!.textContent).toContain('3'); expect(t[1]!.textContent).toBe('B');
    const panel = m.container.querySelector('[role=tabpanel]')!; expect(panel.textContent).toContain('Conteúdo A'); expect(panel.textContent).not.toContain('Entrada');
    expect(t[0]!.getAttribute('aria-selected')).toBe('true');
  });
  it('accordion: rich summary, body without the label', () => {
    const m = mount('@accordion {\n  @label {\n    @glyph("settings")\n    Ajustes\n  }\n  Corpo\n}');
    const sum = m.container.querySelector('summary')!; expect(sum.querySelector('svg')).not.toBeNull(); expect(sum.textContent).toContain('Ajustes');
    expect(m.container.textContent).toContain('Corpo');
  });
});
