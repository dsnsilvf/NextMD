/**
 * Bundle budgets (schema 2, approved for Phase 2.6; see ADR-2.6-14 and docs/phase-2.6/bundle-analysis.md).
 * Method: every unit is built exactly as shipped (esbuild minified IIFE for library entries, Vite for the guest, `npm run build` output for the playground),
 * compressed with gzip (node zlib default level) and compared in KiB (1024 B). Hard limits, no growth tolerance. Brotli is reported for information only.
 *   host            = @nextmd/host + runtime + parser + components + renderer-react (+React), the in-realm entry (benchmarks/bundle-entries/host-inrealm.ts)
 *   isolated        = @nextmd/isolated host-side entry (parent + broker + protocol + messaging)
 *   guest           = sandbox shell (React + renderer) JS + its compiled CSS
 *   worker          = Dedicated Worker (parser + compiler + runtime + host policy)
 *   untrusted agg   = isolated + guest + worker           (host is NOT loaded in this scenario: mutually exclusive)
 *   trusted agg     = host + compiled renderer CSS        (guest and worker are NOT loaded)
 *   playground      = every JS/CSS file of apps/playground/dist (dev tool: contains both scenarios, labs and the guest/worker as embedded strings)
 */
import { build } from 'esbuild';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildGuestFull, buildWorker } from './build-guest';

const root = new URL('..', import.meta.url).pathname;
const KiB = 1024;
const gz = (b: string | Uint8Array) => gzipSync(b).length / KiB;
const br = (b: string | Uint8Array) => brotliCompressSync(b).length / KiB;
const lib = async (entry: string) => {
  const r = await build({ entryPoints: [join(root, entry)], bundle: true, minify: true, format: 'iife', write: false, outdir: 'out', platform: 'browser', jsx: 'automatic', target: 'es2022', define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.css': 'empty' }, absWorkingDir: root, logLevel: 'silent' });
  return r.outputFiles.find((f) => !f.path.endsWith('.css'))!.text;
};
const dist = join(root, 'apps/playground/dist/assets');
if (!existsSync(dist)) { console.error('no build found: run `npm run build` first'); process.exit(2); }
const budget = JSON.parse(readFileSync(join(root, 'benchmarks/bundle-budget.json'), 'utf8'));
if (budget.schema !== 2) { console.error('bundle-budget.json is not schema 2'); process.exit(2); }

const hostJs = await lib('benchmarks/bundle-entries/host-inrealm.ts');
const isoJs = await lib('benchmarks/bundle-entries/isolated-parent.ts');
const { js: guestJs, css: guestCss } = await buildGuestFull();
const workerJs = await buildWorker();
let pjs = 0, pcss = 0, pjsBr = 0;
for (const f of readdirSync(dist)) { const b = readFileSync(join(dist, f)); if (f.endsWith('.js')) { pjs += gz(b); pjsBr += br(b); } else if (f.endsWith('.css')) pcss += gz(b); }

const m = { host: gz(hostJs), isolated: gz(isoJs), guest: gz(guestJs) + gz(guestCss), worker: gz(workerJs) };
const agg = { untrusted: m.isolated + m.guest + m.worker, trusted: m.host + gz(guestCss), mixedInformational: m.host + m.isolated + m.guest + m.worker };
const ref = budget.referenceLimits ?? {}; const refOf: Record<string, number | undefined> = { host: ref.host, isolated: ref.isolated, 'guest (JS+CSS)': ref.guest, worker: ref.worker, 'aggregate untrusted (isolated+guest+worker)': ref.untrusted, 'aggregate trusted/static (host+renderer CSS)': ref.trusted, 'playground JS': ref.pjs, 'playground CSS': ref.pcss };
const rows: [string, number, number | undefined, string][] = [
  ['host', m.host, budget.modules.host, `brotli ${br(hostJs).toFixed(1)}`], ['isolated entrypoint', m.isolated, budget.modules.isolated, `brotli ${br(isoJs).toFixed(1)}`],
  ['guest (JS+CSS)', m.guest, budget.modules.guest, `brotli ${(br(guestJs) + br(guestCss)).toFixed(1)}`], ['worker', m.worker, budget.modules.worker, `brotli ${br(workerJs).toFixed(1)}`],
  ['aggregate untrusted (isolated+guest+worker)', agg.untrusted, budget.aggregates.untrusted, ''], ['aggregate trusted/static (host+renderer CSS)', agg.trusted, budget.aggregates.trusted, ''],
  ['playground JS', pjs, budget.playground.js, `brotli ${pjsBr.toFixed(1)}`], ['playground CSS', pcss, budget.playground.css, ''],
];
let bad = false; const lines = ['| unit | measured KiB gz | limit KiB | 2.7.3 ref limit | result | note |', '|---|---:|---:|---:|---|---|'];
for (const [n, v, lim, note] of rows) { const ok = lim === undefined || v <= lim; if (!ok) bad = true; const rl = refOf[n]; lines.push(`| ${n} | ${v.toFixed(1)} | ${lim} | ${rl ?? ''}${rl !== undefined && v > rl ? ' (over)' : ''} | ${ok ? 'ok' : 'OVER BUDGET'} | ${note} |`); }
lines.push(`| (info) mixed page: host + isolated + guest + worker | ${agg.mixedInformational.toFixed(1)} | — | | not budgeted | a page using both modes loads all four |`);
console.log(lines.join('\n'));
if (process.argv.includes('--write')) writeFileSync(join(root, 'benchmarks/results/bundle-budget-check.md'), lines.join('\n') + '\n');
process.exit(bad ? 1 : 0);
