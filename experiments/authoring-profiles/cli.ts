/** EXPERIMENTAL CLI (Phase 2.7.4.2) — not wired into `nextmd`. Usage:
 *    npx tsx experiments/authoring-profiles/cli.ts format <file.mdx2> --syntax human|compact|lean|canonical [--from human|compact|lean|canonical] [--check|--write]
 *    npx tsx experiments/authoring-profiles/cli.ts check  <file.mdx2> --syntax human|compact|lean|canonical [--json]
 *  Formatting (same syntax, canonical layout) and migration (--from differs from --syntax) are the same pass, but the output reports which one happened. */
import { readFileSync, writeFileSync } from 'node:fs';
import { check, format, type Syntax } from './index.ts';
const [cmd, file, ...rest] = process.argv.slice(2); const arg = (k: string) => rest.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? (rest.includes(`--${k}`) ? rest[rest.indexOf(`--${k}`) + 1] : undefined);
const syntax = (arg('syntax') ?? 'canonical') as Syntax, from = (arg('from') ?? syntax) as Syntax;
if (!cmd || !file || !['format', 'check'].includes(cmd)) { console.error('usage: cli.ts format|check <file> --syntax human|compact|lean|canonical [--from …] [--check|--write|--json]'); process.exit(2); }
const src = readFileSync(file, 'utf8');
if (cmd === 'format') {
  const r = format(src, { syntax, from }); const errs = r.diagnostics.filter((d) => d.severity === 'error');
  if (!r.ok && r.syntax.some((d) => d.severity === 'error')) { console.error('✖ syntax errors: not rewritten'); process.exit(1); }
  if (errs.length && from !== syntax) console.error(`⚠ migrating from ${from}: ${errs.length} source violation(s) were normalised (${[...new Set(errs.map((d) => d.code))].join(', ')})`);
  console.error(from === syntax ? `format (${syntax})` : `migrate ${from} → ${syntax}`);
  if (rest.includes('--check')) { console.log(r.text === src ? '✔ formatted' : `✖ ${file} is not formatted`); process.exit(r.text === src ? 0 : 1); }
  if (rest.includes('--write')) { if (r.text !== src) writeFileSync(file, r.text); process.exit(0); }
  process.stdout.write(r.text);
} else {
  const r = check(src, syntax);
  if (rest.includes('--json')) console.log(JSON.stringify({ ok: r.ok, syntax: r.syntax, profile: r.profile.map(({ code, severity, range, semanticId, suggestion, candidates, replacement }) => ({ code, severity, range, semanticId, suggestion, candidates, replacement })), production: r.production.map(({ code, severity, message, span }) => ({ code, severity, message, span })) }));
  else { for (const d of r.profile) console.log(`${d.span.start.line}:${d.span.start.col} ${d.severity} ${d.code} ${d.message}`); for (const d of r.production) console.log(`${d.span.start.line}:${d.span.start.col} ${d.severity} ${d.code} ${d.message}`); console.log(r.ok ? '✔ ok' : '✖ problems found'); }
  process.exit(r.ok ? 0 : 1);
}
