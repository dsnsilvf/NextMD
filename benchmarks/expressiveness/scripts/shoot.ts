/** Renders one scenario of one technology in real Chromium at the 3 reference viewports; writes screenshots + a structural probe.
 *  Usage: tsx benchmarks/expressiveness/scripts/shoot.ts <tech|all> <scenario|all> [isolated|static]   (NextMD mode defaults to isolated) */
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { chromiumPath, setup } from '../../../tests/browser/env';
const ROOT = resolve(import.meta.dirname, '..');
export const VPS = { desktop: { width: 1440, height: 900 }, tablet: { width: 768, height: 1024 }, mobile: { width: 390, height: 844 } } as const;
export const TECHS = ['html-css', 'tailwind', 'bootstrap', 'react-tailwind', 'react-css', 'nextmd'] as const;
const MIME: Record<string, string> = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };

/** In-page structural probe (plain JS file so the bundler cannot inject helpers into it). */
const PROBE = readFileSync(join(ROOT, 'scripts/probe.js'), 'utf8');

function staticServer(dir: string) {
  return createServer((req, res) => {
    const p = join(dir, decodeURIComponent((req.url ?? '/').split('?')[0]!)); const f = existsSync(p) && statSync(p).isDirectory() ? join(p, 'index.html') : p;
    if (!existsSync(f)) { res.statusCode = 404; res.end('nf'); return; }
    res.setHeader('content-type', MIME[extname(f)] ?? 'application/octet-stream'); res.end(readFileSync(f));
  });
}
export const implDir = (tech: string, sc: string) => join(ROOT, 'implementations', tech, sc);
export const nextmdSource = (sc: string) => readFileSync(join(implDir('nextmd', sc), 'main.mdx2'), 'utf8');

async function shootStatic(tech: string, sc: string, out: string) {
  const dir = existsSync(join(implDir(tech, sc), 'dist')) ? join(implDir(tech, sc), 'dist') : implDir(tech, sc);
  const srv = staticServer(dir); await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r)); const port = (srv.address() as { port: number }).port;
  const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--no-sandbox'] }); const probes: Record<string, unknown> = {};
  try { for (const [vp, size] of Object.entries(VPS)) {
    const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1 }); const page = await ctx.newPage();
    const t0 = Date.now(); await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250);
    probes[vp] = { ...(await page.evaluate(PROBE)), loadMs: Date.now() - t0 };
    await page.screenshot({ path: join(out, `${tech}-${vp}.png`), fullPage: true }); await ctx.close();
  } } finally { await browser.close(); srv.close(); } return probes;
}

async function shootNextMD(sc: string, out: string, source = nextmdSource(sc), tag = 'nextmd') {
  const env = await setup(); const probes: Record<string, unknown> = {};
  try { await env.page.evaluate('window.__name = (f) => f');   // tsx keepNames helper used inside page functions
  for (const [vp, size] of Object.entries(VPS)) {
    await env.page.setViewportSize(size);
    const t0 = Date.now();
    const diag = await env.page.evaluate(async ({ source, guest, guestCss, worker, size }) => {
      const NM = (window as any).NM; const diags: any[] = [];
      const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker({ ...NM.DEFAULT_RESOURCE_POLICY });
      const container = document.getElementById('app')!; container.innerHTML = ''; document.body.style.margin = '0';
      (window as any).__view = NM.createIsolatedView({ container, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'application', width: size.width, height: size.height } }, onDiagnostics: (i: any) => diags.push(i) });
      await new Promise((r) => setTimeout(r, 1500)); (window as any).__view.unlock?.(); await new Promise((r) => setTimeout(r, 500)); return diags;   // 2.7 round: capture the UNLOCKED state (the locked preview dims every control to .75 — that was the cause of L7/L12 in round 1)
    }, { source, guest: env.guest, guestCss: env.guestCss, worker: env.worker, size });
    const f = env.page.frames().filter((x) => x !== env.page.mainFrame() && !x.isDetached()).slice(-1)[0]!;
    const p = { ...(await f.evaluate(PROBE)), loadMs: Date.now() - t0, diagnostics: JSON.stringify(diag).slice(0, 2000) };
    // the iframe is auto-sized by the host; screenshot the full host page
    await env.page.screenshot({ path: join(out, `${tag}-${vp}.png`), fullPage: true }); probes[vp] = p;
  } } finally { await env.close(); } return probes;
}
export { shootNextMD };

if (process.argv[1]?.endsWith('shoot.ts')) {
  const [techArg = 'all', scArg = 'all'] = process.argv.slice(2);
  const scs = scArg === 'all' ? readdirSync(join(ROOT, 'scenarios')).filter((d) => /^B\d\d/.test(d)) : [scArg];
  for (const sc of scs) {
    const out = join(ROOT, 'screenshots', sc); mkdirSync(out, { recursive: true }); mkdirSync(join(ROOT, 'results/probes'), { recursive: true });
    for (const tech of techArg === 'all' ? TECHS : [techArg]) {
      if (!existsSync(implDir(tech, sc))) { console.log(`${sc} ${tech}: not implemented`); continue; }
      try { const pr = tech === 'nextmd' ? await shootNextMD(sc, out) : await shootStatic(tech, sc, out); writeFileSync(join(ROOT, 'results/probes', `${sc}-${tech}.json`), JSON.stringify(pr, null, 1)); console.log(`${sc} ${tech}: ok`); }
      catch (e) { console.log(`${sc} ${tech}: FAILED ${(e as Error).message.slice(0, 200)}`); }
    }
  }
  process.exit(0);
}
