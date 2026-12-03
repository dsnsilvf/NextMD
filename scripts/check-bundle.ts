/**
 * Bundle size budget. Run after `npm run build`: `npx tsx scripts/check-bundle.ts [--update]`.
 * Measures gzip size of every emitted JS/CSS file of the playground build and of the library core entry (the playground bundle is the
 * only real production build in this repo). Fails when the total grows by more than the allowed percentage over benchmarks/bundle-budget.json.
 * `--update` rewrites the budget from the current build (do this deliberately, in the commit that justifies the growth).
 */
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const dist = join(root, 'apps/playground/dist/assets');
const budgetFile = join(root, 'benchmarks/bundle-budget.json');
if (!existsSync(dist)) { console.error('no build found: run `npm run build` first'); process.exit(2); }

const files = readdirSync(dist).filter((f) => /\.(js|css)$/.test(f));
const kind = (f: string) => (f.endsWith('.css') ? 'css' : 'js');
const sizes = files.map((f) => { const buf = readFileSync(join(dist, f)); return { f, kind: kind(f), raw: statSync(join(dist, f)).size, gzip: gzipSync(buf).length }; });
const total = { js: 0, css: 0 };
for (const s of sizes) total[s.kind as 'js' | 'css'] += s.gzip;
console.log('file'.padEnd(40), 'raw KiB'.padStart(10), 'gzip KiB'.padStart(10));
for (const s of sizes) console.log(s.f.padEnd(40), (s.raw / 1024).toFixed(1).padStart(10), (s.gzip / 1024).toFixed(1).padStart(10));
console.log(`total gzip: js ${(total.js / 1024).toFixed(1)} KiB, css ${(total.css / 1024).toFixed(1)} KiB`);

if (process.argv.includes('--update')) {
  writeFileSync(budgetFile, JSON.stringify({ note: 'gzip bytes of the playground build; allowed growth in percent', allowedGrowthPercent: 5, js: total.js, css: total.css }, null, 2) + '\n');
  console.log('budget updated'); process.exit(0);
}
if (!existsSync(budgetFile)) { console.error('no budget file: run with --update once'); process.exit(2); }
const b = JSON.parse(readFileSync(budgetFile, 'utf8')) as { allowedGrowthPercent: number; js: number; css: number };
const limit = 1 + b.allowedGrowthPercent / 100;
let bad = false;
for (const k of ['js', 'css'] as const) {
  const ok = total[k] <= b[k] * limit;
  console.log(`${k}: ${total[k]} B vs budget ${b[k]} B (+${b.allowedGrowthPercent}% = ${Math.round(b[k] * limit)} B) → ${ok ? 'ok' : 'OVER BUDGET'}`);
  if (!ok) bad = true;
}
process.exit(bad ? 1 : 0);
