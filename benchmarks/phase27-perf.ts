/** Phase 2.7 §29 micro-benchmark. Run it from the repository root of EITHER version (cwd decides which @nextmd/* packages load):
 *    npx tsx benchmarks/phase27-perf.ts <docsDir> <label>      -> prints JSON
 *  Same CONTENT in both grammars: <docsDir>/*.mdx2 are written in the grammar of the tree being measured.
 *  Per document (median / p90 of 30 runs after 5 warm-ups, ms): parse; compile (parse + analysis + validation); resolve (runtime creation + first render);
 *  responsive (setSurface width change + render); reactive (call the first click handler + render); heap (MB retained by 100 live runtimes, after gc). */
import { readdirSync, readFileSync } from 'node:fs'; import { join } from 'node:path';
import { parse } from '@nextmd/parser'; import { compile, createRuntime } from '@nextmd/runtime'; import { createDefaultRegistry } from '@nextmd/components';
const [dir, label] = [process.argv[2]!, process.argv[3] ?? 'run']; const reg = createDefaultRegistry();
const q = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))]!;
const stat = (xs: number[]) => ({ median: +q(xs, 0.5).toFixed(3), p90: +q(xs, 0.9).toFixed(3) });
const time = (fn: () => void) => { for (let i = 0; i < 5; i++) fn(); const xs: number[] = []; for (let i = 0; i < 30; i++) { const a = performance.now(); fn(); xs.push(performance.now() - a); } return stat(xs); };
const out: Record<string, any> = {};
for (const f of readdirSync(dir).filter((x) => x.endsWith('.mdx2')).sort()) {
  const src = readFileSync(join(dir, f), 'utf8'); const r: any = { bytes: src.length };
  r.parse = time(() => { parse(src); });
  r.compile = time(() => { compile(src, reg); });
  const doc = compile(src, reg).document;
  r.resolve = time(() => { const rt = createRuntime(doc, reg); rt.render(); rt.destroy(); });
  const rt = createRuntime(doc, reg); rt.render();
  let w = 600; r.responsive = time(() => { w = w === 600 ? 1200 : 600; rt.setSurface({ width: w, height: 800 } as never); rt.render(); });
  const click = (() => { const walk = (ns: any[]): (() => void) | undefined => { for (const n of ns) { if (n.type === 'element') { if (typeof n.props?.click === 'function') return n.props.click; const c = walk(n.children ?? []); if (c) return c; } } return undefined; }; return walk(rt.render().nodes as any[]); })();
  r.reactive = click ? time(() => { click(); rt.render(); }) : null;
  rt.destroy();
  (globalThis as any).gc?.(); const h0 = process.memoryUsage().heapUsed; const keep = Array.from({ length: 100 }, () => { const x = createRuntime(doc, reg); x.render(); return x; }); (globalThis as any).gc?.(); r.heapMBper100 = +((process.memoryUsage().heapUsed - h0) / 1048576).toFixed(2); keep.forEach((x) => x.destroy());
  out[f.replace('.mdx2', '')] = r;
}
console.log(JSON.stringify({ label, node: process.version, docs: out }, null, 1));
