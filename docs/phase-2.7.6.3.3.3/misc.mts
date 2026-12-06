import { build } from 'esbuild'; import { gzipSync } from 'node:zlib'; import { join } from 'node:path'; import { buildGuestFull } from '../../scripts/build-guest';
const root = new URL('../..', import.meta.url).pathname; const gz = (s: string) => gzipSync(s).length;
const o = { bundle: true, minify: true, format: 'iife' as const, write: false, outdir: 'out', platform: 'browser' as const, jsx: 'automatic' as const, target: 'es2022', define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.css': 'empty' as const }, absWorkingDir: root, logLevel: 'silent' as const };
for (const [k, e] of Object.entries({ host: 'benchmarks/bundle-entries/host-inrealm.ts', isolated: 'benchmarks/bundle-entries/isolated-parent.ts' })) {
  const a = (await build({ ...o, entryPoints: [join(root, e)] })).outputFiles[0]!.text; const b = (await build({ ...o, legalComments: 'none', entryPoints: [join(root, e)] })).outputFiles[0]!.text;
  console.log(k, 'legal comments bytes', a.length - b.length, 'gz delta', gz(a) - gz(b), '| /*! count', (a.match(/\/\*!/g) ?? []).length);
}
const g = await buildGuestFull(); console.log('guest /*! count', (g.js.match(/\/\*!/g) ?? []).length, '| //# sourceMappingURL', /sourceMappingURL/.test(g.js));
process.exit(0);
