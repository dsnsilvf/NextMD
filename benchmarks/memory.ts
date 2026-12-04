/**
 * Memory benchmarks without a per-iframe heap API. `NMD_BROWSER=chromium|firefox|webkit npx tsx benchmarks/memory.ts <label>`.
 * Measurement kinds (reported separately, never merged):
 *  DIRECT   : PSS (proportional set size, /proc/<pid>/smaps_rollup) summed over every process in this node process's descendant tree (all browser processes of the engine under test).
 *             Direct for the whole browser, INDIRECT for one document (a per-document figure is Δ total / N: includes shared costs, allocator slack, page-cache effects).
 *  DIRECT*  : Chromium only — CDP Runtime.getHeapUsage of every page/iframe/worker target (JS heap, true per-target value) and the number of worker targets.
 *  COUNT    : iframes in the host DOM (direct), processes in the tree (direct).
 * Each state is sampled after a 1.2 s settle (and a forced GC in Chromium). Noise floor = spread of 3 baseline samples; deltas below it are not interpreted.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { ENGINE, setup } from '../tests/browser/env';

const label = process.argv[2] ?? 'run';
const descendants = (root: number): number[] => {
  const kids = new Map<number, number[]>();
  for (const d of readdirSync('/proc')) { if (!/^\d+$/.test(d)) continue; try { const st = readFileSync(`/proc/${d}/stat`, 'utf8'); const pp = Number(st.slice(st.lastIndexOf(')') + 2).split(' ')[1]); (kids.get(pp) ?? kids.set(pp, []).get(pp)!).push(Number(d)); } catch { /* process gone */ } }
  const out: number[] = []; const walk = (p: number) => { for (const k of kids.get(p) ?? []) { out.push(k); walk(k); } }; walk(root); return out;
};
const pssKiB = (pids: number[]) => { let t = 0; for (const p of pids) { try { const m = readFileSync(`/proc/${p}/smaps_rollup`, 'utf8').match(/^Pss:\s+(\d+) kB/m); if (m) t += Number(m[1]); } catch { /* gone or unreadable */ } } return t; };
const env = await setup();
await env.page.evaluate('window.__name = (f) => f');
const cdp = ENGINE === 'chromium' ? await env.page.context().newCDPSession(env.page) : undefined;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const heapTargets = async () => {   // Chromium: JS heap of page + OOPIF/worker targets
  if (!env.browser) return undefined; const b = await (env.browser as any).newBrowserCDPSession(); const { targetInfos } = await b.send('Target.getTargets');
  let heap = 0, workers = 0, frames = 0;
  for (const t of targetInfos) { if (t.type === 'worker') workers++; if (t.type === 'iframe') frames++; if (!['page', 'iframe', 'worker'].includes(t.type)) continue;
    try { const { sessionId } = await b.send('Target.attachToTarget', { targetId: t.targetId, flatten: true }); const r = await b.send('Runtime.getHeapUsage', {}, sessionId).catch(() => undefined); if (r) heap += r.usedSize; await b.send('Target.detachFromTarget', { sessionId }).catch(() => {}); } catch { /* target gone */ } }
  await b.detach().catch(() => {}); return { heapKiB: heap / 1024, workers, frames };
};
const sample = async (name: string) => {
  if (cdp) await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
  await sleep(1200);
  const pids = descendants(process.pid); const iframes = await env.page.evaluate(() => document.querySelectorAll('iframe').length);
  const t = ENGINE === 'chromium' ? await heapTargets() : undefined;
  return { name, pssMiB: pssKiB(pids) / 1024, procs: pids.length, iframes, ...t };
};
const SRC = '@card {\n  # Doc\n  @button("Go")\n}\n' + Array.from({ length: 50 }, (_, i) => `  Linha ${i}`).join('\n');
const run = (fn: string, arg: any = {}) => env.page.evaluate(`(async (a) => { const NM = window.NM; ${fn} })(${JSON.stringify(arg)})`);
const A = { guest: env.guest, guestCss: env.guestCss, worker: env.worker, SRC };
const mk = `const app = document.getElementById('app'); const mk = () => NM.createIsolatedView({ container: app, source: a.SRC, guestScript: a.guest, guestCss: a.guestCss, workerScript: a.worker, broker: new NM.CapabilityBroker(), resources: new NM.ResourceBroker(), config: { profile: 'untrusted', surface: { type: 'inline', width: 200, height: 100 } } });`;
const rows: Awaited<ReturnType<typeof sample>>[] = [];
// noise floor
const base = [await sample('baseline #1'), await sample('baseline #2'), await sample('baseline #3')]; rows.push(...base);
const noise = Math.max(...base.map((b) => b.pssMiB)) - Math.min(...base.map((b) => b.pssMiB));
const mount = async (n: number) => { await run(`${mk} window.__views = window.__views || []; for (let i = 0; i < a.n; i++) window.__views.push(mk()); await new Promise((r) => setTimeout(r, 1500));`, { ...A, n }); };
await mount(1); rows.push(await sample('1 live document'));
await mount(9); rows.push(await sample('10 live documents'));
await mount(20); rows.push(await sample('30 live documents'));
await run(`window.__views.forEach((v) => v.suspend()); await new Promise((r) => setTimeout(r, 500));`); rows.push(await sample('30 suspended (iframes kept)'));
await run(`window.__views.forEach((v) => v.resume()); await new Promise((r) => setTimeout(r, 800));`); rows.push(await sample('30 resumed'));
await run(`window.__views.splice(0).forEach((v) => v.terminate('mem')); document.getElementById('app').innerHTML = '';`); rows.push(await sample('after destroying 30'));
// repeated create/destroy: residual growth
const growth: number[] = [];
for (let r = 0; r < 6; r++) { await run(`${mk} const vs = []; for (let i = 0; i < 20; i++) vs.push(mk()); await new Promise((r) => setTimeout(r, 900)); vs.forEach((v) => v.terminate('mem')); app.innerHTML = '';`, A); const s = await sample(`after cycle ${r + 1} (20 create+destroy)`); rows.push(s); growth.push(s.pssMiB); }
await sleep(25000); rows.push(await sample('25 s idle after all cycles (deferred reclamation?)'));
// least-squares slope over cycles 2..6 (cycle 1 absorbs allocator/JIT warm-up)
const ys = growth.slice(1), xs = ys.map((_, i) => i), mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i]! - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);

