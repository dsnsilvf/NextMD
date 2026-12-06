/** Phase 2.7.5 (D) — structured diagnostics and the localized repair protocol.
 *  `buildReport` turns compiler diagnostics into machine-readable records (range, component, property, suggestion, candidate fixes) bound to a content hash.
 *  `applyFixes` applies ONLY safe, non-overlapping edits and refuses a stale report (the source changed since the report was made) or any edit that makes the document worse. */
import { createHash } from 'node:crypto';
import type { Diagnostic } from '@nextmd/core';
import { dedupeDiagnostics } from '@nextmd/core';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';

export interface Range { start: { line: number; col: number }; end: { line: number; col: number } }
export interface Edit { range: Range; text: string }
export interface Fix { description: string; safe: boolean; edits: Edit[] }
export interface StructuredDiagnostic {
  id: string; code: string; severity: 'error' | 'warning' | 'info'; phase: string; message: string; hint?: string; range: Range;
  component?: string; property?: string; expected?: string; suggestion?: string; cascade?: boolean; fixes: Fix[];
}
export interface Report { version: 1; contentHash: string; ok: boolean; counts: { error: number; warning: number; info: number; cascaded: number }; diagnostics: StructuredDiagnostic[] }

export const hashOf = (s: string): string => createHash('sha256').update(s).digest('hex').slice(0, 16);
const lineStarts = (s: string): number[] => { const a = [0]; for (let i = 0; i < s.length; i++) if (s[i] === '\n') a.push(i + 1); return a; };
const offsetOf = (ls: number[], p: { line: number; col: number }): number => (ls[p.line - 1] ?? 0) + p.col - 1;

export function diagnose(source: string): Diagnostic[] {
  const registry = createDefaultRegistry();
  const compiled = compile(source, registry, { mode: 'tolerant' });
  const rt = createRuntime(compiled.document, registry, { mode: 'tolerant' });
  return dedupeDiagnostics([...compiled.diagnostics, ...rt.render().diagnostics]);
}

function enrich(d: Diagnostic, source: string, ls: number[]): StructuredDiagnostic {
  const range: Range = { start: d.span.start, end: d.span.end };
  const out: StructuredDiagnostic = { id: `${d.code}@${d.span.start.line}:${d.span.start.col}`, code: d.code, severity: d.severity, phase: d.phase, message: d.message, hint: d.hint, range, fixes: [] };
  const comp = /^@(\w[\w.]*) has no property "([^"]+)"/.exec(d.message); if (comp) { out.component = comp[1]; out.property = comp[2]; }
  const q = /^"([^"]+)" (?:of @(\w+) )?(?:is a number|is true\/false)/.exec(d.message); if (q) out.property = q[1];
  const dym = d.hint ? /Did you mean "([^"]+)"\?/.exec(d.hint) : null; if (dym) out.suggestion = dym[1];
  const sp = /^([A-Za-z]+): /.exec(d.message); if (sp && d.code === 'bad-style-value') out.property = sp[1];
  const must = /must be one of: (.+)$/.exec(d.message); if (must) out.expected = must[1];
  const s0 = offsetOf(ls, d.span.start), s1 = offsetOf(ls, d.span.end), text = source.slice(s0, s1);
  if (d.code === 'quoted-scalar') {
    const m = /^"(-?(?:\d+\.?\d*|\.\d+)|true|false)"$/.exec(text.trim());
    if (m) out.fixes.push({ description: `write ${m[1]} without quotes`, safe: true, edits: [{ range, text: String(m[1]) }] });
  } else if (d.code === 'unknown-prop' && out.suggestion && out.property && text.startsWith(out.property)) {
    const nameEnd = { line: d.span.start.line, col: d.span.start.col + out.property.length };
    out.fixes.push({ description: `rename "${out.property}" to "${out.suggestion}"`, safe: true, edits: [{ range: { start: d.span.start, end: nameEnd }, text: out.suggestion }] });
  } else if ((d.code === 'invalid-value' || d.code === 'bad-style-value') && out.suggestion) {
    const quoted = /^"[^"]*"$/.test(text);
    out.fixes.push({ description: `use "${out.suggestion}"`, safe: true, edits: [{ range, text: quoted ? JSON.stringify(out.suggestion) : out.suggestion }] });
  } else if (d.code === 'breakpoint-mobile-first') out.fixes.push({ description: d.hint ?? 'reverse the breakpoint ladder', safe: false, edits: [] });
  return out;
}

export function buildReport(source: string): Report {
  const ls = lineStarts(source), diags = diagnose(source).map((d) => enrich(d, source, ls));
  // Cascade reduction: after a syntax error the later phases describe the damage, not the cause — keep them but mark them.
  const firstSyntax = diags.find((d) => d.severity === 'error' && d.phase === 'syntax');
  if (firstSyntax) for (const d of diags) if (d.phase !== 'syntax') d.cascade = true;
  const root = diags.filter((d) => !d.cascade);
  const counts = { error: root.filter((d) => d.severity === 'error').length, warning: root.filter((d) => d.severity === 'warning').length, info: root.filter((d) => d.severity === 'info').length, cascaded: diags.length - root.length };
  return { version: 1, contentHash: hashOf(source), ok: counts.error === 0, counts, diagnostics: diags };
}

export class StaleReportError extends Error { constructor(public expected: string, public actual: string) { super(`stale report: the source changed (expected ${expected}, found ${actual})`); } }
export interface FixResult { text: string; applied: string[]; skipped: { id: string; reason: string }[]; reverted: boolean }

/** Applies safe fixes of `report` to `source`. Non-overlapping, applied back to front; if the result has MORE errors than before it is discarded (`reverted`). */
export function applyFixes(source: string, report: Report, o: { safeOnly?: boolean } = {}): FixResult {
  const actual = hashOf(source); if (actual !== report.contentHash) throw new StaleReportError(report.contentHash, actual);
  const ls = lineStarts(source); const picked: { id: string; s: number; e: number; text: string }[] = []; const skipped: FixResult['skipped'] = [];
  for (const d of report.diagnostics) {
    if (d.cascade) continue;
    for (const f of d.fixes) {
      if (!f.edits.length) { skipped.push({ id: d.id, reason: 'no mechanical edit' }); continue; }
      if (o.safeOnly !== false && !f.safe) { skipped.push({ id: d.id, reason: 'not safe' }); continue; }
      const es = f.edits.map((e) => ({ id: d.id, s: offsetOf(ls, e.range.start), e: offsetOf(ls, e.range.end), text: e.text }));
      if (es.some((e) => picked.some((p) => e.s < p.e && p.s < e.e))) { skipped.push({ id: d.id, reason: 'overlaps another fix' }); continue; }
      picked.push(...es);
    }
  }
  picked.sort((a, b) => b.s - a.s);
  let text = source; for (const p of picked) text = text.slice(0, p.s) + p.text + text.slice(p.e);
  const before = report.counts.error, after = buildReport(text).counts.error;
  if (after > before) return { text: source, applied: [], skipped: [...skipped, ...picked.map((p) => ({ id: p.id, reason: 'made the document worse; reverted' }))], reverted: true };
  return { text, applied: picked.map((p) => p.id), skipped, reverted: false };
}
