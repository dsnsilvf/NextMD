/** Bundles the sandboxed guest (runtime + renderer) into one IIFE string. Usage: `buildGuest()` from tests/tools, or `tsx scripts/build-guest.ts out.js`. */
import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';

/** Replaces the string literal at argument `arg` of every call to `callee` with '' (TypeScript AST, so only real call sites are touched). */
type CutRule = { callee: string; arg: number; keepWhenSecondArg?: string };
function literalCutter(name: string, filter: RegExp, rules: CutRule[]) {
  return {
    name,
    setup(b: import('esbuild').PluginBuild) {
      b.onLoad({ filter }, async (a) => {
        const ts = await import('typescript'); const { readFileSync } = await import('node:fs');
        const text = readFileSync(a.path, 'utf8'), sf = ts.createSourceFile(a.path, text, ts.ScriptTarget.ES2022, true);
        const cuts: [number, number][] = [];
        const visit = (n: import('typescript').Node) => {
          if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) for (const r of rules) {
            if (n.expression.text !== r.callee || n.arguments.length <= r.arg) continue;
            const x = n.arguments[r.arg]!, second = n.arguments[1];
            if (r.keepWhenSecondArg && second && ts.isStringLiteralLike(second) && second.text === r.keepWhenSecondArg) continue;
            if (ts.isStringLiteralLike(x) || ts.isTemplateExpression(x)) cuts.push([x.getStart(sf), x.getEnd()]);
          }
          ts.forEachChild(n, visit);
        };
        visit(sf);
        let out = text; for (const [st, en] of cuts.sort((p, q) => q[0] - p[0])) out = out.slice(0, st) + "''" + out.slice(en);
        return { contents: out, loader: 'ts' as const };
      });
    },
  };
}
/** Docs-only data (`example` of a component spec) is read by tests and gen-docs, never by the runtime: the worker bundle drops it (ADR-2.7.1-03). */
const stripExamples = literalCutter('strip-spec-examples', /packages\/components\/src\/[^/]+\.ts$/, [{ callee: 'mk', arg: 4 }]);
/**
 * Phase 2.7.6.2.4.1 — "slim" worker: the Dedicated Worker never builds a prompt catalog, an accessibility report or editor introspection, and never shows
 * a property's documentation. Its bundle therefore drops (a) the description strings of the component/property/style/event registries (the ONLY runtime
 * reader is the `bad-prop` message of an `array` property, so those are kept) and (b) the three host-only modules, replaced by stubs that throw if ever called.
 * Nothing the document or the shell can reach changes: tests/bundle-slim.test.ts runs both builds on a diagnostic corpus and requires identical output.
 */
export const slimDocs = [
  literalCutter('slim-component-docs', /packages\/components\/src\/[^/]+\.ts$/, [{ callee: 'mk', arg: 4 }, { callee: 'mk', arg: 2 }, { callee: 'p', arg: 2, keepWhenSecondArg: 'array' }, { callee: 'e', arg: 2 }]),
  literalCutter('slim-style-docs', /packages\/core\/src\/(style|events)\.ts$/, [{ callee: 'def', arg: 3 }, { callee: 'E', arg: 4 }]),
  {
    name: 'slim-host-only',
    setup(b: import('esbuild').PluginBuild) {
      b.onLoad({ filter: /packages\/host\/src\/(catalog|a11y|introspect)\.ts$/ }, async (a) => {
        const { readFileSync } = await import('node:fs'); const t = readFileSync(a.path, 'utf8');
        const names = [...t.matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)].map((m) => m[1]!);
        return { contents: names.map((n) => `export const ${n} = (): never => { throw new Error('${n} is not part of the worker bundle'); };`).join('\n'), loader: 'ts' as const };
      });
    },
  },
];
export async function bundle(entry: string, opts: { minify?: boolean; format?: 'iife'; stripExamples?: boolean; slim?: boolean } = {}): Promise<string> {
  const r = await build({ plugins: opts.slim ? slimDocs : opts.stripExamples ? [stripExamples] : [], entryPoints: [entry], bundle: true, write: false, format: 'iife', platform: 'browser', target: 'es2022', minify: opts.minify ?? true, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'none', logLevel: 'error' });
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
/** The Dedicated Worker bundle: parser + compiler + runtime + host policy. No React, no DOM. */
export const buildWorker = () => bundle(new URL('../packages/isolated/src/worker.ts', import.meta.url).pathname, { stripExamples: true, slim: true });
/** The worker exactly as it shipped before 2.7.6.2.4.1 (reference build for tests/bundle-slim.test.ts). */
export const buildWorkerFull = () => bundle(new URL('../packages/isolated/src/worker.ts', import.meta.url).pathname, { stripExamples: true });
export const buildGuest = async () => (await buildGuestFull()).js;
if (process.argv[1]?.endsWith('build-guest.ts') && process.argv[2]) Promise.all([buildGuestFull(), buildWorker()]).then(([{ js, css }, wk]) => { writeFileSync(process.argv[2]!.replace(/\.js$/, '.worker.js'), wk); writeFileSync(process.argv[2]!, js); writeFileSync(process.argv[2]!.replace(/\.js$/, '.css'), css); console.log(`worker bundle: ${(wk.length / 1024).toFixed(0)} KiB; guest bundle: js ${(js.length / 1024).toFixed(0)} KiB, css ${(css.length / 1024).toFixed(0)} KiB`); });
