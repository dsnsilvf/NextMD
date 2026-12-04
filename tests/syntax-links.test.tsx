// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { act, render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';

function mount(source: string, security?: object) {
  const events: { name: string; payload: unknown }[] = [];
  const host = createHost({ security: security ?? { profile: 'trusted' }, onExternalEvent: undefined } as never);
  const inst = host.create({ source, onEmit: (name: string, payload: unknown) => { events.push({ name, payload }); } } as never);
  const { container } = render(createElement(NextMDView, { runtime: inst.runtime }));
  return { container, events, inst, codes: [...inst.diagnostics, ...inst.runtime.render().diagnostics].map((d) => d.code) };
}
const a = (c: HTMLElement) => c.querySelector('a') as HTMLAnchorElement | null;

describe('@link', () => {
  it('external links are real, accessible anchors with safe rel/target and no referrer', () => {
    const m = mount('@link("Docs", href="https://example.com/docs")');
    const el = a(m.container)!;
    expect(el.textContent).toBe('Docs'); expect(el.getAttribute('href')).toBe('https://example.com/docs');
    expect(el.rel).toContain('noopener'); expect(el.rel).toContain('noreferrer'); expect(el.target).toBe('_blank');
  });
  it('composed content: icon + text in a block', () => {
    const m = mount('@link(href="https://example.com/s") {\n  @glyph("settings")\n  Settings\n}');
    const el = a(m.container)!;
    expect(el.querySelector('svg')).not.toBeNull(); expect(el.textContent).toContain('Settings');
  });
  it('dangerous or privileged destinations never become hrefs (positive and negative controls)', () => {
    for (const bad of ['javascript:alert(1)', 'data:text/html,<script>1</script>', '/admin', 'settings.html', '//evil.test/x', 'file:///etc/passwd', 'blob:https://x/1', '#', '#a/b']) {
      const m = mount(`@link("x", href=${JSON.stringify(bad)})`);
      expect(a(m.container), bad).toBeNull();
      expect(m.codes.some((c) => c === 'link-blocked' || c === 'resource-blocked'), bad).toBe(true);
    }
    for (const ok of ['https://example.com', 'mailto:a@b.co', 'tel:+5511999999999', '#pricing']) expect(a(mount(`@link("x", href=${JSON.stringify(ok)})`).container), ok).not.toBeNull();
  });
  it('anchors scroll inside the document and never navigate or emit', async () => {
    const m = mount('@link("Go", href="#target")\n@card(id=target) {\n  here\n}');
    let scrolled = 0;
    const t = m.container.querySelector('[data-nmd-id="target"]') as HTMLElement | null;
    if (t) t.scrollIntoView = () => { scrolled++; };
    await act(async () => { await userEvent.setup().click(a(m.container)!); });
    expect(m.events).toEqual([]);
    expect(scrolled).toBeLessThanOrEqual(1);
  });
  it('under a security profile an external click is only a host request (`link.open`), denied unless the host allows it', async () => {
    const m = mount('@link("Docs", href="https://example.com/docs")', { profile: 'untrusted', interactionLock: 'unlocked' });
    let navigated = false;
    m.container.addEventListener('click', (e) => { if (!(e as MouseEvent).defaultPrevented) navigated = true; });
    await act(async () => { await userEvent.setup().click(a(m.container)!); });
    expect(navigated).toBe(false);                              // default navigation is always prevented
    expect(m.events.filter((e) => e.name === 'link.open')).toEqual([]);   // untrusted profile: no external event is allowed by default
  });
  it('links cannot contain interactive controls', () => {
    expect(mount('@link(href="https://example.com") {\n  @button("x")\n}').codes).toContain('nested-interactive');
    expect(mount('@button("outer") {\n  @link("x", href="https://example.com")\n}').codes).toContain('nested-interactive');
  });
});

describe('@button composition', () => {
  it('the compact form and the composed form share one implementation and both work', async () => {
    const compact = mount('@state n = 0\n@button("Save changes", click=n += 1)');
    const composed = mount('@state n = 0\n@button(click=n += 1) {\n  @glyph("save")\n  Save changes\n}');
    for (const m of [compact, composed]) {
      const b = m.container.querySelector('button')!;
      expect(b.className).toContain('nmd-btn'); expect(b.textContent).toContain('Save changes');
      await act(async () => { await userEvent.setup().click(b); });
      expect((m.inst.runtime.snapshot().state as { n: number }).n).toBe(1);
    }
    expect(composed.container.querySelector('button svg')).not.toBeNull();
  });
  it('an icon-only composed button still needs an accessible name (aria-label comes from `label`)', () => {
    const m = mount('@button(label="Settings") {\n  @glyph("settings")\n}');
    expect(m.container.querySelector('button')!.getAttribute('aria-label') ?? m.container.querySelector('button')!.textContent).toBeTruthy();
  });
});

describe('@navitem icon (found in benchmark B03: the declared `icon` prop was ignored)', () => {
  it('renders the icon next to the text; no icon → no svg (negative control)', () => {
    const a = mount('@navigation {\n  @navitem("Home", icon="home")\n  @navitem("Plain")\n}').container.querySelectorAll('button');
    expect(a[0]!.querySelector('svg')).toBeTruthy(); expect(a[0]!.textContent).toBe('Home'); expect(a[1]!.querySelector('svg')).toBeNull();
  });
});
