/** Isolated-mode costs per engine (Worker architecture). `NMD_BROWSER=chromium|firefox|webkit npx tsx benchmarks/isolated-modes.ts <label> [rounds]`.
 *  Metrics: init (ready), 20 concurrent inits, suspend/resume/destroy call cost, host frame gap with N live instances, heap (Chromium only), messaging scenario. Medians over rounds. */
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { ENGINE, setup } from '../tests/browser/env';

const label = process.argv[2] ?? 'run', ROUNDS = Number(process.argv[3] ?? 5);
const env = await setup();
await env.page.evaluate('window.__name = (f) => f');
const SRC = '@card {\n  # Doc\n  @button("Go")\n}\n' + Array.from({ length: 50 }, (_, i) => `  Linha ${i}`).join('\n');
const res = await env.page.evaluate(async ({ guest, guestCss, worker, SRC, ROUNDS }) => {
  const NM = (window as any).NM; const app = document.getElementById('app')!;
  const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] ?? 0; };
  const p95 = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(0.95 * s.length))] ?? 0; };
  const opts = (extra: any = {}) => ({ container: app, source: SRC, guestScript: guest, guestCss, workerScript: worker, broker: new NM.CapabilityBroker(), resources: new NM.ResourceBroker(), config: { profile: 'untrusted', surface: { type: 'panel', width: 300, height: 200 } }, ...extra });
  const mk = () => new Promise<{ ms: number; v: any }>((resolve) => { const t = performance.now(); const v = NM.createIsolatedView(opts({ onReady: () => resolve({ ms: performance.now() - t, v }) })); });
  const gaps = async (ms: number) => { const g: number[] = []; let last = performance.now(); const t0 = last; await new Promise<void>((res) => { const loop = () => { const n = performance.now(); g.push(n - last); last = n; if (n - t0 < ms) requestAnimationFrame(loop); else res(); }; requestAnimationFrame(loop); }); return { mean: g.reduce((a, b) => a + b, 0) / g.length, max: Math.max(...g) }; };
  const heap = () => (performance as any).memory?.usedJSHeapSize as number | undefined;
  const out: Record<string, number[]> = { init: [], conc20: [], suspend: [], resume: [], destroy: [], gap0: [], gap1: [], gap10: [], gap30: [], max0: [], max1: [], max10: [], max30: [] };
  let heapPer: number | undefined;
  for (let r = 0; r < ROUNDS + 1; r++) {
    app.innerHTML = '';
    const a = await mk(); if (r) out.init!.push(a.ms);
    let t = performance.now(); a.v.suspend(); if (r) out.suspend!.push(performance.now() - t);
    t = performance.now(); a.v.resume(); if (r) out.resume!.push(performance.now() - t);
    t = performance.now(); a.v.terminate('bench'); if (r) out.destroy!.push(performance.now() - t);
    app.innerHTML = ''; const g0 = await gaps(1000); if (r) { out.gap0!.push(g0.mean); out.max0!.push(g0.max); }
    const h0 = heap(); const one = await mk(); const g1 = await gaps(1000); if (r) { out.gap1!.push(g1.mean); out.max1!.push(g1.max); }
    const views = [one.v]; for (let i = 0; i < 9; i++) views.push((await mk()).v);
    const g10 = await gaps(1500); if (r) { out.gap10!.push(g10.mean); out.max10!.push(g10.max); }
    if (r === ROUNDS && h0 !== undefined) heapPer = ((heap() ?? 0) - h0) / 10;
    for (let i = 0; i < 20; i++) views.push((await mk()).v);
    const g30 = await gaps(1500); if (r) { out.gap30!.push(g30.mean); out.max30!.push(g30.max); }
    views.forEach((v: any) => v.terminate('bench')); app.innerHTML = '';
    const t2 = performance.now(); await Promise.all(Array.from({ length: 20 }, mk)); if (r) out.conc20!.push(performance.now() - t2); app.innerHTML = '';
  }
  // multi-document messaging scenario: 60 messages, live budget 6
  const surf = NM.createMessagingSurface({ container: app, assets: { guestScript: guest, guestCss, workerScript: worker }, allowedEvents: ['x.y'], onAction: () => {}, maxLive: 6 });
  const tm = performance.now(); for (let i = 0; i < 60; i++) surf.add({ id: 'm' + i, author: 'u' + i, time: '12:00', source: SRC, width: 300, height: 120 });
  const addMs = performance.now() - tm; await new Promise((r) => setTimeout(r, 1500));
  const mg = await gaps(2000); const live = surf.liveCount(); const iframes = document.querySelectorAll('iframe').length;
  const td = performance.now(); surf.destroy(); const destroyMs = performance.now() - td;
  return { out: Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { med: med(v), p95: p95(v) }])), heapPer, msg: { addMs, live, iframes, gapMean: mg.mean, gapMax: mg.max, destroyMs, left: document.querySelectorAll('iframe').length } };
}, { guest: env.guest, guestCss: env.guestCss, worker: env.worker, SRC, ROUNDS });
await env.close();
const f = (x: { med: number; p95: number }, d = 1) => `${x.med.toFixed(d)} / ${x.p95.toFixed(d)}`;
const o = res.out as Record<string, { med: number; p95: number }>;
const md = `# Isolated mode (Worker architecture) — ${ENGINE} — ${label}

${cpus()[0]!.model} ×${cpus().length}; ${new Date().toISOString()}; ${ROUNDS} rounds (1 warm-up discarded); cells = median / p95.

| metric | value |
|---|---|
| init → ready, 1 doc (ms) | ${f(o.init!)} |
| 20 concurrent inits, total (ms) | ${f(o.conc20!)} |
| suspend call (ms, host side) | ${f(o.suspend!, 2)} |
| resume call (ms, host side) | ${f(o.resume!, 2)} |
| destroy call (ms, host side) | ${f(o.destroy!, 2)} |
| host frame gap, 0 live docs: mean / max (ms) | ${f(o.gap0!)} / ${f(o.max0!)} |
| host frame gap, 1 live doc | ${f(o.gap1!)} / ${f(o.max1!)} |
| host frame gap, 10 live docs | ${f(o.gap10!)} / ${f(o.max10!)} |
| host frame gap, 30 live docs | ${f(o.gap30!)} / ${f(o.max30!)} |
| host JS heap per live doc (Chromium only; iframe heaps are NOT included) | ${res.heapPer === undefined ? 'n/a in this engine' : (res.heapPer / 1024).toFixed(1) + ' KiB'} |
| messaging scenario (60 messages, live budget 6): add ${res.msg.addMs.toFixed(0)} ms; live ${res.msg.live}; iframes ${res.msg.iframes}; frame gap mean ${res.msg.gapMean.toFixed(1)} / max ${res.msg.gapMax.toFixed(0)} ms; destroy ${res.msg.destroyMs.toFixed(0)} ms; iframes left ${res.msg.left} | |

Not measured: memory of the sandbox processes (no cross-engine API; Chromium \`measureUserAgentSpecificMemory\` needs cross-origin isolation). Frame gaps are rAF intervals on a headless, possibly throttled page: relative comparisons across rows only.
`;
writeFileSync(`benchmarks/results/isolated-modes-${ENGINE}-${label}.md`, md); console.log(md);
