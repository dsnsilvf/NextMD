/** Phase 2.7.6.3.6 — `sideEffects` declarations let bundlers drop barrel re-exports a consumer does not use (isolated parent entry 14.9 → 6.2 KiB gz, guest −3.9). They are only correct while
 *  no module of these packages does anything at import time except build its own module-level data. This guard fails if a package loses the declaration, or if a module gains a top-level
 *  statement with an external effect. */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import ts from 'typescript';
import { build } from 'esbuild';

const PKGS = ['canvas', 'components', 'core', 'host', 'parser', 'renderer-react', 'runtime', 'isolated'];
const files = (d: string, o: string[] = []): string[] => { for (const e of readdirSync(d)) { const p = join(d, e); if (statSync(p).isDirectory()) files(p, o); else if (/\.(ts|tsx)$/.test(p) && !p.endsWith('.d.ts')) o.push(p); } return o; };

describe('package declarations', () => {
  it.each(PKGS)('@nextmd/%s declares sideEffects (false; only stylesheets for isolated)', (p) => {
    const j = JSON.parse(readFileSync(`packages/${p}/package.json`, 'utf8')); expect(j.sideEffects).toEqual(p === 'isolated' ? ['**/*.css'] : false);
  });
});

// entry modules run by design when loaded (a worker / iframe script): they may do work at top level
const ENTRY = new Set(['packages/isolated/src/guest.tsx', 'packages/isolated/src/worker.ts']);
// module-local initialisation that only fills this module's own data
const LOCAL = new Map([['packages/core/src/style.ts', 'indexes STYLE_PROP_LIST into BY_NAME'], ['packages/renderer-react/src/markdown.ts', 'configures its own MarkdownIt instance (retained whenever the module is included)'], ['packages/runtime/src/types.ts', 'removes two keys from its own GLOBAL_SIGS table']]);
describe('no import-time effects outside the allowlist', () => {
  it('top-level statements are declarations, imports/exports or allowlisted module-local setup', () => {
    const bad: string[] = [];
    for (const p of PKGS) for (const f of files(`packages/${p}/src`)) {
      if (ENTRY.has(f)) continue; const sf = ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.ES2022, true);
      for (const st of sf.statements) {
        if (ts.isImportDeclaration(st) || ts.isExportDeclaration(st) || ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st) || ts.isInterfaceDeclaration(st) || ts.isTypeAliasDeclaration(st) || ts.isEnumDeclaration(st) || ts.isModuleDeclaration(st) || ts.isExportAssignment(st)) continue;
        if (ts.isVariableStatement(st)) continue;                               // initialisers are evaluated, but a bare `const x = new Map()` / table is module-local data
        if (LOCAL.has(f) && (ts.isForOfStatement(st) || ts.isForStatement(st) || ts.isExpressionStatement(st))) continue;
        bad.push(`${f}:${sf.getLineAndCharacterOfPosition(st.getStart()).line + 1} ${ts.SyntaxKind[st.kind]}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('no initialiser mutates a global (window/document/globalThis/self/process/console) at import time', () => {
    const bad: string[] = [];
    for (const p of PKGS) for (const f of files(`packages/${p}/src`)) { if (ENTRY.has(f)) continue; const sf = ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.ES2022, true);
      for (const st of sf.statements) if (ts.isVariableStatement(st)) st.declarationList.declarations.forEach((d) => { const t = d.initializer?.getText() ?? ''; if (/^(await |globalThis\.|window\.|document\.|self\.|process\.)/.test(t) && /=|\(/.test(t)) bad.push(`${f}: ${d.name.getText()} = ${t.slice(0, 40)}`); }); }
    expect(bad).toEqual([]);
  });
});

describe('the declarations take effect', () => {
  const lib = async (entry: string) => (await build({ entryPoints: [entry], bundle: true, minify: true, format: 'iife', write: false, outdir: 'out', platform: 'browser', jsx: 'automatic', target: 'es2022', define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.css': 'empty' }, logLevel: 'silent' })).outputFiles[0]!.text;
  it('the isolated parent entry no longer carries the style/event registries (was 14.9 KiB gz, now ≈ 6; guard at 9)', async () => {
    const js = await lib('benchmarks/bundle-entries/isolated-parent.ts'); expect(gzipSync(js).length / 1024).toBeLessThan(9); expect(js).not.toContain('justifyContent');
  }, 30000);
  it('the guest drops the runtime evaluator tables it never calls (functions/methods)', async () => {
    const js = await lib('packages/isolated/src/guest.tsx'); expect(js).not.toContain('replaceAll'); expect(js).not.toContain('toLowerCase()'.slice(0, 0) + 'Unknown string method');
  }, 30000);
});