// CONTROLS (same cycle shape, no NextMD logic): is residual growth ours or the engine's?
const ctlRows: { name: string; slope: number; first: number; last: number }[] = [];
const control = async (name: string, body: string) => {
  const g: number[] = [];
  for (let r = 0; r < 6; r++) { await run(`const app = document.getElementById('app'); ${body} await new Promise((r) => setTimeout(r, 900)); app.innerHTML = '';`, { ...A, pad: 'x'.repeat(700_000) }); g.push((await sample(`${name} ${r + 1}`)).pssMiB); }
  const y = g.slice(1), x = y.map((_, i) => i), ax = x.reduce((a, b) => a + b, 0) / x.length, ay = y.reduce((a, b) => a + b, 0) / y.length;
  ctlRows.push({ name, slope: x.reduce((a, v, i) => a + (v - ax) * (y[i]! - ay), 0) / x.reduce((a, v) => a + (v - ax) ** 2, 0), first: g[0]!, last: g.at(-1)! });
};
await control('control A: 20 sandboxed iframes with a 700 KB inert srcdoc', `for (let i = 0; i < 20; i++) { const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.srcdoc = '<!doctype html><body><!--' + a.pad + '-->'; app.appendChild(f); }`);
await control('control B: 20 sandboxed iframes each running an idle blob Worker (our worker bundle, never initialised)', `for (let i = 0; i < 20; i++) { const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); const code = 'const u = URL.createObjectURL(new Blob([' + JSON.stringify(a.worker) + '], { type: "text/javascript" })); new Worker(u);'; f.srcdoc = '<!doctype html><body><scr' + 'ipt>' + code.replace(/<\\//g, '<\\\\/') + '</scr' + 'ipt>'; app.appendChild(f); }`);
await env.close();
const b0 = base[0]!.pssMiB, f = (n: number) => n.toFixed(1);
const md = `# Memory — ${ENGINE} — ${label}

${cpus()[0]!.model} ×${cpus().length}; ${new Date().toISOString()}. Method and measurement kinds: header of \`benchmarks/memory.ts\`. **PSS = DIRECT for the whole browser, INDIRECT per document.** Noise floor (3 baseline samples): ±${f(noise)} MiB.

| state | total PSS MiB (all browser processes) | Δ vs baseline | processes | iframes (DOM) | ${ENGINE === 'chromium' ? 'JS heap MiB (CDP, direct) | worker targets' : 'JS heap / workers'} |
|---|---:|---:|---:|---:|---|
${rows.map((r) => `| ${r.name} | ${f(r.pssMiB)} | ${r.pssMiB - b0 >= 0 ? '+' : ''}${f(r.pssMiB - b0)} | ${r.procs} | ${r.iframes} | ${r.heapKiB !== undefined ? `${f(r.heapKiB / 1024)} | ${r.workers}` : 'n/a (no API in this engine)'} |`).join('\n')}

* Per-document estimate (INDIRECT, Δ/N): ${f((rows.find((r) => r.name === '30 live documents')!.pssMiB - rows.find((r) => r.name === '1 live document')!.pssMiB) / 29)} MiB per additional live document (between 1 and 30 live). Includes shared effects; valid only if ≫ noise floor.
* Residual after destroying 30: ${f(rows.find((r) => r.name === 'after destroying 30')!.pssMiB - b0)} MiB vs baseline.
* Growth across repeated create/destroy cycles 2–6 (20 documents each): slope ${slope >= 0 ? '+' : ''}${f(slope)} MiB per cycle ${Math.abs(slope) <= noise ? '(within noise floor: no demonstrable leak)' : '(ABOVE noise floor: investigate)'}.

## Controls (is the residual growth ours or the engine's?)
${ctlRows.map((c) => `* ${c.name}: ${f(c.first)} → ${f(c.last)} MiB, slope ${c.slope >= 0 ? '+' : ''}${f(c.slope)} MiB/cycle`).join('\n')}
`;
writeFileSync(`benchmarks/results/memory-${ENGINE}-${label}.md`, md); console.log(md);
