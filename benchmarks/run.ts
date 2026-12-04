/**
 * Reproducible NextMD benchmarks.  Run: `npm run bench`
 *
 * Everything printed here is MEASURED on this machine at run time — nothing is hard-coded.
 * Comparisons with other languages only happen for sample files you drop into benchmarks/samples/<language>/
 * (see benchmarks/samples/README.md). Token counts are an estimate (chars / 4).
 */
import { readdirSync, readFileSync, writeFileSync, statSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { cpus } from 'node:os';
import { join, parse as parsePath } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { NextMDView } from '@nextmd/renderer-react';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';
import { IncrementalParser, parse } from '@nextmd/parser';
import { createNextMD } from '@nextmd/host';

const root = new URL('..', import.meta.url).pathname;
const registry = createDefaultRegistry();
const out: string[] = [];
const log = (s = '') => { out.push(s); console.log(s); };
const tokens = (s: string) => Math.ceil(s.length / 4);

function time(iters: number, fn: () => void): { median: number; min: number } {
  for (let i = 0; i < 3; i++) fn();
  const xs: number[] = [];
  for (let i = 0; i < iters; i++) { const t = performance.now(); fn(); xs.push(performance.now() - t); }
  xs.sort((a, b) => a - b);
  return { median: xs[Math.floor(xs.length / 2)]!, min: xs[0]! };
}
const ms = (n: number) => n.toFixed(n < 1 ? 3 : 2);
const table = (head: string[], rows: (string | number)[][]) => {
  log(`| ${head.join(' | ')} |`);
  log(`|${head.map(() => '---').join('|')}|`);
  for (const r of rows) log(`| ${r.join(' | ')} |`);
  log();
};

log(`# NextMD benchmark run`);
log();
log(`- Node ${process.version}, ${cpus()[0]?.model ?? 'cpu'} ×${cpus().length}`);
log(`- ${new Date().toISOString()}`);
log(`- Token counts are estimates (chars/4). Timings are medians of repeated runs after warm-up, single process, no isolation from other load.`);
log();

// ---------------------------------------------------------------- 1. size of equivalent documents
log(`## 1. Size of equivalent documents`);
log();
const samplesDir = join(root, 'benchmarks/samples');
const langs = readdirSync(samplesDir).filter((d) => statSync(join(samplesDir, d)).isDirectory());
const stems = new Map<string, Map<string, string>>();
for (const lang of langs) for (const f of readdirSync(join(samplesDir, lang))) {
  const stem = parsePath(f).name;
  if (!stems.has(stem)) stems.set(stem, new Map());
  stems.get(stem)!.set(lang, readFileSync(join(samplesDir, lang, f), 'utf8'));
}
for (const [stem, byLang] of stems) {
  log(`### ${stem}`);
  log();
  const base = byLang.get('nextmd');
  table(['language', 'chars', 'bytes', 'gzip bytes', '≈ tokens', 'vs nextmd'],
    [...byLang].map(([lang, src]) => [lang, src.length, Buffer.byteLength(src), gzipSync(src).length, tokens(src), base ? `${(src.length / base.length).toFixed(2)}×` : '—']));
}
log(`> Non-NextMD samples are hand-written approximations (see benchmarks/samples/README.md); they exclude the component library they rely on.`);
log();

// ---------------------------------------------------------------- 2. compile / render time for every example
log(`## 2. NextMD pipeline time per example (ms, median)`);
log();
const exDir = join(root, 'examples');
const examples = readdirSync(exDir).filter((f) => f.endsWith('.mdx2')).sort();
const rows: (string | number)[][] = [];
for (const f of examples) {
  const src = readFileSync(join(exDir, f), 'utf8');
  const parseT = time(30, () => parse(src));
  const compT = time(30, () => compile(src, registry));
  const c = compile(src, registry);
  const rt = createRuntime(c.document, registry);
  const renderT = time(30, () => rt.render());
  const first = time(15, () => { const k = compile(src, registry); renderToStaticMarkup(createElement(NextMDView, { runtime: createRuntime(k.document, registry) })); });
  rows.push([f, src.length, ms(parseT.median), ms(compT.median), ms(renderT.median), ms(first.median)]);
}
table(['example', 'chars', 'parse', 'parse+link+validate', 're-render, nothing changed', 'source → HTML (cold runtime, SSR)'], rows);

// ---------------------------------------------------------------- 3. scaling
log(`## 3. Scaling with document size`);
log();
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
const srows: (string | number)[][] = [];
for (const n of [10, 100, 500]) {
  const src = make(n);
  const it = n > 100 ? 5 : 20;
  const full = time(it, () => compile(src, registry));
  const c = compile(src, registry);
  const rt = createRuntime(c.document, registry);
  rt.render();
  const first = time(it, () => createRuntime(c.document, registry).render());
  // state change that affects every card (qty is used by all of them) …
  const all = time(it, () => { rt.store.set('qty', Math.random()); rt.render(); });
  // … and one that affects nothing (declared but unused variable)
  const rt2 = createRuntime(compile(src + '\n@state unused = 0\n', registry).document, registry);
  rt2.render();
  const none = time(it, () => { rt2.store.set('unused', Math.random()); rt2.render(); });
  srows.push([n, `${(src.length / 1024).toFixed(0)} KiB`, ms(full.median), ms(first.median), ms(all.median), ms(none.median)]);
}
table(['cards', 'size', 'compile', 'first resolve', 'update (all nodes depend on it)', 'update (nothing depends on it)'], srows);

// ---------------------------------------------------------------- 3b. interactive prototype (phase 2.2)
log(`## 3b. Interactive prototype (examples/service-orders.mdx2) — runtime cost per interaction`);
log();
{
  const src = readFileSync(join(exDir, 'service-orders.mdx2'), 'utf8');
  // Host-provided data (initialData), like a real app: the document itself keeps its 5 sample rows.
  const data = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, title: `OS ${i}`, customer: `Cliente ${i % 17}`, status: ['aberta', 'andamento', 'concluída'][i % 3], priority: ['alta', 'média', 'baixa'][i % 3], price: 50 + (i % 40) * 10 }));
  const r: (string | number)[][] = [];
  for (const n of [5, 100, 500]) {
    const rows = data(n);
    const comp = time(10, () => compile(src, registry));
    const c = compile(src, registry);
    const make = () => { const x = createRuntime(c.document, registry); x.store.set('orders', rows); return x; };
    const first = time(5, () => { make().render(); });
    const rt = make(); rt.render();
    const typing = time(20, () => { rt.store.set('q', Math.random().toString(36).slice(2, 4)); rt.render(); });
    rt.store.set('q', '');
    const status = time(20, () => { rt.store.set('orders', (rt.snapshot().state.orders as { id: number; status: string }[]).map((o, i) => (i === 0 ? { ...o, status: o.status === 'aberta' ? 'andamento' : 'aberta' } : o))); rt.render(); });
    const unrelated = time(20, () => { rt.store.set('showConfirm', !rt.snapshot().state.showConfirm); rt.render(); });
    r.push([n, ms(comp.median), ms(first.median), ms(typing.median), ms(status.median), ms(unrelated.median)]);
  }
  table(['orders', 'compile', 'first render', 'search keystroke', 'change one order', 'toggle a modal flag'], r);
  log(`> Runtime only (no React/DOM). Rows come from host data (documents have a 4000-char line limit). The search keystroke uses random 2-letter queries, which match few rows, so it understates the cost of a broad query; "first render" is the full cost with every order visible.`);
  log();
}

