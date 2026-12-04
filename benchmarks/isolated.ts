/** Real-Chromium cost of isolated rendering. Run: `npx tsx benchmarks/isolated.ts <label> [runs]`. Needs a cached Chromium (see tests/browser/env.ts). */
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { chromium } from 'playwright-core';
import { setup, chromiumPath } from '../tests/browser/env';

const label = process.argv[2] ?? 'run', RUNS = Number(process.argv[3] ?? 7);
const env = await setup(); void chromium; void chromiumPath;
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]!; };
const stats = (a: number[]) => `${pct(a, 0.5).toFixed(1)} / ${pct(a, 0.95).toFixed(1)} / ${Math.min(...a).toFixed(1)}–${Math.max(...a).toFixed(1)}`;
const SRC = '@card {\n  # Doc\n  @button("Go")\n}\n' + Array.from({ length: 50 }, (_, i) => `  Linha ${i}`).join('\n');
await env.page.evaluate('window.__name = (f) => f');
const res = await env.page.evaluate(async ({ guest, guestCss, worker, SRC, RUNS }) => {
  const NM = (window as any).NM; const app = document.getElementById('app')!;
  const longTasks: number[] = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => longTasks.push(e.duration))).observe({ entryTypes: ['longtask'] });
  const mk = () => new Promise<number>((resolve) => { const t = performance.now(); NM.createIsolatedView({ container: app, source: SRC, guestScript: guest, guestCss, workerScript: worker, broker: new NM.CapabilityBroker(), resources: new NM.ResourceBroker(), config: { profile: 'untrusted', surface: { type: 'panel', width: 400, height: 300 } }, onReady: () => resolve(performance.now() - t) }); });
  const seq: number[] = [];
  for (let i = 0; i < RUNS + 2; i++) { app.innerHTML = ''; const d = await mk(); if (i >= 2) seq.push(d); }   // 2 warm-ups
  const conc: number[] = [];
  for (let r = 0; r < Math.max(3, RUNS / 2); r++) { app.innerHTML = ''; const t = performance.now(); await Promise.all(Array.from({ length: 20 }, mk)); conc.push(performance.now() - t); }
  const mem = (performance as any).memory?.usedJSHeapSize as number | undefined;
  app.innerHTML = '';
  return { seq, conc, longTasks, mem };
}, { guest: env.guest, guestCss: env.guestCss, worker: env.worker, SRC, RUNS });
await env.close();
const md = `# Isolated rendering cost — ${label}\n\n- Chromium (Playwright cache), ${cpus()[0]!.model} ×${cpus().length}; ${new Date().toISOString()}; guest bundle ${(env.guest.length / 1024).toFixed(0)} KiB js + ${(env.guestCss.length / 1024).toFixed(0)} KiB css (uncompressed, injected per iframe).\n- Cells: median / p95 / min–max over ${RUNS} sequential runs (2 warm-ups discarded).\n\n| metric | ms |\n|---|---|\n| create → ready (1 document, sequential) | ${stats(res.seq)} |\n| 20 documents created concurrently, all ready | ${stats(res.conc)} |\n| host long tasks (>50 ms) observed during the whole run | ${res.longTasks.length} (max ${res.longTasks.length ? Math.max(...res.longTasks).toFixed(0) : 0} ms) |\n| host JS heap after run | ${res.mem ? (res.mem / 2 ** 20).toFixed(1) + ' MiB' : 'n/a'} |\n`;
writeFileSync(`benchmarks/results/isolated-${label}.md`, md); console.log(md);
