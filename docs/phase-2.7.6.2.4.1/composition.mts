/** Phase 2.7.6.2.4.1 — composition of the production worker/host bundles (esbuild metafile, identical configuration to scripts/check-bundle.ts / build-guest.ts).
 *  Usage (from a repo checkout): npx tsx docs/phase-2.7.6.2.4.1/composition.mts [worker|host|iso] [out.json] [slim]. Attribution = bytes in the MINIFIED output per source file; gz is measured on the whole bundle. */
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
const root = process.cwd();
const target = process.argv[2] ?? 'worker';
const entry = { worker: 'packages/isolated/src/worker.ts', host: 'benchmarks/bundle-entries/host-inrealm.ts', iso: 'benchmarks/bundle-entries/isolated-parent.ts' }[target as 'worker']!;
const strip = { name: 'strip-spec-examples', setup(b: import('esbuild').PluginBuild) { b.onLoad({ filter: /packages\/components\/src\/[^/]+\.ts$/ }, async (a) => { const ts = await import('typescript'); const { readFileSync } = await import('node:fs'); const text = readFileSync(a.path, 'utf8'), sf = ts.createSourceFile(a.path, text, ts.ScriptTarget.ES2022, true); const cuts: [number, number][] = []; const visit = (n: import('typescript').Node) => { if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'mk' && n.arguments.length >= 5) { const x = n.arguments[4]!; if (ts.isStringLiteralLike(x)) cuts.push([x.getStart(sf), x.getEnd()]); } ts.forEachChild(n, visit); }; visit(sf); let out = text; for (const [st, en] of cuts.sort((p, q) => q[0] - p[0])) out = out.slice(0, st) + "''" + out.slice(en); return { contents: out, loader: 'ts' }; }); } };
const { slimDocs } = process.argv.includes('slim') ? await import('../../scripts/build-guest') : { slimDocs: [] as never[] };
const r = await build({ plugins: target === 'worker' ? (process.argv.includes('slim') ? slimDocs : [strip]) : [], entryPoints: [entry], bundle: true, write: false, metafile: true, format: 'iife', platform: 'browser', target: 'es2022', minify: true, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'none', logLevel: 'error', outdir: 'out' });
const js = r.outputFiles.find((f) => !f.path.endsWith('.css'))!.text; const gz = gzipSync(js).length / 1024;
const out = Object.values(r.metafile!.outputs).find((o) => o.entryPoint)!; const rows = Object.entries(out.inputs).map(([f, v]) => ({ f, bytes: v.bytesInOutput })).filter((x) => x.bytes > 0).sort((a, b) => b.bytes - a.bytes);
const tot = rows.reduce((a, b) => a + b.bytes, 0); console.log(`${target}: ${js.length} B minified, ${gz.toFixed(2)} KiB gz`);
const pkg = (f: string) => /node_modules\/((@[^/]+\/)?[^/]+)/.exec(f)?.[1] ?? /packages\/([^/]+)/.exec(f)?.[0] ?? f; const by: Record<string, number> = {}; for (const x of rows) by[pkg(x.f)] = (by[pkg(x.f)] ?? 0) + x.bytes;
console.log('by package:'); for (const [k, v] of Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(' ', k.padEnd(28), String(v).padStart(7), `${((100 * v) / tot).toFixed(1)}%`);
console.log('top files:'); for (const x of rows.slice(0, 18)) console.log(' ', x.f.replace(root + '/', '').padEnd(52), String(x.bytes).padStart(7));
if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify({ target, minified: js.length, gzKiB: +gz.toFixed(3), byPackage: by, files: rows }, null, 1));
