/** Renders tailwind.html, shadcn.html (real Tailwind v4 browser build) and sheet.mdx2 (real NextMD isolated runtime) at the same width, light + dark, then writes side-by-side sheets. */
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { setup, chromiumPath } from '../../tests/browser/env';
const DIR = import.meta.dirname, OUT = join(DIR, 'out'); mkdirSync(OUT, { recursive: true });
const W = 900, H = 1700; const bgs = { light: '#ffffff', dark: '#09090b' };
// Tailwind / shadcn
const br = await chromium.launch({ executablePath: chromiumPath() }); 
for (const tech of ['tailwind', 'shadcn']) for (const scheme of ['light', 'dark'] as const) {
  const page = await br.newPage({ viewport: { width: W, height: H }, colorScheme: scheme });
  await page.goto('file://' + join(OUT, `${tech}.html`)); await page.evaluate((s) => document.documentElement.classList.toggle('dark', s === 'dark'), scheme);
  await page.waitForTimeout(1500); await page.screenshot({ path: join(OUT, `${tech}-${scheme}.png`), clip: { x: 0, y: 0, width: W, height: H } }); await page.close();
}
await br.close();
// NextMD (isolated runtime)
const env = await setup(); await env.page.evaluate('window.__name = (f) => f');
const source = readFileSync(join(DIR, 'sheet.mdx2'), 'utf8');
for (const scheme of ['light', 'dark'] as const) {
  await env.page.setViewportSize({ width: W + 20, height: H + 20 });
  await env.page.evaluate(({ bg }) => { document.body.style.margin = '0'; document.body.style.background = bg; }, { bg: bgs[scheme] });
  await env.page.evaluate(async ({ source, guest, guestCss, worker, scheme, W, H }) => {
    const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
    const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker(); NM.registerDefaultCapabilities(broker, resources, () => ({ ok: true }));
    (window as any).__view = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', colorScheme: scheme, lockTheme: true, surface: { type: 'application', width: W, height: H } } });
    await new Promise((r) => setTimeout(r, 1200)); (window as any).__view.unlock(); await new Promise((r) => setTimeout(r, 600));
  }, { source, guest: env.guest, guestCss: env.guestCss, worker: env.worker, scheme, W, H });
  const fr = env.page.frames().filter((x) => x !== env.page.mainFrame() && !x.isDetached()).slice(-1)[0]!;
  await fr.locator('button[aria-haspopup=menu]').click().catch(() => {}); await env.page.waitForTimeout(400);
  await env.page.screenshot({ path: join(OUT, `nextmd-${scheme}.png`), clip: { x: 0, y: 0, width: W, height: H } });
}
await env.close(); console.log('captured');