// ---------------------------------------------------------------- 4. streaming
log(`## 4. Streaming: incremental parser vs re-parsing the whole prefix on every chunk`);
log();
const strows: (string | number)[][] = [];
const flat = (n: number) => `@state qty = 5\n@state price = 9.9\n${card.repeat(n)}`;
for (const [name, src] of [['calculator', readFileSync(join(exDir, 'calculator.mdx2'), 'utf8')], ['100 cards, flat (100 top-level items)', flat(100)], ['100 cards inside ONE @grid (single top-level item)', make(100)]] as const) {
  const CH = 16;
  const chunks: string[] = []; for (let i = 0; i < src.length; i += CH) chunks.push(src.slice(i, i + CH));
  const inc = time(5, () => { const p = new IncrementalParser(); for (const c of chunks) p.write(c); p.finish(); });
  const naive = time(3, () => { let acc = ''; for (const c of chunks) { acc += c; parse(acc, { streaming: true }); } parse(acc); });
  const p = new IncrementalParser(); for (const c of chunks) p.write(c);
  const same = JSON.stringify(p.finish().document) === JSON.stringify(parse(src).document);
  strows.push([name, chunks.length, ms(inc.median), ms(naive.median), `${(naive.median / inc.median).toFixed(1)}×`, same ? 'yes' : '**NO**']);
}
log(`> The incremental parser commits a top-level item once the next top-level directive starts. A document that is one huge top-level item gets no benefit (known limit, see docs/decisions.md).`);
log();
table(['document', `chunks (${16} chars)`, 'incremental (ms)', 'naive re-parse (ms)', 'naive / incremental', 'final AST identical to full parse'], strows);

