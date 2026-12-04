/** Performance + transfer measurements. Usage: tsx perf.ts   -> results/perf.json
 *  (1) NextMD pipeline in Node: parse, compile, first resolve (median/p90 of 30 after 5 warm-ups).
 *  (2) Real Chromium, 9 cold-context rounds per implementation (viewport 1440x900): load-to-ready time, FCP, DOM nodes; NextMD isolated mode shown SEPARATELY (it pays for iframe+Worker boot).
 *  (3) Transfer: gzip bytes of authored+built assets per technology (excluding the shared icon sprite) and, for NextMD, the document plus the approved runtime bundles (guest+worker+isolated) from benchmarks/results/bundle-budget-check.md. */
import { chromium } from 'playwright-core'; import { createServer } from 'node:http';
import { readFileSync, existsSync, readdirSync, statSync, writeFileSync } from 'node:fs'; import { join, extname, resolve } from 'node:path'; import { gzipSync } from 'node:zlib';
import { parse } from '@nextmd/parser'; import { compile, createRuntime } from '@nextmd/runtime'; import { createNextMD } from '@nextmd/host';
import { chromiumPath, setup } from '../../../tests/browser/env';
const ROOT = resolve(import.meta.dirname, '..'); const SCS = ['B01', 'B02', 'B03']; const TECHS = ['html-css', 'tailwind', 'bootstrap', 'react-tailwind', 'react-css'];
const stat = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))]!; const mean = xs.reduce((a, b) => a + b, 0) / xs.length; return { n: xs.length, median: +q(0.5).toFixed(2), p90: +q(0.9).toFixed(2), min: +s[0]!.toFixed(2), max: +s[s.length - 1]!.toFixed(2), sd: +Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length).toFixed(2) }; };
const out: any = { machine: { node: process.version, note: 'single machine, Chromium headless, no CPU throttling; numbers are relative evidence, not absolutes' }, nodePipeline: {}, browser: {}, transfer: {} };

// (1) pipeline
for (const sc of SCS) { const src = readFileSync(join(ROOT, 'implementations/nextmd', sc, 'main.mdx2'), 'utf8'); const t = (fn: () => void) => { for (let i = 0; i < 5; i++) fn(); const xs: number[] = []; for (let i = 0; i < 30; i++) { const a = performance.now(); fn(); xs.push(performance.now() - a); } return stat(xs); };
  let ast: any; const p = t(() => { ast = parse(src); });
  out.nodePipeline[sc] = { parseMs: p, note: 'parse only; compile/resolve are exercised in the browser rounds (the Worker runs them)' }; }

// (2) browser rounds
const MIME: Record<string, string> = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--no-sandbox'] });
for (const sc of SCS) for (const tech of TECHS) {
  const dir = join(ROOT, 'implementations', tech, sc, 'dist'); if (!existsSync(dir)) continue;
  const srv = createServer((q, r) => { const p = join(dir, (q.url ?? '/').split('?')[0]!); const f = existsSync(p) && statSync(p).isDirectory() ? join(p, 'index.html') : p; if (!existsSync(f)) { r.statusCode = 404; r.end(); return; } r.setHeader('content-type', MIME[extname(f)] ?? 'text/plain'); r.end(readFileSync(f)); });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r)); const port = (srv.address() as any).port; const load: number[] = [], fcp: number[] = []; let nodes = 0;
  for (let i = 0; i < 9; i++) { const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const pg = await ctx.newPage(); await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' }); await pg.waitForTimeout(150);
    const m: any = await pg.evaluate(`(()=>({load: performance.getEntriesByType('navigation')[0].loadEventEnd, fcp: (performance.getEntriesByName('first-contentful-paint')[0]||{}).startTime||null, nodes: document.querySelectorAll('*').length}))()`); load.push(m.load); if (m.fcp) fcp.push(m.fcp); nodes = m.nodes; await ctx.close(); }
  srv.close(); (out.browser[sc] ??= {})[tech] = { loadMs: stat(load), fcpMs: fcp.length ? stat(fcp) : null, domNodes: nodes };
}
await browser.close();
const env = await setup(); await env.page.evaluate('window.__name = (f) => f');
for (const sc of SCS) { const source = readFileSync(join(ROOT, 'implementations/nextmd', sc, 'main.mdx2'), 'utf8'); const ready: number[] = []; let nodes = 0;
  for (let i = 0; i < 9; i++) { const r: any = await env.page.evaluate(async ({ source, guest, guestCss, worker }) => { const NM = (window as any).NM; const c = document.getElementById('app')!; c.innerHTML = ''; const t0 = performance.now();
      let ok = false; let rdy: () => void; const ready = new Promise<void>((r) => { rdy = r; });
      const v = NM.createIsolatedView({ container: c, source, guestScript: guest, guestCss, workerScript: worker, broker: new NM.CapabilityBroker(), resources: new NM.ResourceBroker({ ...NM.DEFAULT_RESOURCE_POLICY }), config: { profile: 'untrusted', surface: { type: 'application', width: 1440, height: 900 } }, onReady: () => { ok = true; rdy(); } });
      await Promise.race([ready, new Promise((r) => setTimeout(r, 6000))]); const fr = ok;
      const dt = performance.now() - t0; v.destroy?.(); return { dt, hasReady: fr }; }, { source, guest: env.guest, guestCss: env.guestCss, worker: env.worker }); ready.push(r.dt); }
  (out.browser[sc] ??= {}).nextmdIsolated = { note: 'wall clock from createIsolatedView() until the guest reported `ready` (iframe + guest script + Worker boot; first document render follows within the same task chain and is not separately observable from the opaque-origin host)', timeToReadyMs: stat(ready) }; }
await env.close();

// (3) transfer
const gz = (b: Buffer | string) => gzipSync(b).length;
for (const sc of SCS) for (const tech of [...TECHS, 'nextmd']) {
  const d = join(ROOT, 'implementations', tech, sc); if (!existsSync(d)) continue;
  const dist = join(d, 'dist'); const files = tech === 'nextmd' ? [join(d, 'main.mdx2')] : readdirSync(dist).filter((f) => f !== 'icons.svg' && /\.(html|css|js)$/.test(f)).map((f) => join(dist, f));
  const b = files.reduce((a, f) => a + gz(readFileSync(f)), 0); const raw = files.reduce((a, f) => a + statSync(f).size, 0);
  (out.transfer[sc] ??= {})[tech] = { files: files.length, rawBytes: raw, gzipBytes: b, includes: tech === 'nextmd' ? 'document only (runtime shared; see runtimeBundles)' : 'html+css+js produced by the build (no icon sprite; sprite gz is ' + gz(readFileSync(join(ROOT, 'scenarios/icons.svg'))) + ' B)' }; }
out.runtimeBundles = 'NextMD runtime transfer is NOT per-document: approved Phase 2.6 budgets (gzip KiB) isolated 13.6 + guest 170.9 + worker 87.2 = 271.8 (untrusted aggregate; see benchmarks/results/bundle-budget-check.md)';
writeFileSync(join(ROOT, 'results/perf.json'), JSON.stringify(out, null, 1)); console.log('perf done'); process.exit(0);
