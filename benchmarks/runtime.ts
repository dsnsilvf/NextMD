/**
 * Runtime stage benchmark (no React, no DOM). Run: `node --expose-gc --import tsx benchmarks/runtime.ts <label>`
 *
 * Stages are measured separately: lex+parse | link+validate (compile − parse) | first resolve | update (state change → render) | patch
 * apply | interaction cost on the service-orders prototype | memory. Workloads are the SAME generators as benchmarks/run.ts sections
 * 3/3b/6 (so numbers compare with benchmarks/results/baseline-phase-2.2.md), and the script can be pointed at an older checkout to compare
 * both on the same machine in the same session (see docs/performance.md).
 * Method: 5 warm-up calls, then N timed calls (40 / 15 for the 500-item cases); median, p95 and p99 (= max when N < 100).
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { join } from 'node:path';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';
import { parse } from '@nextmd/parser';
import { createNextMD } from '@nextmd/host';

const label = process.argv[2] ?? 'run';
const root = new URL('..', import.meta.url).pathname;
const registry = createDefaultRegistry();
const out: string[] = [];
const log = (s = '') => { out.push(s); console.log(s); };

interface Stat { median: number; p95: number; p99: number; n: number }
function bench(n: number, fn: () => void, setup?: () => void): Stat {
  for (let i = 0; i < 5; i++) { setup?.(); fn(); }
  const xs: number[] = [];
  for (let i = 0; i < n; i++) { setup?.(); const t = performance.now(); fn(); xs.push(performance.now() - t); }
  xs.sort((a, b) => a - b);
  const q = (p: number) => xs[Math.min(xs.length - 1, Math.floor(xs.length * p))]!;
  return { median: q(0.5), p95: q(0.95), p99: q(0.99), n };
}
const f = (x: number) => (x < 1 ? x.toFixed(3) : x.toFixed(2));
const cell = (s: Stat) => `${f(s.median)} / ${f(s.p95)} / ${f(s.p99)}`;
const table = (head: string[], rows: string[][]) => { log(`| ${head.join(' | ')} |`); log(`|${head.map(() => '---').join('|')}|`); for (const r of rows) log(`| ${r.join(' | ')} |`); log(); };

log(`# NextMD runtime stage benchmark — ${label}`);
log();
log(`- Node ${process.version}, ${cpus()[0]?.model ?? 'cpu'} ×${cpus().length}, ${(totalmem() / 2 ** 30).toFixed(1)} GiB RAM, ${process.platform}`);
log(`- ${new Date().toISOString()}; 5 warm-up calls, then N timed calls (N = 40, or 15 for the 500-item cases). Cells are **median / p95 / p99 in ms** (p99 = max when N < 100).`);
log(`- Runtime only: no React, no DOM, no network. Single process; other load on the machine is not controlled.`);
log();

// ---------------------------------------------------------------- scaling (same generators as benchmarks/run.ts §3)
const card = `@card("Bloco") {
  @metric("Receita", format.currency(price * qty, "BRL"), trend="+12%")
  @chart.bar {
    Jan: 12
    Fev: 18
  }
  Texto **markdown** com {{ qty }}.
  @if qty > 3 {
    @badge("ok", color=green)
  }
}
`;
const make = (n: number) => `@state qty = 5\n@state price = 9.9\n@grid(3)\n${card.split('\n').map((l) => '  ' + l).join('\n').repeat(n)}`;
log(`## 1. Stages vs document size (cards)`);
log();
const rows: string[][] = [];
for (const n of [10, 100, 500]) {
  const src = make(n), it = n > 100 ? 15 : 40;
  const parseS = bench(it, () => { parse(src); });
  const compileS = bench(it, () => { compile(src, registry); });
  const c = compile(src, registry);
  const firstS = bench(it, () => { createRuntime(c.document, registry).render(); });
  const rt = createRuntime(c.document, registry); rt.render();
  const allS = bench(it, () => { rt.store.set('qty', Math.random()); rt.render(); });
  const rt2 = createRuntime(compile(src + '\n@state unused = 0\n', registry).document, registry); rt2.render();
  const noneS = bench(it, () => { rt2.store.set('unused', Math.random()); rt2.render(); });
  rows.push([String(n), `${(src.length / 1024).toFixed(0)} KiB`, cell(parseS), cell(compileS), `${f(Math.max(0, compileS.median - parseS.median))}`, cell(firstS), cell(allS), cell(noneS)]);
}
table(['cards', 'size', 'parse', 'compile (parse+link+validate)', 'link+validate (median diff)', 'first resolve', 'update, all nodes depend', 'update, nothing depends'], rows);

// ---------------------------------------------------------------- patch apply
log(`## 2. Patch by id on a 500-card document`);
log();
{
  const src = make(500).replace('@grid(3)', '@badge("status", id="b0")\n@grid(3)');
  // the benchmark applies patches back to back: lift the per-second patch limit (2.3 option; 2.2 ignores it)
  const inst = createNextMD().create({ source: src, limits: { maxPatchesPerSecond: 1e9 } } as never);
  inst.runtime.render();
  let k = 0;
  const s = bench(40, () => { const r = inst.applyPatch(`@patch(b0, text="v${k++}")`); if (!r.ok) throw new Error('patch rejected: ' + JSON.stringify(r.diagnostics[0])); inst.runtime.render(); });
  inst.destroy();
  table(['operation', 'apply + re-render (median / p95 / p99 ms)'], [['@patch(b0, text=…) on 500 cards', cell(s)]]);
}

// ---------------------------------------------------------------- service orders (§3b)
log(`## 3. Interactive prototype (examples/service-orders.mdx2)`);
log();
{
  const src = readFileSync(join(root, 'examples/service-orders.mdx2'), 'utf8');
  const data = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, title: `OS ${i}`, customer: `Cliente ${i % 17}`, status: ['aberta', 'andamento', 'concluída'][i % 3], priority: ['alta', 'média', 'baixa'][i % 3], price: 50 + (i % 40) * 10 }));
  const r: string[][] = [];
  for (const n of [5, 100, 500]) {
    const rowsData = data(n), it = n > 100 ? 15 : 40;
    const comp = bench(it, () => { compile(src, registry); });
    const c = compile(src, registry);
    const mk = () => { const x = createRuntime(c.document, registry); x.store.set('orders', rowsData); return x; };
    const first = bench(it, () => { mk().render(); });
    const rt = mk(); rt.render();
    const typing = bench(it, () => { rt.store.set('q', Math.random().toString(36).slice(2, 4)); rt.render(); });
    rt.store.set('q', '');
    const status = bench(it, () => { rt.store.set('orders', (rt.snapshot().state.orders as { id: number; status: string }[]).map((o, i) => (i === 0 ? { ...o, status: o.status === 'aberta' ? 'andamento' : 'aberta' } : o))); rt.render(); });
    const unrelated = bench(it, () => { rt.store.set('showConfirm', !rt.snapshot().state.showConfirm); rt.render(); });
    r.push([String(n), cell(comp), cell(first), cell(typing), cell(status), cell(unrelated)]);
  }
  table(['orders', 'compile', 'first render', 'search keystroke', 'change one order', 'toggle a modal flag'], r);
}

// ---------------------------------------------------------------- memory
log(`## 4. Memory`);
log();
{
  const gc = (globalThis as { gc?: () => void }).gc;
  if (!gc) log('Run with `node --expose-gc --import tsx benchmarks/runtime.ts` to measure memory.');
  else {
    const calc = readFileSync(join(root, 'examples/calculator.mdx2'), 'utf8');
    const heap = () => { gc(); gc(); return process.memoryUsage().heapUsed; };
    const nm = createNextMD();
    const base = heap();
    const N = 200;
    const insts = Array.from({ length: N }, () => { const i = nm.create({ source: calc }); i.runtime.render(); return i; });
    const live = heap();
    insts.forEach((i) => i.destroy()); nm.destroyAll(); insts.length = 0;
    const after = heap();
    // heap kinds: JS heap only (V8 heapUsed after two forced GCs). DOM nodes / external buffers are not in this number.
    log(`- ${N} live calculator instances (compiled + rendered once): **${((live - base) / N / 1024).toFixed(1)} KiB each** (V8 heapUsed after forced GC; no DOM)`);
    log(`- after destroying all: heap ${((after - base) / 1024).toFixed(0)} KiB above the baseline (${(((after - base) / (live - base)) * 100).toFixed(1)} % of what they held)`);
    // repeated create/destroy: leak check
    const cyc = () => { const i = nm.create({ source: calc }); i.runtime.render(); i.destroy(); };
    for (let k = 0; k < 200; k++) cyc();
    const h0 = heap();
    for (let k = 0; k < 2000; k++) cyc();
    const h1 = heap();
    log(`- 2000 further create/render/destroy cycles: heap grew ${((h1 - h0) / 1024).toFixed(0)} KiB (${((h1 - h0) / 2000).toFixed(1)} B per cycle)`);
  }
  log();
}
mkdirSync(join(root, 'benchmarks/results'), { recursive: true });
writeFileSync(join(root, `benchmarks/results/runtime-${label}.md`), out.join('\n') + '\n');
