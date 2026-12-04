/** Bundles the sandboxed guest (runtime + renderer) into one IIFE string. Usage: `buildGuest()` from tests/tools, or `tsx scripts/build-guest.ts out.js`. */
import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';

export async function bundle(entry: string, opts: { minify?: boolean; format?: 'iife' } = {}): Promise<string> {
  const r = await build({ entryPoints: [entry], bundle: true, write: false, format: 'iife', platform: 'browser', target: 'es2022', minify: opts.minify ?? true, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'none', logLevel: 'error' });
  return r.outputFiles[0]!.text;
}
/** The sandboxed guest: runtime + renderer + compiled stylesheet. Built with Vite (Tailwind) because the renderer's look comes from utility classes. */
export async function buildGuestFull(): Promise<{ js: string; css: string }> {
  const { build: vbuild } = await import('vite');
  const { default: tailwindcss } = await import('@tailwindcss/vite');
  const root = new URL('..', import.meta.url).pathname;
  const out = (await vbuild({ root, configFile: false, logLevel: 'error', plugins: [tailwindcss()], mode: 'production', esbuild: { jsx: 'automatic', jsxDev: false }, define: { 'process.env.NODE_ENV': '"production"' },
    build: { write: false, minify: true, cssCodeSplit: false, lib: { entry: 'packages/isolated/src/guest.tsx', formats: ['iife'], name: 'NMDGuest', fileName: 'guest' } } })) as unknown as { output: { fileName: string; type: string; code?: string; source?: string }[] }[] | { output: { fileName: string; type: string; code?: string; source?: string }[] };
  const outputs = (Array.isArray(out) ? out[0]! : out).output;
  return { js: outputs.find((o) => o.type === 'chunk')!.code!, css: String(outputs.find((o) => o.fileName.endsWith('.css'))?.source ?? '') };
}
export const buildGuest = async () => (await buildGuestFull()).js;
if (process.argv[1]?.endsWith('build-guest.ts') && process.argv[2]) buildGuestFull().then(({ js, css }) => { writeFileSync(process.argv[2]!, js); writeFileSync(process.argv[2]!.replace(/\.js$/, '.css'), css); console.log(`guest bundle: js ${(js.length / 1024).toFixed(0)} KiB, css ${(css.length / 1024).toFixed(0)} KiB`); });
