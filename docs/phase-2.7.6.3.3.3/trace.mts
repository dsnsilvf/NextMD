/** Who pulls a module into the guest (esbuild proxy of the Vite lib build)? Read-only. */
import { build } from 'esbuild'; import { join } from 'node:path';
const root = new URL('../..', import.meta.url).pathname;
const r = await build({ bundle: true, minify: true, format: 'iife', write: false, outdir: 'out', platform: 'browser', jsx: 'automatic', target: 'es2022', define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.css': 'empty' }, absWorkingDir: root, logLevel: 'silent', metafile: true, entryPoints: [join(root, 'packages/isolated/src/guest.tsx')] });
const inputs = r.metafile!.inputs; const rev: Record<string, string[]> = {}; for (const [p, v] of Object.entries(inputs)) for (const i of v.imports) (rev[i.path] ??= []).push(p);
const chain = (t: string, depth = 0, seen = new Set<string>()): string[] => { if (seen.has(t) || depth > 6) return []; seen.add(t); const imps = rev[t] ?? []; return [t, ...imps.slice(0, 3).map((i) => '  '.repeat(depth + 1) + '← ' + i)]; };
for (const t of process.argv.slice(2)) { console.log('##', t); for (const l of chain(t)) console.log(l); const first = rev[t]?.[0]; if (first) for (const l of chain(first, 1).slice(1)) console.log(l); }
const outBytes = Object.values(r.metafile!.outputs)[0]!.inputs; for (const t of process.argv.slice(2)) console.log(t, outBytes[t]?.bytesInOutput);
// shortest import path from the entry to each target (what keeps it in the bundle)
const entry = Object.keys(inputs).find((k) => k.endsWith('guest.tsx'))!; const adj: Record<string, string[]> = {}; for (const [p, v] of Object.entries(inputs)) adj[p] = v.imports.map((i) => i.path);
const path = (t: string) => { const prev: Record<string, string> = {}; const q = [entry]; const seen = new Set([entry]); while (q.length) { const c = q.shift()!; if (c === t) break; for (const n of adj[c] ?? []) if (!seen.has(n)) { seen.add(n); prev[n] = c; q.push(n); } } const out = [t]; let c = t; while (prev[c]) { c = prev[c]!; out.unshift(c); } return out.map((x) => x.replace('packages/', '')).join(' → '); };
for (const t of process.argv.slice(2)) console.log('PATH', path(t));
const rt = Object.entries(outBytes).filter(([k]) => k.includes('packages/runtime')).map(([k, v]) => `${k.replace('packages/runtime/src/', '')}:${v.bytesInOutput}`); console.log('runtime files in guest:', rt.join(' '));
process.exit(0);
