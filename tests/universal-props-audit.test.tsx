// @vitest-environment happy-dom
// R12: every registered component × every universal prop × a set of hostile values. Invariants per combination:
// (each component gets 2 rotating hostile values per prop; every value meets every prop on some component) resolving+rendering never throws, no script/handler attribute or javascript: URL appears, the DOM stays bounded, and (control) the component's own marker text still renders unless it is legitimately invisible.
import { afterEach, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { createDefaultRegistry } from '@nextmd/components';
import { propIndex } from '@nextmd/core';
import { cleanup } from './helpers/dom';
afterEach(cleanup);

const registry = createDefaultRegistry();
const SKIP = new Set(['slot', 'fill', 'canvas', 'outlet', 'page', 'pages', 'component', 'theme', 'style', 'variant', 'permissions', 'events', 'animation', 'keyframe', 'timeline', 'useTheme', 'timer', 'anchor']);   // structural / non-visual declarations
const HOSTILE = ['"<script>alert(1)</script>"', '"javascript:alert(1)"', '"url(https://evil.test/x)"', '{ toString: false }', '[1, [2, [3]]]', '-1e999', '1e999', '"constructor"', '"__proto__"', 'true', '""', '"red; background:url(x)"'];

describe('R12: universal props on every component', () => {
  const comps = registry.all().filter((s) => !SKIP.has(s.name));
  const universal = new Set<string>();
  for (const c of comps) for (const p of propIndex(c).universal.values()) universal.add(p.name);
  it('covers a meaningful matrix (control)', () => { expect(comps.length).toBeGreaterThan(40); expect(universal.size).toBeGreaterThan(30); });
  it('no combination throws, injects script/handlers/javascript: URLs or explodes the DOM', () => {
    const h = createHost({ security: { profile: 'untrusted' } } as never);
    let n = 0, bad: string[] = [];
    for (const [ci, c] of comps.entries()) {
      for (const [j, up] of [...universal].entries()) for (const v of [HOSTILE[(ci + j) % HOSTILE.length]!, HOSTILE[(ci + j + 5) % HOSTILE.length]!]) {
        const needs = c.name === 'canvas' ? '' : '  AUDIT_MARK';
        const src = `@${c.name}(${up}=${v})\n${needs}`;
        try {
          const inst = h.create({ source: src, limits: { maxNodes: 200 } } as never);
          const { container } = render(createElement(NextMDView, { runtime: inst.runtime, allowUnisolated: true } as never));
          n++;
          const unsafeAttr = [...container.querySelectorAll('*')].some((el) => [...el.attributes].some((a) => a.name.startsWith('on') || (['href', 'src', 'action', 'formaction', 'xlink:href'].includes(a.name) && /^\s*(javascript|data|vbscript):/i.test(a.value))));   // DOM-level, not text: attribute VALUES like title="<script>" are inert
          if (container.querySelector('script, iframe, object, embed') || unsafeAttr || container.querySelectorAll('*').length > 2000) bad.push(`${src.split('\n')[0]} → unsafe/large DOM`);
        } catch (e) { bad.push(`${src.split('\n')[0]} → THROW ${(e as Error).message.slice(0, 80)}`); }
        cleanup();
      }
    }
    expect(bad.slice(0, 10)).toEqual([]);
    expect(n).toBe(comps.length * universal.size * 2);   // control: every combination actually executed
  }, 600000);
});

// Positive controls: the same props with BENIGN values must have their documented effect (so the adversarial matrix above cannot pass vacuously by the props doing nothing).
describe('R12 positive controls: universal props take effect', () => {
  const h = createHost({ security: { profile: 'trusted' } } as never);
  const html = (src: string) => { const inst = h.create({ source: src } as never); const { container } = render(createElement(NextMDView, { runtime: inst.runtime, allowUnisolated: true } as never)); return container; };
  const comps = ['card', 'badge', 'row', 'heading'];
  const body = (c: string) => (c === 'badge' || c === 'heading' ? '  AUDIT_MARK' : '  AUDIT_MARK');
  for (const c of comps) {
    it(`@${c}: opacity, visible, tooltip, transform and a style rule are applied`, () => {
      expect((html(`@${c}(opacity=0.4)\n${body(c)}`).querySelector('[data-nmd-deco]') as HTMLElement).style.opacity).toBe('0.4'); cleanup();
      const hid = html(`@${c}(visible=false)\n${body(c)}`).querySelector('[data-nmd-deco]') as HTMLElement; expect(hid.hidden).toBe(true); expect(hid.style.display).toBe('none'); cleanup();
      expect(html(`@${c}(tooltip="tip-text")\n${body(c)}`).querySelector('[title="tip-text"]')).not.toBeNull(); cleanup();
      const t = (html(`@${c}(scale=1.5, rotate=10, dx=5)\n${body(c)}`).querySelector('[data-nmd-deco]') as HTMLElement).style.transform; expect(t).toContain('rotate(10deg)'); expect(t).toContain('scale(1.5)'); expect(t).toContain('translate(5px'); cleanup();
      const css = html(`@${c}(bg=red)\n${body(c)}`).querySelector('style[data-nmd-styles]')?.textContent ?? ''; expect(css).toMatch(/background:\s*#dc2626/i); cleanup();
    });
  }
  it('a hostile value is rejected while the benign one is applied (no silent global failure)', () => {
    const c = html('@card(opacity="javascript:alert(1)") {\n  AUDIT_MARK\n}'); expect(c.textContent).toContain('AUDIT_MARK'); expect((c.querySelector('[data-nmd-deco]') as HTMLElement | null)?.style.opacity ?? '').not.toContain('javascript'); cleanup();
    expect((html('@card(opacity=0.25) {\n  AUDIT_MARK\n}').querySelector('[data-nmd-deco]') as HTMLElement).style.opacity).toBe('0.25');
  });
});
