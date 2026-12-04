/** Bundles the sandboxed guest (runtime + renderer) into one IIFE string. Usage: `buildGuest()` from tests/tools, or `tsx scripts/build-guest.ts out.js`. */
import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';

export async function bundle(entry: string, opts: { minify?: boolean; format?: 'iife' } = {}): Promise<string> {
  const r = await build({ entryPoints: [entry], bundle: true, write: false, format: 'iife', platform: 'browser', target: 'es2022', minify: opts.minify ?? true, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'none', logLevel: 'error' });
  return r.outputFiles[0]!.text;
}
export const buildGuest = () => bundle(new URL('../packages/isolated/src/guest.tsx', import.meta.url).pathname);
if (process.argv[1]?.endsWith('build-guest.ts') && process.argv[2]) buildGuest().then((c) => { writeFileSync(process.argv[2]!, c); console.log(`guest bundle: ${(c.length / 1024).toFixed(0)} KiB`); });