// ---------------------------------------------------------------- 5. patch vs regenerate
log(`## 5. Patch vs regenerating the document`);
log();
const nm = createNextMD();
{
  const src = readFileSync(join(exDir, 'dashboard.mdx2'), 'utf8');
  const patch = '@patch("revenue", title="Receita (atualizada)") {\n  Jan: 12000\n  Fev: 18000\n  Mar: 32000\n}';
  const inst = nm.create({ source: src });
  const full = time(30, () => { inst.update(src); });
  const pt = time(30, () => { inst.applyPatch(patch); });
  table(['approach', 'text to produce (chars)', '≈ tokens', 'apply time (ms)'], [
    ['regenerate full document', src.length, tokens(src), ms(full.median)],
    ['patch by id', patch.length, tokens(patch), ms(pt.median)],
  ]);
  log(`> Output size matters for an AI that must *write* the change; apply time is the host cost. The patch keeps untouched nodes' identity (see tests/phase2.test.tsx).`);
  log();
  inst.destroy();
}

// ---------------------------------------------------------------- 6. memory
log(`## 6. Memory (instances alive at once)`);
log();
{
  const src = readFileSync(join(exDir, 'calculator.mdx2'), 'utf8');
  const gc = (globalThis as { gc?: () => void }).gc;
  gc?.();
  const before = process.memoryUsage().heapUsed;
  const insts = Array.from({ length: 200 }, () => { const i = nm.create({ source: src }); i.runtime.render(); return i; });
  gc?.();
  const after = process.memoryUsage().heapUsed;
  const per = (after - before) / insts.length;
  log(`- ${insts.length} live calculator instances (compiled + rendered once): ≈ ${(per / 1024).toFixed(1)} KiB each${gc ? '' : ' (run with `node --expose-gc` via `npm run bench:gc` for a stable figure; without it this includes uncollected garbage)'}`);
  insts.forEach((i) => i.destroy());
  gc?.();
  log(`- after destroy: heap ${((process.memoryUsage().heapUsed - before) / 1024).toFixed(0)} KiB above baseline`);
  log();
}

// ---------------------------------------------------------------- 7. teaching-prompt size
log(`## 7. Size of the capability catalog an AI needs (teaching prompt)`);
log();
table(['profile', 'chars', '≈ tokens'], (['basic', 'interactive', 'full'] as const).map((p) => { const c = nm.catalog(p); return [p, c.length, tokens(c)]; }));
log(`> This is the whole compact catalog the host can hand to a model for that profile; it is generated from the registry, so it never drifts from the implementation.`);
log();

const target = join(root, 'benchmarks/results/latest.md');
if (existsSync(join(root, 'benchmarks/results'))) writeFileSync(target, out.join('\n'));
console.log(`written: benchmarks/results/latest.md`);
