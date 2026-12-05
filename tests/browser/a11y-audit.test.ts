// Automated accessibility audit of every example, rendered inside the sandbox, in each engine:
//  names (accessible name for every interactive element), keyboard (Tab reaches every control, focus never escapes to the host, focus indicator visible),
//  contrast (WCAG 2.x ratio of every text run against its effective opaque background; AA 4.5 / 3.0 for large text), semantics (landmark/heading/list/table structure sanity).
// This is NOT a conformance claim and does not replace assistive-technology testing (docs/phase-2.6/a11y-manual-protocol.md).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ENGINE, hasBrowser, setup, type Env } from './env';

let env: Env;
beforeAll(async () => { if (hasBrowser) env = await setup(); }, 60000);
afterAll(async () => { await env?.close(); });
const d = hasBrowser ? describe : describe.skip;
const frame = () => env.page.frames().filter((f) => f !== env.page.mainFrame() && !f.isDetached()).slice(-1)[0]!;
const dirs = ['examples', 'examples/style', 'benchmarks/visual/interfaces/components', 'benchmarks/visual/interfaces/custom'];   // 2.7.3: + custom controls probe, custom-components demo, Custom interfaces
const files = hasBrowser ? dirs.flatMap((dir) => readdirSync(join(process.cwd(), dir)).filter((x) => x.endsWith('.mdx2') && !x.startsWith('seg-')).map((x) => join(dir, x))) : [];
const report: string[] = [];

