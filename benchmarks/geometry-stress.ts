/** Geometry stress at the documented limit (5000 items). `node --expose-gc --import tsx benchmarks/geometry-stress.ts [label]` → benchmarks/results/geometry-stress-<label>.md. Node-only costs (no DOM). */
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';
import { buildScene, hitTest, sceneToSvg, type ShapeInput } from '@nextmd/canvas';
import * as G from './geometry-gen';

const label = process.argv[2] ?? 'run', registry = createDefaultRegistry();
const med = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1]!, p95 = (a: number[]) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * 0.95))]!;
const canvasOf = (src: string) => { const c = compile(src, registry); const rt = createRuntime(c.document, registry); return { rt, canvas: () => rt.render().nodes.find((n: any) => n.name === 'canvas') as unknown as ShapeInput }; };
const T = (f: () => void, n = 15) => { for (let i = 0; i < 3; i++) f(); const a: number[] = []; for (let i = 0; i < n; i++) { const t = performance.now(); f(); a.push(performance.now() - t); } return a; };
const rows: string[] = [];
const scenario = (name: string, src: string) => {
  console.error('scenario', name, new Date().toISOString().slice(11, 19));
  const { rt, canvas } = canvasOf(src);
  const resolve = T(() => { createRuntime(compile(src, registry).document, registry).render(); }, 8);
  const cv = canvas(); let scene: any;
  const build = T(() => { scene = buildScene(cv); }), svg = T(() => { sceneToSvg(scene); });
  void rt; const bytes = sceneToSvg(scene) ? JSON.stringify(sceneToSvg(scene)).length : 0;
  rows.push(`| ${name} | ${scene.items.length} | ${med(resolve).toFixed(1)} | ${med(build).toFixed(2)} / ${p95(build).toFixed(2)} | ${med(svg).toFixed(2)} / ${p95(svg).toFixed(2)} | ${(bytes / 1024).toFixed(0)} | ${scene.diagnostics.length ? scene.diagnostics.map((d: string) => d.slice(0, 40)).join('; ') : '—'} |`);
};
scenario('5000 simple (circle/rect)', G.simple(5000)); scenario('5000 complex (star/ring/arc/20-cmd path/ngon/sector, dashes)', G.complex(5000));
scenario('5000 transformed (500 rotated/scaled groups × 9)', G.transformed(5000)); scenario('5000 with 30 clips/masks (150 clipped shapes)', G.clipped(5000, 30));
scenario('5000 animated requests (limit 100 animated)', G.animated(5000)); scenario('6000 simple (over the 5000 limit)', G.simple(6000));
// hit testing
const { canvas: dc } = canvasOf(G.dense(5000)); const dscene = buildScene(dc());
const pts = Array.from({ length: 200 }, (_, i) => ({ x: (i * 37) % 800, y: (i * 53) % 600 })); const ht = T(() => { for (const p of pts) hitTest(dscene, p); }, 10).map((x) => x / pts.length * 1000);
const hmiss = T(() => { for (let i = 0; i < 200; i++) hitTest(dscene, { x: 5000 + i, y: 5000 }); }, 10).map((x) => x / 200 * 1000);
// reactive updates
const { rt: rr, canvas: rcanvas } = canvasOf(G.reactive(5000)); rr.render();
const upd: number[] = []; let ver = 0;
for (let i = 0; i < 40; i++) { const t = performance.now(); (rr as any).store.set('t', ++ver); const cv = rcanvas(); sceneToSvg(buildScene(cv)); upd.push(performance.now() - t); }
const md = `# Geometry stress (5000 items = documented limit) — ${label}

${cpus()[0]!.model} ×${cpus().length}; Node ${process.version}; ${new Date().toISOString()}. Medians over repeated runs (3 warm-ups). **No DOM/paint cost** (browser frame times: \`benchmarks/results/geometry-stress-browser-*.md\`). Representing 5000 items ≠ rendering them at 60 fps.

| scenario | items kept | compile+first resolve ms | buildScene med / p95 ms | scene→vnode med / p95 ms | vnode JSON KiB | diagnostics |
|---|---:|---:|---|---|---:|---|
${rows.join('\n')}

* hit-testing 5000 items (budget default 5000): hit ${med(ht).toFixed(0)} µs / query (p95 ${p95(ht).toFixed(0)}); miss ${med(hmiss).toFixed(0)} µs / query.
* reactive update of all 5000 items (state change → resolve + buildScene + vnode): median ${med(upd).toFixed(1)} ms, p95 ${p95(upd).toFixed(1)} ms over ${upd.length} updates (this is the per-update CPU budget; at 30 trees/s the Worker alone uses ≈ ${(med(upd) * 30 / 10).toFixed(0)} % of a core).
`;
writeFileSync(`benchmarks/results/geometry-stress-${label}.md`, md); console.log(md);
