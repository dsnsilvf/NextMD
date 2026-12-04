/** Decomposes bundle cost per component and per scenario (analysis only; never edits the budget). `npx tsx scripts/bundle-analysis.ts` */
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const root = new URL('..', import.meta.url).pathname;
const gz = (b: Uint8Array | string) => gzipSync(b).length;
const entries: Record<string, string> = Object.fromEntries(readdirSync(join(root, 'benchmarks/bundle-entries')).map((f) => [f.replace('.ts', ''), join(root, 'benchmarks/bundle-entries', f)]));
entries['guest-shell'] = join(root, 'packages/isolated/src/guest.tsx'); entries['worker'] = join(root, 'packages/isolated/src/worker.ts');
const out: Record<string, { raw: number; gzip: number; byPkg: Record<string, number> }> = {};
for (const [name, entry] of Object.entries(entries)) {
  const r = await build({ entryPoints: [entry], bundle: true, minify: true, format: 'iife', write: false, outdir: 'out', metafile: true, platform: 'browser', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.css': 'empty' }, absWorkingDir: root, logLevel: 'silent' });
  const js = r.outputFiles.find((f) => !f.path.endsWith('.css'))!; const byPkg: Record<string, number> = {};
  for (const o of Object.values(r.metafile.outputs)) for (const [p, v] of Object.entries(o.inputs)) { const m = p.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/) ?? p.match(/packages\/([^/]+)/); const k = m ? (p.includes('node_modules') ? m[1] : '@nextmd/' + m[1]) : 'other'; byPkg[k] = (byPkg[k] ?? 0) + v.bytesInOutput; }
  out[name] = { raw: js.contents.length, gzip: gz(js.contents), byPkg };
}
const css = (f: string) => { try { return gz(readFileSync(f)); } catch { return 0; } };
const lines = ['| artefato | raw KiB | gzip KiB | composição principal (bytes minificados por pacote) |', '|---|---:|---:|---|'];
for (const [n, v] of Object.entries(out)) lines.push(`| ${n} | ${(v.raw / 1024).toFixed(1)} | ${(v.gzip / 1024).toFixed(1)} | ${Object.entries(v.byPkg).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, b]) => `${k} ${(b / 1024).toFixed(0)}K`).join(', ')} |`);
writeFileSync(join(root, 'benchmarks/results/bundle-decomposition.md'), lines.join('\n') + '\n');
console.log(lines.join('\n'));
