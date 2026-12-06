import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { bundleProject, formatSource, mapLine, unpackBundle } from '@nextmd/parser';
import { createDefaultRegistry } from '@nextmd/components';
import type { Diagnostic, RElement } from '@nextmd/core';
import { dedupeDiagnostics, SPEC_VERSION } from '@nextmd/core';
import { buildScene, sceneToSvg, type ShapeInput } from '@nextmd/canvas';
import { compile, createRuntime } from '@nextmd/runtime';
import { applyFixes, buildReport, StaleReportError } from './repair';
export * from './repair';

const HELP = `nextmd ${SPEC_VERSION} — Write less. Render more.

Usage:
  nextmd check <file.mdx2> [--strict] [--agent]  Validate; --agent prints one compact line per diagnostic (L:C code @component.prop expected → fix) for AI repair loops; prints diagnostics (exit 1 on errors). --strict: every warning is an error
  nextmd check <file.mdx2> --json              Structured diagnostics (range, component, property, suggestion, fixes, contentHash)
  nextmd fix <file.mdx2> --safe [--write]      Apply only safe, localized fixes (refused if the file changed since the report)
  nextmd fmt <file.mdx2> [--compact] [--write|--check]  Canonical formatting (stdout by default; --check exits 1 if the file would change)
  nextmd ast <file.mdx2>         Print the typed AST as JSON
  nextmd tree <file.mdx2>        Print the resolved render tree as JSON
  nextmd svg <file.mdx2> [n]     Export the n-th @canvas (default 1) as SVG
  nextmd bundle <dir> [-o out]   Turn a multi-file project (main.mdx2 + modules) into ONE .mdx2 document
  nextmd unpack <file> [-o dir]  Split a single document with @module blocks into files
  (check/ast/tree/svg also accept a project directory)
`;

function fmt(file: string, d: Diagnostic, map?: ReturnType<typeof bundleProject>['map']): string {
  const m = map ? mapLine(map, d.span.start.line) : null;
  return `${m ? `${file}/${m.file}` : file}:${m ? m.line : d.span.start.line}:${d.span.start.col} ${d.severity} [${d.code}] ${d.message}${d.hint ? `\n    hint: ${d.hint}` : ''}`;
}

/** Compact diagnostic for agents: location, code, message and the fix hint on ONE line; no file path, no decoration. */
export function agentLine(d: Diagnostic): string { return `${d.span.start.line}:${d.span.start.col} ${d.severity[0]} ${d.code} ${d.message}${d.hint ? ` → ${d.hint}` : ''}`; }

function readDir(dir: string, base = dir, acc: Record<string, string> = {}): Record<string, string> {
  for (const e of readdirSync(dir)) {
    if (e.startsWith('.') || e === 'node_modules') continue;
    const p = join(dir, e);
    if (statSync(p).isDirectory()) readDir(p, base, acc);
    else if (e.endsWith('.mdx2')) acc[relative(base, p).split('\\').join('/')] = readFileSync(p, 'utf8');
  }
  return acc;
}

