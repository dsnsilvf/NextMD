/** Phase 2.7.6.3.3.3 — WHAT-IF builds (measured gzip deltas; nothing is shipped or written outside docs/phase-2.7.6.3.3.3/data/ablate.json). Same esbuild options as check-bundle.ts / build-guest.ts. */
import { build, type Plugin } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { slimDocs } from '../../scripts/build-guest';
const root = new URL('../..', import.meta.url).pathname; const gz = (s: string) => gzipSync(s).length;
const base = { bundle: true, minify: true, format: 'iife' as const, write: false, outdir: 'out', platform: 'browser' as const, jsx: 'automatic' as const, target: 'es2022', define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.css': 'empty' as const }, absWorkingDir: root, logLevel: 'silent' as const };
const wopts = { ...base, legalComments: 'none' as const, loader: undefined as never };
const E = { host: 'benchmarks/bundle-entries/host-inrealm.ts', isolated: 'benchmarks/bundle-entries/isolated-parent.ts', guest: 'packages/isolated/src/guest.tsx', worker: 'packages/isolated/src/worker.ts' };
const run = async (entry: string, plugins: Plugin[] = [], worker = false) => { const r = await build({ ...(worker ? { ...wopts, loader: undefined } : base), plugins, entryPoints: [join(root, entry)] } as never); return gz(r.outputFiles.find((f) => !f.path.endsWith('.css'))!.text); };
const noSide: Plugin = { name: 'nextmd-sideEffects-false', setup(b) { b.onResolve({ filter: /.*/ }, async (a) => { if (a.pluginData === 'x' || a.kind === 'entry-point') return; const r = await b.resolve(a.path, { resolveDir: a.resolveDir, kind: a.kind, importer: a.importer, pluginData: 'x' }); if (r.errors.length || !r.path.includes('/packages/')) return r; return { ...r, sideEffects: false }; }); } };
const stub = (filter: RegExp, contents: string): Plugin => ({ name: 'stub-' + filter.source, setup(b) { b.onLoad({ filter }, () => ({ contents, loader: 'js' })); } });
const out: any = {}; const K = (n: number) => +(n / 1024).toFixed(2);
for (const [k, e] of Object.entries(E)) {
  const w = k === 'worker'; const plugins = w ? slimDocs : [];
  const b0 = await run(e, plugins, w); const b1 = await run(e, [...plugins, noSide], w);
  out[`sideEffectsFalse_${k}`] = { baseKiB: K(b0), whatIfKiB: K(b1), deltaKiB: K(b1 - b0) };
}
// markdown-it dependencies (guest + host): measure the cost of linkify-it (option linkify:false is set, yet the module is imported) and of the HTML named-entity table
for (const k of ['guest', 'host'] as const) {
  const b0 = await run(E[k]);
  const noLinkify = await run(E[k], [stub(/node_modules\/linkify-it\/build\/index\.mjs$/, 'function LinkifyIt(){ return { test(){return false}, match(){return null}, tlds(){return this}, add(){return this}, set(){return this}, normalize(){}, pretest(){return false} }; } export { LinkifyIt }; export default LinkifyIt;')]);
  const noEntities = await run(E[k], [stub(/node_modules\/entities\/dist\/generated\/decode-data-html\.js$/, 'export const htmlDecodeTree = new Uint16Array(0);')]);
  out[`markdownDeps_${k}`] = { baseKiB: K(b0), linkifyItStubbed: K(noLinkify - b0), htmlEntityTableStubbed: K(noEntities - b0) };
}
// documentation/metadata strings in the host (what-if, NOT valid for the host without a lazy-load design)
const gC = await run(E.guest); const linkStub = stub(/node_modules\/linkify-it\/build\/index\.mjs$/, 'function LinkifyIt(){ return { test(){return false}, match(){return null}, tlds(){return this}, add(){return this}, set(){return this}, normalize(){}, pretest(){return false} }; } export { LinkifyIt }; export default LinkifyIt;');
out.combined_guest_sideEffects_plus_linkify = { deltaKiB: K((await run(E.guest, [noSide, linkStub])) - gC) }; out.combined_host_linkify_only = { deltaKiB: K((await run(E.host, [linkStub])) - (await run(E.host))) };
const cut = (await import('../../scripts/build-guest')) as any; const h0 = await run(E.host);
// examples only (the worker's own stripExamples rule): are they read by the host at all? (grep: no consumer in host/runtime/renderer)
const exOnly: Plugin = { name: 'ex', setup(b) { b.onLoad({ filter: /packages\/components\/src\/[^/]+\.ts$/ }, async (a) => { const ts = await import('typescript'); const { readFileSync } = await import('node:fs'); const text = readFileSync(a.path, 'utf8'), sf = ts.createSourceFile(a.path, text, ts.ScriptTarget.ES2022, true); const cuts: [number, number][] = [];
  const v = (n: import('typescript').Node) => { if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'mk' && n.arguments.length > 4) { const x = n.arguments[4]!; if (ts.isStringLiteralLike(x) || ts.isTemplateExpression(x)) cuts.push([x.getStart(sf), x.getEnd()]); } ts.forEachChild(n, v); }; v(sf);
  let o = text; for (const [st, en] of cuts.sort((p, q) => q[0] - p[0])) o = o.slice(0, st) + "''" + o.slice(en); return { contents: o, loader: 'ts' as const }; }); } };
out.hostExamplesOnly = { deltaKiB: K((await run(E.host, [exOnly])) - h0) }; out.hostDocs = { slimDocsAll: K((await run(E.host, slimDocs)) - h0) };
writeFileSync('docs/phase-2.7.6.3.3.3/data/ablate.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1)); process.exit(0);
