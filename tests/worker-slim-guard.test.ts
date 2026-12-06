/** Phase 2.7.6.2.4.2 — build-time safeguards for the slim Dedicated Worker. The slim bundle (scripts/build-guest.ts) stubs the host-only modules and blanks registry descriptions;
 *  these tests make any NEW dependency of worker-reachable code on that stripped functionality fail the suite, by static analysis of the real import graph (esbuild metafile) and the TypeScript AST,
 *  instead of relying on a hand-picked document corpus. */
import { describe, expect, it } from 'vitest';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const HOST_ONLY = /packages\/host\/src\/(catalog|a11y|introspect|complete)\.ts$/;
const HOST_INDEX = 'packages/host/src/index.ts';
/** Public host methods that exist only for integrators/tooling, never called by the worker. */
const FORBIDDEN_CALLS = new Set(['catalog', 'schemas', 'inspectStyle', 'accessibilityReport', 'complete']);
const FORBIDDEN_IDENTS = new Set(['describeCapabilities', 'authoringRules', 'componentSchemas', 'componentSchema', 'inspectNode', 'accessibilityReport', 'contrastRatio']);
/** Every place reachable code reads a `.doc` that is NOT a registry description, or that is a data definition. Anything else would see an empty string in the slim worker. */
const DOC_ALLOWED: Array<[string, string, string]> = [
  ['packages/core/src/events.ts', 'e.doc', 'event table → universal PropSpec doc (itself stripped)'],
  ['packages/core/src/registry.ts', 'd.doc', 'style table → universal PropSpec doc (itself stripped)'],
  ['packages/components/src/extra.ts', 'd.doc', 'data tables feeding mk()/p() (descriptions only; no behaviour)'],
  ['packages/runtime/src/resolve.ts', 'k.doc', 'sheet cache key: the DOCUMENT object, not a description'],
  ['packages/runtime/src/resolve.ts', 'p.doc', 'bad-prop message of an `array` property: its descriptions are KEPT by the slim build'],
  ['packages/host/src/security.ts', 'PERMISSION_INFO[p].doc', 'permission explanations: not stripped'],
];

async function reachable() {
  const r = await build({ entryPoints: ['packages/isolated/src/worker.ts'], bundle: true, write: false, metafile: true, format: 'iife', platform: 'browser', target: 'es2022', jsx: 'automatic', logLevel: 'error', outdir: 'out' });
  const inputs = r.metafile!.inputs; return { files: Object.keys(inputs).filter((f) => f.startsWith('packages/') && f.endsWith('.ts')), inputs };
}
const parse = (f: string) => ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.ES2022, true);
const walk = (n: ts.Node, fn: (n: ts.Node) => void) => { fn(n); ts.forEachChild(n, (c) => walk(c, fn)); };

describe('slim worker: reachable code does not depend on what the slim build removes', async () => {
  const { files, inputs } = await reachable();
  it('the analysis sees the real graph (worker + runtime + parser + core + components + host)', () => { expect(files.length).toBeGreaterThan(40); for (const p of ['packages/isolated/src/worker.ts', 'packages/runtime/src/resolve.ts', HOST_INDEX]) expect(files).toContain(p); });

  it('only host/src/index.ts imports the host-only modules (catalog, a11y, introspect, complete)', () => {
    const importers = new Set<string>();
    for (const [f, v] of Object.entries(inputs)) for (const i of v.imports) if (HOST_ONLY.test(i.path)) importers.add(f);
    expect([...importers]).toEqual([HOST_INDEX]);
  });

  it('inside host/src/index.ts the host-only functions are used only by the tooling methods that the worker never calls', () => {
    const sf = parse(HOST_INDEX), used: Record<string, Set<string>> = {};
    walk(sf, (n) => {
      if (ts.isIdentifier(n) && FORBIDDEN_IDENTS.has(n.text) && !ts.isImportSpecifier(n.parent) && !ts.isExportSpecifier(n.parent)) {
        let p: ts.Node | undefined = n; while (p && !ts.isMethodDeclaration(p)) p = p.parent;
        const m = p && ts.isMethodDeclaration(p) ? p.name.getText(sf) : '(module level)'; (used[n.text] ??= new Set()).add(m);
      }
    });
    expect(Object.fromEntries(Object.entries(used).map(([k, v]) => [k, [...v].sort()]))).toEqual({ accessibilityReport: ['accessibilityReport'], componentSchemas: ['schemas'], describeCapabilities: ['catalog'], inspectNode: ['inspectStyle'] });
  });

  it('no other worker-reachable file mentions those functions or calls those host methods', () => {
    const offenders: string[] = [];
    for (const f of files) {
      if (f === HOST_INDEX || HOST_ONLY.test(f)) continue;
      walk(parse(f), (n) => {
        if (ts.isIdentifier(n) && FORBIDDEN_IDENTS.has(n.text)) offenders.push(`${f}: identifier ${n.text}`);
        if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && FORBIDDEN_CALLS.has(n.expression.name.text)) offenders.push(`${f}: call .${n.expression.name.text}()`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it('the worker entry and its protocol never reference the tooling API (also as strings or message types)', () => {
    for (const f of ['packages/isolated/src/worker.ts', 'packages/isolated/src/bridge.ts']) for (const w of ['catalog', 'accessibilityReport', 'inspectStyle', 'schemas(', 'complete(']) expect(readFileSync(f, 'utf8'), `${f} mentions ${w}`).not.toContain(w);
  });

  it('every read of a `.doc` in worker-reachable code is accounted for (the slim build blanks registry descriptions)', () => {
    const seen: string[] = [];
    for (const f of files) {
      if (HOST_ONLY.test(f)) continue;   // never part of the slim bundle (stubbed or tree-shaken), so allowed to read descriptions
      walk(parse(f), (n) => {
        const sf = n.getSourceFile();
        if (ts.isPropertyAccessExpression(n) && n.name.text === 'doc' && n.expression.kind !== ts.SyntaxKind.ThisKeyword) seen.push(`${f}|${n.expression.getText(sf)}.doc`);
        if (ts.isElementAccessExpression(n) && ts.isStringLiteralLike(n.argumentExpression) && n.argumentExpression.text === 'doc') seen.push(`${f}|${n.expression.getText(sf)}['doc']`);
        if (ts.isBindingElement(n) && (n.propertyName ?? n.name).getText(sf) === 'doc') seen.push(`${f}|destructured doc`);
      });
    }
    const allowed = new Set(DOC_ALLOWED.map(([f, t]) => `${f}|${t}`));
    expect([...new Set(seen)].filter((s) => !allowed.has(s)), 'a new reader of a description would see "" in the slim worker: either keep it (extend scripts/build-guest.ts) or move it out of the worker').toEqual([]);
    for (const a of allowed) expect(seen, `stale allow-list entry ${a}`).toContain(a);
  });

  it('the slim build rules still match the sources they strip (a renamed helper must not silently lose the saving)', async () => {
    const { buildWorker, buildWorkerFull } = await import('../scripts/build-guest');
    const [slim, full] = [await buildWorker(), await buildWorkerFull()];
    expect(full.length - slim.length).toBeGreaterThan(25_000);   // 2.7.6.2.4.1 measured 31 KB of minified output
  });
});
