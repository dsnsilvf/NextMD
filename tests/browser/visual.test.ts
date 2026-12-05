// Phase 2.7.2 visual regression: real runtime, real engine, light + dark, desktop + mobile. Baselines per engine in tests/browser/__visual__/<engine>/.
// Update with NMD_UPDATE_VISUAL=1. Needs pngjs + pixelmatch (installed under benchmarks/expressiveness); skipped with a notice when they are absent.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ENGINE, hasBrowser, setup, type Env } from './env';

let tools: { PNG: any; pixelmatch: any } | undefined;
try { const req = createRequire(join(import.meta.dirname, '../../benchmarks/expressiveness/scripts/fidelity.mjs')); const pm = req('pixelmatch'); tools = { PNG: req('pngjs').PNG, pixelmatch: pm.default ?? pm }; } catch { /* optional */ }
let env: Env;
beforeAll(async () => { if (hasBrowser && tools) env = await setup(); }, 60000);
afterAll(async () => { await env?.close(); });
type Size = 'desktop' | 'mobile' | 'tablet' | 'embedded';
const SIZES: Record<Size, readonly [number, number]> = { desktop: [900, 600], mobile: [390, 640], tablet: [768, 700], embedded: [320, 260] };
// [directory, document, sizes]. 2.7.2 set first (unchanged), then the 2.7.3 additions: Custom interfaces in three directions, the custom-components demo,
// a control probe (slider, range, select, multiselect, switch, rich list, chart with axis titles) and tablet / small embedded surfaces.
const CASES: [string, string, Size[]][] = [
  ...['01-auth', '02-dashboard', '05-settings', '10-complex-form'].map((n): [string, string, Size[]] => ['default', n, ['desktop', 'mobile']]),
  ['default', '02-dashboard', ['tablet']], ['default', '05-settings', ['tablet']],
  ...['editorial', 'terminal', 'saas'].flatMap((dir) => ['auth', 'dashboard', 'settings'].map((n): [string, string, Size[]] => ['custom', `${dir}-${n}`, ['desktop']])),
  ['components', 'custom-components', ['desktop']], ['components', 'controls-probe', ['desktop', 'tablet', 'embedded']],
];
const DIR = join(import.meta.dirname, '__visual__', ENGINE);
const d = hasBrowser && tools ? describe : describe.skip;
d(`visual regression (real ${ENGINE})`, { timeout: 60000 }, () => {
  for (const [dir, doc, sizes] of CASES) for (const scheme of ['light', 'dark'] as const) for (const size of sizes) {
    const [w, h] = SIZES[size];
    it(`${doc} ${scheme} ${size}`, async () => {
      const source = readFileSync(join(import.meta.dirname, '../../benchmarks/visual/interfaces', dir, `${doc}.mdx2`), 'utf8');
      await env.page.setViewportSize({ width: w + 20, height: h + 20 });
      await env.page.evaluate(({ bg }) => { document.body.style.margin = '0'; document.body.style.background = bg; }, { bg: scheme === 'dark' ? '#09090b' : '#ffffff' });
      await env.page.evaluate(async ({ source, guest, guestCss, worker, scheme, w, h }) => {
        const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
        const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker(); NM.registerDefaultCapabilities(broker, resources, () => ({ ok: true }));
        (window as any).__view = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', colorScheme: scheme, lockTheme: true, surface: { type: 'application', width: w, height: h } } });
        await new Promise((r) => setTimeout(r, 1000)); (window as any).__view.unlock(); await new Promise((r) => setTimeout(r, 600));
      }, { source, guest: env.guest, guestCss: env.guestCss, worker: env.worker, scheme, w, h });
      const png = await env.page.screenshot({ clip: { x: 0, y: 0, width: w, height: h } });
      const file = join(DIR, `${doc}-${scheme}-${size}.png`);
      if (process.env.NMD_UPDATE_VISUAL === '1' || !existsSync(file)) { if (process.env.NMD_UPDATE_VISUAL !== '1') throw new Error(`missing baseline ${file}; run with NMD_UPDATE_VISUAL=1 to create it`); mkdirSync(DIR, { recursive: true }); writeFileSync(file, png); return; }
      const a = tools!.PNG.sync.read(readFileSync(file)), b = tools!.PNG.sync.read(png);
      expect([b.width, b.height]).toEqual([a.width, a.height]);
      const diff = tools!.pixelmatch(a.data, b.data, undefined, a.width, a.height, { threshold: 0.12 });
      expect(diff / (a.width * a.height), `${diff} differing pixels`).toBeLessThan(0.004);
    });
  }
});
