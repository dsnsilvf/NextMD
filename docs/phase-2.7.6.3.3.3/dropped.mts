/** Which modules disappear when @nextmd/* is declared side-effect free (what-if)? Read-only. */
import { build, type Plugin } from 'esbuild'; import { join } from 'node:path';
const root = new URL('../..', import.meta.url).pathname;
const base = { bundle: true, minify: true, format: 'iife' as const, write: false, outdir: 'out', platform: 'browser' as const, jsx: 'automatic' as const, target: 'es2022', define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.css': 'empty' as const }, absWorkingDir: root, logLevel: 'silent' as const, metafile: true };
const noSide: Plugin = { name: 'ns', setup(b) { b.onResolve({ filter: /.*/ }, async (a) => { if (a.pluginData === 'x' || a.kind === 'entry-point') return; const r = await b.resolve(a.path, { resolveDir: a.resolveDir, kind: a.kind, importer: a.importer, pluginData: 'x' }); if (r.errors.length || !r.path.includes('/packages/')) return r; return { ...r, sideEffects: false }; }); } };
for (const [k, e] of Object.entries({ host: 'benchmarks/bundle-entries/host-inrealm.ts', guest: 'packages/isolated/src/guest.tsx', isolated: 'benchmarks/bundle-entries/isolated-parent.ts' })) {
  const a = await build({ ...base, entryPoints: [join(root, e)] }); const b = await build({ ...base, plugins: [noSide], entryPoints: [join(root, e)] });
  const f = (r: typeof a) => Object.fromEntries(Object.entries(Object.values(r.metafile!.outputs)[0]!.inputs).map(([p, v]) => [p, v.bytesInOutput]));
  const A = f(a), B = f(b); const d = Object.keys(A).map((p) => ({ p, a: A[p]!, b: B[p] ?? 0 })).filter((x) => x.a - x.b > 300).sort((x, y) => (y.a - y.b) - (x.a - x.b));
  console.log('==', k); for (const x of d.slice(0, 14)) console.log(`${x.p.replace('packages/', '')}: ${x.a} → ${x.b}`);
}
process.exit(0);