export function main(argv: string[], out: (s: string) => void = console.log): number {
  const oi = argv.indexOf('-o');
  const output = oi >= 0 ? argv[oi + 1] : undefined;
  const strict = argv.includes('--strict');
  const [cmd, file, arg] = argv.filter((a, i) => a !== '--strict' && a !== '--agent' && a !== '--write' && a !== '--check' && a !== '--compact' && a !== '--json' && a !== '--safe' && (i !== oi && i !== oi + 1 || oi < 0));
  if (cmd === 'bundle' && file) {
    const r = bundleProject(readDir(file));
    r.problems.forEach((p) => out(`warning: ${p}`));
    if (output) writeFileSync(output, r.source + '\n'); else out(r.source);
    return r.problems.some((p) => p.includes('not found')) ? 1 : 0;
  }
  if (cmd === 'unpack' && file) {
    const files = unpackBundle(readFileSync(file, 'utf8'));
    const dir = output ?? 'unpacked';
    for (const [path, text] of Object.entries(files)) { const full = join(dir, path); mkdirSync(dirname(full), { recursive: true }); writeFileSync(full, text); out(`wrote ${full}`); }
    return 0;
  }
  if (cmd === 'fmt' && file) {
    const src = readFileSync(file, 'utf8');
    const r = formatSource(src, { style: argv.includes('--compact') ? 'compact' : 'readable' });
    if (!r.ok) { r.diagnostics.filter((d) => d.severity === 'error').forEach((d) => out(fmt(file, d))); out('✖ not formatted: fix the syntax errors first'); return 1; }
    if (argv.includes('--check')) { out(r.text === src ? '✔ formatted' : `✖ ${file} is not formatted`); return r.text === src ? 0 : 1; }
    if (argv.includes('--write')) { if (r.text !== src) writeFileSync(file, r.text); out(r.text === src ? 'unchanged' : `formatted ${file}`); return 0; }
    out(r.text.replace(/\n$/, '')); return 0;
  }
  if ((cmd === 'check' && argv.includes('--json') || cmd === 'fix') && file) {
    const src = readFileSync(file, 'utf8'); const rep = buildReport(src);
    if (cmd === 'check') { out(JSON.stringify(rep, null, 1)); return rep.ok ? 0 : 1; }
    if (!argv.includes('--safe')) { out('fix requires --safe (only safe, localized fixes are applied)'); return 2; }
    try {
      const r = applyFixes(src, rep, { safeOnly: true });
      if (argv.includes('--write') && r.text !== src) writeFileSync(file, r.text); else if (!argv.includes('--write')) out(r.text.replace(/\n$/, ''));
      out(`# applied ${r.applied.length}, skipped ${r.skipped.length}${r.reverted ? ', REVERTED (fix made it worse)' : ''}`);
      return 0;
    } catch (e) { if (e instanceof StaleReportError) { out(String(e.message)); return 3; } throw e; }
  }
  if (!cmd || cmd === '--help' || cmd === '-h') { out(HELP); return 0; }
  if (!file) { out(HELP); return 2; }
  const registry = createDefaultRegistry();
  const isDir = statSync(file).isDirectory();
  const bundle = isDir ? bundleProject(readDir(file)) : null;
  const compiled = compile(bundle ? bundle.source : readFileSync(file, 'utf8'), registry, { mode: strict ? 'strict' : 'tolerant' });
  const rt = createRuntime(compiled.document, registry, { mode: strict ? 'strict' : 'tolerant' });
  const rendered = rt.render();
  const all = dedupeDiagnostics([...compiled.diagnostics, ...rendered.diagnostics]);
  switch (cmd) {
    case 'check': {
      all.forEach((d) => out(argv.includes('--agent') ? agentLine(d) : fmt(file, d, bundle?.map)));
      const errors = all.filter((d) => d.severity === 'error').length;
      out(errors ? `✖ ${errors} error(s)` : '✔ ok');
      return errors ? 1 : 0;
    }
    case 'ast': out(JSON.stringify(compiled.document, (k, v) => (k === 'span' || k === 'nameSpan' ? undefined : v), 2)); return 0;
    case 'tree': out(JSON.stringify(rendered.nodes, (_k, v) => (typeof v === 'function' ? '[action]' : v), 2)); return 0;
    case 'svg': {
      const canvases: RElement[] = [];
      const walk = (ns: typeof rendered.nodes) => ns.forEach((n) => { if (n.type === 'element') { if (n.name === 'canvas') canvases.push(n); else walk(n.children); } });
      walk(rendered.nodes);
      const c = canvases[Number(arg ?? 1) - 1];
      if (!c) { out('No such @canvas'); return 1; }
      out(sceneToSvg(buildScene(c as unknown as ShapeInput)));
      return 0;
    }
    default: out(HELP); return 2;
  }
}
