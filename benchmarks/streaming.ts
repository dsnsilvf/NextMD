/**
 * Streaming parser benchmark (parser only — no runtime, no DOM). Run: `npx tsx benchmarks/streaming.ts <label>`
 *
 * Stage separation: this file measures ONLY IncrementalParser.write()/finish(). Runtime and renderer have their own scripts.
 * Workloads are fixed: documents are generated deterministically; chunk sizes come from a seeded PRNG (mulberry32).
 * Per scenario: 1 warm-up run, then 7 timed runs; the table reports the median run's total and that run's per-write p95/p99/max.
 * A scenario whose warm-up run already takes more than 1.5 s is measured once (the warm-up run itself; "runs" = 1) — repeating
 * multi-minute quadratic cases would only waste time. The `runs` column says how many runs the median is over.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { IncrementalParser, parse } from '@nextmd/parser';

const label = process.argv[2] ?? 'run';
const root = new URL('..', import.meta.url).pathname;
const ex = (f: string) => readFileSync(join(root, 'examples', f), 'utf8');
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const docs: Record<string, string> = {
  'flat: 100 top-level cards': '@state n = 0\n' + Array.from({ length: 100 }, (_, i) => `@card(title="Card ${i}") {\n  Texto do cartão ${i} com **negrito** e {{ n + ${i} }}\n  @badge("ok", color="green")\n}`).join('\n'),
  'one grid, 300 children': '@state n = 0\n@grid(cols=3) {\n' + Array.from({ length: 300 }, (_, i) => `  @card(title="Item ${i}") {\n    Valor {{ n + ${i} }}\n    @badge("x")\n  }`).join('\n') + '\n}',
  'one grid, 800 children': '@state n = 0\n@grid(cols=4) {\n' + Array.from({ length: 800 }, (_, i) => `  @card(title="Item ${i}") {\n    Valor {{ n + ${i} }}\n  }`).join('\n') + '\n}',
  'deep nesting (24 levels × 4 items)': (() => { let s = ''; for (let d = 0; d < 24; d++) { const pad = '  '.repeat(d); s += `${pad}@card(title="L${d}") {\n`; for (let k = 0; k < 3; k++) s += `${pad}  Linha ${d}.${k}\n`; } for (let d = 23; d >= 0; d--) s += '  '.repeat(d) + '}\n'; return s; })(),
  'markdown-heavy (200 paragraphs under @card)': '@card {\n' + Array.from({ length: 200 }, (_, i) => `  Parágrafo ${i} com **negrito**.\n\n  - a\n  - b\n`).join('\n') + '}\n',
  'example: dashboard': ex('dashboard.mdx2'),
  'example: service-orders': ex('service-orders.mdx2'),
  'example: modules': ex('modules.mdx2'),
};

type Chunking = 'char' | 'variable' | 'interrupted';
const chunk = (src: string, mode: Chunking): string[] => {
  const r = rng(42), out: string[] = [];
  const text = mode === 'interrupted' ? src.slice(0, Math.floor(src.length * 0.6)) : src;
  if (mode === 'char') return [...text];
  for (let i = 0; i < text.length;) { const n = 1 + Math.floor(r() * 24); out.push(text.slice(i, i + n)); i += n; }
  return out;
};
const q = (xs: number[], p: number) => xs[Math.min(xs.length - 1, Math.floor(xs.length * p))]!;
function runInc(chunks: string[]) {
  const per: number[] = []; const p = new IncrementalParser();
  const t0 = performance.now();
  for (const c of chunks) { const t = performance.now(); p.write(c); per.push(performance.now() - t); }
  const tf = performance.now(); p.finish(); per.push(performance.now() - tf);
  return { total: performance.now() - t0, per: per.sort((a, b) => a - b) };
}
function runNaive(chunks: string[]) {
  let acc = ''; const t0 = performance.now();
  for (const c of chunks) { acc += c; parse(acc, { streaming: true }); }
  return performance.now() - t0;
}
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;

const out: string[] = [];
const log = (s = '') => { out.push(s); console.log(s); };
log(`# Streaming parser benchmark — ${label}`);
log();
log(`- Node ${process.version}, ${cpus()[0]?.model ?? 'cpu'} ×${cpus().length}; ${new Date().toISOString()}`);
log(`- Parser only (IncrementalParser.write/finish). 1 warm-up + 7 timed runs per cell; median total; p95/p99/max are per-write() latencies of the median run.`);
log(`- Chunking: char = 1 character per write; variable = 1–24 chars (seeded PRNG, seed 42); interrupted = variable chunking cut at 60% of the document (no finish of the remaining text).`);
log(`- "naive" re-parses the whole accumulated text after every chunk (what a host without an incremental parser does). It is only run for variable chunking (1-char naive on the large documents takes minutes).`);
log();
log('| document | chars | chunking | writes | runs | incremental total (ms) | p95 write (ms) | p99 write (ms) | max write (ms) | naive total (ms) | final AST == full parse |');
log('|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---|');
for (const [name, src] of Object.entries(docs)) {
  for (const mode of ['char', 'variable', 'interrupted'] as Chunking[]) {
    const chunks = chunk(src, mode);
    const first = runInc(chunks);
    const runs = first.total > 1500 ? [first] : Array.from({ length: 7 }, () => runInc(chunks));
    const med = [...runs].sort((a, b) => a.total - b.total)[Math.floor(runs.length / 2)]!;
    let naive = 'n/a';
    if (mode === 'variable') { const t = runNaive(chunks); naive = (t > 1500 ? t : median(Array.from({ length: 3 }, () => runNaive(chunks)))).toFixed(0); }
    let same = 'n/a (cut)';
    if (mode !== 'interrupted') {
      const p = new IncrementalParser(); for (const c of chunks) p.write(c);
      const strip = (v: unknown): unknown => Array.isArray(v) ? v.map(strip) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, strip(x)])) : v;
      same = JSON.stringify(strip(p.finish().document)) === JSON.stringify(strip(parse(src).document)) ? 'yes' : 'NO';
    }
    log(`| ${name} | ${src.length} | ${mode} | ${chunks.length} | ${runs.length} | ${med.total.toFixed(0)} | ${q(med.per, 0.95).toFixed(2)} | ${q(med.per, 0.99).toFixed(2)} | ${med.per.at(-1)!.toFixed(2)} | ${naive} | ${same} |`);
  }
}
mkdirSync(join(root, 'benchmarks/results'), { recursive: true });
writeFileSync(join(root, `benchmarks/results/streaming-${label}.md`), out.join('\n') + '\n');