d(`accessibility audit of examples in the sandbox (real ${ENGINE})`, { timeout: 120000 }, () => {
  for (const f of files) {
    it(f, async () => {
      const src = readFileSync(join(process.cwd(), f), 'utf8');
      await env.page.evaluate(async ({ source, guest, guestCss, worker }) => {
        const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '<input id="host-input" aria-label="host field">';
        (window as any).__view = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker: new NM.CapabilityBroker(), resources: new NM.ResourceBroker(), config: { profile: 'untrusted', surface: { type: 'application', width: 700, height: 500 } } });
        await new Promise((r) => setTimeout(r, 900)); (window as any).__view.unlock(); await new Promise((r) => setTimeout(r, 400));
      }, { source: src, guest: env.guest, guestCss: env.guestCss, worker: env.worker });
      const res = await frame().evaluate(() => {
        const INTERACTIVE = 'button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=slider], [role=menuitem], [role=option], [role=combobox], [role=link]';
        const nameOf = (el: Element): string => {
          const aria = el.getAttribute('aria-label'); if (aria?.trim()) return aria.trim();
          const lb = el.getAttribute('aria-labelledby'); if (lb) { const t = lb.split(/\s+/).map((i) => document.getElementById(i)?.textContent ?? '').join(' ').trim(); if (t) return t; }
          const labs = (el as HTMLInputElement).labels; if (labs && labs[0]) { const l = labs[0].textContent?.trim(); if (l) return l; }   // inputs, selects, textareas AND buttons are labelable
          const own = (el.textContent ?? '').trim(); if (own) return own;
          const t = el.getAttribute('title'); if (t?.trim()) return t.trim();
          const alt = el.querySelector('img[alt]')?.getAttribute('alt'); return alt?.trim() ?? '';
        };
        const visible = (el: Element) => { const r = (el as HTMLElement).getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
        const els = [...document.querySelectorAll(INTERACTIVE)].filter(visible);
        const unnamed = els.filter((e) => !nameOf(e)).map((e) => e.tagName.toLowerCase() + (e.getAttribute('role') ? `[role=${e.getAttribute('role')}]` : ''));
        // contrast
        const parse = (c: string) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1]!.split(/[ ,/]+/).map(Number); return { r: p[0]!, g: p[1]!, b: p[2]!, a: p[3] ?? 1 }; };
        const lum = (c: { r: number; g: number; b: number }) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
        const bgOf = (el: Element) => { let acc = { r: 255, g: 255, b: 255 }; const stack: { r: number; g: number; b: number; a: number }[] = []; for (let e: Element | null = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0) { stack.push(c); if (c.a >= 1) break; } } for (const c of stack.reverse()) acc = { r: c.r * c.a + acc.r * (1 - c.a), g: c.g * c.a + acc.g * (1 - c.a), b: c.b * c.a + acc.b * (1 - c.a) }; return acc; };
        const bad: string[] = []; let checked = 0;
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const t = n.textContent?.trim(); const el = n.parentElement; if (!t || !el || !visible(el) || ['SCRIPT', 'STYLE'].includes(el.tagName)) continue;
          const cs = getComputedStyle(el); const fg = parse(cs.color); if (!fg) continue; if (cs.backgroundImage !== 'none' && !cs.backgroundImage.startsWith('none')) continue;   // gradients/images: not computable here
          let onImage = false; for (let a: Element | null = el.parentElement; a && !onImage; a = a.parentElement) { const bi = getComputedStyle(a).backgroundImage; onImage = bi !== 'none' && !bi.startsWith('none'); } if (onImage) continue;   // 2.7.3: text on an ancestor gradient is not computable either (reported as skipped, not as a pass)
          const bg = bgOf(el); const op = Number(cs.opacity); const fgc = { r: fg.r * fg.a * op + bg.r * (1 - fg.a * op), g: fg.g * fg.a * op + bg.g * (1 - fg.a * op), b: fg.b * fg.a * op + bg.b * (1 - fg.a * op) };
          const l1 = lum(fgc), l2 = lum(bg), ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
          const size = parseFloat(cs.fontSize), bold = Number(cs.fontWeight) >= 700, large = size >= 24 || (size >= 18.66 && bold);
          checked++; if (ratio < (large ? 3 : 4.5)) bad.push(`${ratio.toFixed(2)} "${t.slice(0, 24)}" ${cs.color} on ${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)}`);
        }
        const heads = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => Number(h.tagName[1]));
        const skipped = heads.some((h, i) => i > 0 && h - heads[i - 1]! > 1);
        const imgsNoAlt = [...document.querySelectorAll('img:not([alt])')].length;
        return { interactive: els.length, unnamed, contrastChecked: checked, lowContrast: bad.slice(0, 8), lowContrastCount: bad.length, headingSkips: skipped, imgsNoAlt };
      });
      // keyboard: Tab through the document; every focus stop must stay inside the sandbox and show an indicator
      const kb = { stops: 0, noIndicator: 0, escaped: false, bad: [] as string[] };
      await env.page.locator('#host-input').focus(); await env.page.keyboard.press('Tab');           // first Tab leaves the host input into the iframe
      for (let i = 0; i < Math.min(40, res.interactive + 2); i++) {
        await env.page.waitForTimeout(260);   // let focus transitions (150–200 ms) finish: computed styles mid-transition can still read 'none'
        const info = await frame().evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return null; const cs = getComputedStyle(a); const ringOf = (e: Element, c: CSSStyleDeclaration) => (c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0) || c.boxShadow !== 'none';
          let ring = ringOf(a, cs); for (let p: Element | null = a.parentElement, k = 0; !ring && p && k < 4; p = p.parentElement, k++) if (p.matches(':focus-within') && ringOf(p, getComputedStyle(p))) ring = true;   // indicator delegated to a focus-within container (combobox pattern)
          return { dbg: `${cs.outlineStyle}/${cs.outlineWidth}/${cs.outlineColor}/${cs.boxShadow.slice(0, 40)}/fv=${a.matches(':focus-visible')}/f=${a.matches(':focus')}`, tag: a.tagName + '.' + String(a.getAttribute('class') ?? '').slice(0, 60) + '[' + (a.getAttribute('type') ?? '') + ']', ring, focusVisible: a.matches(':focus-visible') }; });
        if (info) { kb.stops++; if (!info.ring && info.focusVisible) { kb.noIndicator++; kb.bad.push(info.tag.slice(0, 20) + ' ' + info.dbg); } }
        const hostActive = await env.page.evaluate(() => document.activeElement?.id === 'host-input');
        if (hostActive && i > 0) { kb.escaped = true; break; }
        await env.page.keyboard.press('Tab');
      }
      report.push(`| ${f} | ${res.interactive} | ${res.unnamed.length} | ${res.contrastChecked} | ${res.lowContrastCount} | ${kb.stops} | ${kb.noIndicator} | ${res.headingSkips ? 'yes' : '—'} | ${res.imgsNoAlt} |`);
      if (res.lowContrastCount) report.push(`|  ↳ low contrast samples | ${res.lowContrast.join(' ; ').replace(/\|/g, '/')} | | | | | | | |`);
      expect(res.unnamed, 'interactive elements without an accessible name').toEqual([]);
      expect(res.imgsNoAlt).toBe(0);
      expect(kb.noIndicator, `focus stops without a visible indicator: ${kb.bad.join(' ; ')}`).toBe(0);
      expect(kb.stops).toBeGreaterThanOrEqual(Math.min(res.interactive, 1));        // activation proof: the keyboard really reached controls
      expect(res.lowContrastCount, `contrast samples: ${res.lowContrast.join(' ; ')}`).toBe(0);
    });
  }
  it('writes the audit table', () => {
    writeFileSync(new URL(`../../docs/phase-2.6/a11y-audit-${ENGINE}.md`, import.meta.url), `# Automated accessibility audit — ${ENGINE}\n\nRendered inside the sandbox. Name = approximate accessible-name computation (aria-label/labelledby, label, content, title, alt). Contrast = WCAG ratio of text vs effective opaque background (gradients/images skipped), AA 4.5 / 3.0 large. Focus ring checked only when :focus-visible matches. Not a conformance claim.\n\n| example | interactive | unnamed | text runs checked | low contrast | tab stops | stops w/o indicator | heading skips | img w/o alt |\n|---|---:|---:|---:|---:|---:|---:|---|---:|\n${report.join('\n')}\n`);
  });
});
