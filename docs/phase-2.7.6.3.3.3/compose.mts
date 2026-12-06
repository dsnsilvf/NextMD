/** Phase 2.7.6.3.3.3 — bundle composition (read-only: builds in memory with the SAME options as scripts/check-bundle.ts / build-guest.ts; writes only docs/phase-2.7.6.3.3.3/data/compose.json).
 *  Usage: npx tsx docs/phase-2.7.6.3.3.3/compose.mts */
import { build, type Metafile, type Plugin } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { slimDocs, buildWorker, buildGuestFull } from '../../scripts/build-guest';

const root = new URL('../..', import.meta.url).pathname;
const gz = (s: string | Uint8Array) => gzipSync(s).length;
const libOpts = { bundle: true, minify: true, format: 'iife' as const, write: false, outdir: 'out', platform: 'browser' as const, jsx: 'automatic' as const, target: 'es2022', define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.css': 'empty' as const }, absWorkingDir: root, logLevel: 'silent' as const };
const workerOpts = { bundle: true, write: false, format: 'iife' as const, platform: 'browser' as const, target: 'es2022', minify: true, jsx: 'automatic' as const, define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'none' as const, logLevel: 'error' as const };

type Built = { name: string; js: string; gz: number; raw: number; meta: Metafile };
async function lib(name: string, entry: string, extra: { plugins?: Plugin[]; opts?: object } = {}): Promise<Built> {
  const r = await build({ ...libOpts, ...(extra.opts ?? {}), plugins: extra.plugins ?? [], entryPoints: [join(root, entry)], metafile: true });
  const js = r.outputFiles.find((f) => !f.path.endsWith('.css'))!.text; return { name, js, gz: gz(js), raw: js.length, meta: r.metafile! };
}
async function wk(name: string, plugins: Plugin[]): Promise<Built> {
  const r = await build({ ...workerOpts, plugins, entryPoints: [join(root, 'packages/isolated/src/worker.ts')], metafile: true }); const js = r.outputFiles[0]!.text; return { name, js, gz: gz(js), raw: js.length, meta: r.metafile! };
}
const slimHostOnly = slimDocs[2] as Plugin;

const cat = (p: string) => { const m = p.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/); if (m) return `npm:${m[1]}`; const q = p.match(/packages\/([^/]+)/); return q ? `@nextmd/${q[1]}` : p.startsWith('benchmarks') ? 'entry' : p; };
function compose(b: Built) {
  const byPkg: Record<string, number> = {}, byFile: Record<string, number> = {}; let total = 0;
  for (const o of Object.values(b.meta.outputs)) for (const [p, v] of Object.entries(o.inputs)) { byPkg[cat(p)] = (byPkg[cat(p)] ?? 0) + v.bytesInOutput; byFile[p] = v.bytesInOutput; total += v.bytesInOutput; }
  const share = (n: number) => ({ bytes: n, pct: +(100 * n / total).toFixed(1), gzAttributed: +(n / total * b.gz / 1024).toFixed(1) });   // gz attributed PROPORTIONALLY (hypothetical split; gzip is not additive)
  const top = (o: Record<string, number>, k: number) => Object.entries(o).sort((a, c) => c[1] - a[1]).slice(0, k).map(([n, v]) => ({ name: n, ...share(v) }));
  return { name: b.name, rawKiB: +(b.raw / 1024).toFixed(1), gzKiB: +(b.gz / 1024).toFixed(1), inputs: Object.keys(b.meta.inputs).length, byPackage: top(byPkg, 12), topFiles: top(byFile, 22) };
}
const out: any = { generatedBy: 'docs/phase-2.7.6.3.3.3/compose.mts', baseline: {}, composition: {}, ablation: {} };

// ---- 1. fresh baselines, same options as check-bundle.ts
const host = await lib('host', 'benchmarks/bundle-entries/host-inrealm.ts');
const iso = await lib('isolated', 'benchmarks/bundle-entries/isolated-parent.ts');
const worker = await wk('worker', slimDocs);
const shippedWorker = await buildWorker(); const guestFull = await buildGuestFull();
out.baseline = { host: +(host.gz / 1024).toFixed(2), isolated: +(iso.gz / 1024).toFixed(2), worker_replica: +(worker.gz / 1024).toFixed(2), worker_shipped: +(gz(shippedWorker) / 1024).toFixed(2), guestJs: +(gz(guestFull.js) / 1024).toFixed(2), guestCss: +(gz(guestFull.css) / 1024).toFixed(2), guestRawKiB: +(guestFull.js.length / 1024).toFixed(1), guestCssRawKiB: +(guestFull.css.length / 1024).toFixed(1), workerRawKiB: +(shippedWorker.length / 1024).toFixed(1), hostRawKiB: +(host.raw / 1024).toFixed(1) };
// guest proxy (esbuild, same entry as the Vite lib build) for composition by module; its total is compared with the shipped Vite build
const guestProxy = await lib('guest(esbuild proxy)', 'packages/isolated/src/guest.tsx');
out.baseline.guestProxyGz = +(guestProxy.gz / 1024).toFixed(2);
out.composition = { host: compose(host), guest: compose(guestProxy), worker: compose(worker), isolated: compose(iso) };

