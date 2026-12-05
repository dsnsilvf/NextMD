// @vitest-environment happy-dom
// Found by benchmark B04: `@heading(fs=44)` rendered at the level default because an inline default beat the author's class rule.
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
const h = (src: string) => { const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); const c = render(createElement(NextMDView, { runtime: inst.runtime })).container; return { el: c.querySelector('h1,h2,h3') as HTMLElement, css: [...c.querySelectorAll('style')].map((s) => s.textContent).join('') }; };
describe('heading font size', () => {
  it('an author fs wins (no inline default; the rule carries 44px)', () => { const r = h('@heading("x", level=1, fs=44)'); expect(r.el.style.fontSize).toBe(''); expect(r.css).toContain('font-size:44px'); });
  it('control: without fs the level default applies inline', () => { expect(h('@heading("x", level=1)').el.style.fontSize).toBe('1.9em'); });
});
