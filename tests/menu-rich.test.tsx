// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { act, render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';

const mount = (source: string) => {
  const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never);
  const { container } = render(createElement(NextMDView, { runtime: inst.runtime }));
  return { container, inst, codes: [...inst.diagnostics, ...inst.runtime.render().diagnostics].map((d) => d.code) };
};
describe('rich @item in @dropdown / @split (2.7.2)', () => {
  const SRC = '@state n = 0\n@dropdown("Account") {\n  @item(click=n += 1) {\n    @glyph("user", 14)\n    Profile\n    @badge("New")\n  }\n  @item("Sign out")\n}';
  it('renders composed content inside a real menuitem and still runs the action', async () => {
    const m = mount(SRC); expect(m.codes).toEqual([]);
    await act(async () => { await userEvent.setup().click(m.container.querySelector('button[aria-haspopup=menu]')!); });
    const items = [...m.container.querySelectorAll('[role=menuitem]')];
    expect(items.length).toBe(2); expect(items[0]!.querySelector('svg')).not.toBeNull(); expect(items[0]!.textContent).toContain('Profile'); expect(items[0]!.textContent).toContain('New'); expect(items[1]!.textContent).toBe('Sign out');
    await act(async () => { await userEvent.setup().click(items[0] as HTMLElement); });
    expect((m.inst.runtime.snapshot().state as { n: number }).n).toBe(1);
  });
  it('interactive controls inside an item are rejected (nested-interactive)', () => {
    expect(mount('@dropdown("A") {\n  @item {\n    @button("x")\n  }\n}').codes).toContain('nested-interactive');
  });
});
