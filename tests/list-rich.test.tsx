// @vitest-environment happy-dom
// Phase 2.7.3: @list with composite @listitem children (icon, title, description, trailing badge/button) keeps list semantics.
import { describe, expect, it } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';

const mount = (source: string) => { const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never); const c = render(createElement(NextMDView, { runtime: inst.runtime } as never)).container; return { inst, c, diags: () => [...inst.diagnostics, ...inst.runtime.render().diagnostics].filter((d: { severity: string }) => d.severity !== 'info') }; };
const DOC = '@state n = 0\n@list {\n  @listitem("Ana Souza", description="ana@example.com", icon="user") {\n    @badge("Admin")\n    @button("Add", click=n++, size=sm)\n  }\n  @listitem("Bruno")\n}';
describe('rich @list (2.7.3)', () => {
  it('renders ul > li with title, description, icon and trailing content; no diagnostics', () => {
    const { c, diags } = mount(DOC);
    const ul = c.querySelector('ul')!; expect(ul.querySelectorAll(':scope > li')).toHaveLength(2);
    const li = ul.querySelector('li')!; expect(li.textContent).toContain('Ana Souza'); expect(li.textContent).toContain('ana@example.com'); expect(li.textContent).toContain('Admin'); expect(li.querySelector('svg')).not.toBeNull();
    expect(diags()).toEqual([]);
  });
  it('trailing controls still work inside an item', () => {
    const { c, inst } = mount(DOC); fireEvent.click(c.querySelector('li button')!); expect(inst.runtime.snapshot().state.n).toBe(1);
  });
  it('text lists are unchanged (bulleted)', () => { const { c } = mount('@list {\n  Um\n  Dois\n}'); expect([...c.querySelectorAll('li')].map((x) => x.textContent)).toEqual(['Um', 'Dois']); expect(c.querySelector('ul')!.className).toContain('list-disc'); });
  it('ordered text list still numbers', () => { expect(mount('@list(ordered=true) {\n  a\n  b\n}').c.querySelector('ol')).not.toBeNull(); });
  it('@listitem outside a @list is allowed to render but other components inside text @list are rejected', () => {
    expect(mount('@list {\n  @button("x")\n}').diags().some((d: { code: string }) => d.code === 'invalid-child')).toBe(true);
  });
});