// ---- 2. overlap worker/guest (code shipped twice in the untrusted scenario) and host/worker (never loaded together)
const files = (b: Built) => new Map(Object.entries(Object.values(b.meta.outputs)[0]!.inputs).map(([p, v]) => [p, v.bytesInOutput]));
const gW = files(worker), gG = files(guestProxy), gH = files(host);
const common = (a: Map<string, number>, b: Map<string, number>) => [...a].filter(([p]) => b.has(p) && !p.includes('node_modules')).map(([p, v]) => ({ file: p, a: v, b: b.get(p)! })).sort((x, y) => Math.min(y.a, y.b) - Math.min(x.a, x.b));
const ov = common(gW, gG); out.overlapWorkerGuest = { files: ov.length, minBytes: ov.reduce((s, x) => s + Math.min(x.a, x.b), 0), top: ov.slice(0, 12) };
const ovH = common(gH, gG); out.overlapHostGuest = { files: ovH.length, minBytes: ovH.reduce((s, x) => s + Math.min(x.a, x.b), 0) };

// ---- 3. duplicated inputs (same package name resolved from several paths) in each build
const dupPkgs = (b: Built) => { const m: Record<string, Set<string>> = {}; for (const p of Object.keys(b.meta.inputs)) { const x = p.match(/node_modules\/((?:@[^/]+\/)?[^/]+)\//); if (x) (m[x[1]!] ??= new Set()).add(p.split('node_modules/').slice(0, -1).join('node_modules/') + 'node_modules/' + x[1]); } return Object.fromEntries(Object.entries(m).filter(([, s]) => s.size > 1).map(([k, s]) => [k, [...s]])); };
out.duplicatePackages = { host: dupPkgs(host), guest: dupPkgs(guestProxy), worker: dupPkgs(worker) };

// ---- 4. repeated string literals ≥ 60 chars in the minified output (host): count and bytes
const lits = (js: string) => { const c: Record<string, number> = {}; for (const m of js.matchAll(/"((?:[^"\\\n]|\\.){60,})"|`((?:[^`\\]|\\.){60,})`/g)) { const s = m[1] ?? m[2]!; c[s] = (c[s] ?? 0) + 1; } return c; };
for (const b of [host, worker, guestProxy]) { const c = lits(b.js); const rep = Object.entries(c).filter(([, n]) => n > 1); out.ablation['repeatedLiterals_' + b.name] = { distinctLongLiterals: Object.keys(c).length, repeated: rep.length, wastedRawBytes: rep.reduce((s, [k, n]) => s + k.length * (n - 1), 0) }; }

// ---- 5. string-heavy data inside the bundle (documentation/metadata) — measured as the bytes of string literals ≥ 40 chars in the output
const longStr = (js: string) => { let n = 0, c = 0; for (const m of js.matchAll(/"((?:[^"\\\n]|\\.){40,})"|`((?:[^`\\]|\\.){40,})`/g)) { n += (m[1] ?? m[2]!).length; c++; } return { count: c, rawBytes: n }; };
out.longStringLiterals = { host: longStr(host.js), worker: longStr(worker.js), guestProxy: longStr(guestProxy.js) };

// ---- 6. ABLATIONS (measured gzip deltas on the host build; each is a what-if build, never shipped)
const hostSlim = await lib('host+slimDocs', 'benchmarks/bundle-entries/host-inrealm.ts', { plugins: slimDocs });
out.ablation.host_if_worker_slim_docs = { gzKiB: +(hostSlim.gz / 1024).toFixed(2), deltaKiB: +((hostSlim.gz - host.gz) / 1024).toFixed(2), note: 'removes ALL component/prop/style/event documentation strings + host-only catalog/a11y/introspect (NOT valid for the host: the host serves catalog() and introspection)' };
const hostNoHostOnly = await lib('host-no-hostonly', 'benchmarks/bundle-entries/host-inrealm.ts', { plugins: [slimHostOnly] });
out.ablation.host_if_stubs_catalog_a11y_introspect = { gzKiB: +(hostNoHostOnly.gz / 1024).toFixed(2), deltaKiB: +((hostNoHostOnly.gz - host.gz) / 1024).toFixed(2), note: 'upper bound of what the catalog/a11y/introspect modules cost in the host entry (they are host features; the bench entry only imports createHost + NextMDView)' };
writeFileSync('docs/phase-2.7.6.3.3.3/data/compose.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify({ baseline: out.baseline, overlapWorkerGuest: { files: out.overlapWorkerGuest.files, minBytes: out.overlapWorkerGuest.minBytes }, overlapHostGuest: out.overlapHostGuest, dup: out.duplicatePackages, rep: Object.fromEntries(Object.entries(out.ablation).filter(([k]) => k.startsWith('rep'))), longStr: out.longStringLiterals, ab: { a: out.ablation.host_if_worker_slim_docs, b: out.ablation.host_if_stubs_catalog_a11y_introspect } }, null, 1));
process.exit(0);
