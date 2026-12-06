import type { Diagnostic } from '@nextmd/core';
import { parse, type ParseOptions } from './parser';
import { printDocument, type FormatStyle } from './print';

export interface FormatResult { text: string; diagnostics: Diagnostic[]; /** false when the source has syntax errors: the text is returned unchanged */ ok: boolean }
/**
 * Official formatter: canonical layout (two-space indentation, one component per line, blocks always expanded), idempotent, keeps strings,
 * Markdown, code fences, `//` comments (each one moves to its own line, before the item that follows it) and single blank lines between items.
 * Sources with syntax errors are never rewritten: the formatter returns them unchanged together with the diagnostics.
 */
export function formatSource(source: string, options: Pick<ParseOptions, 'limits'> & { style?: FormatStyle } = {}): FormatResult {
  const r = parse(source, { limits: options.limits, comments: true });
  if (r.diagnostics.some((d) => d.severity === 'error')) return { text: source, diagnostics: r.diagnostics, ok: false };
  const text = printDocument(r.document, { text: source, ext: r.extents!, comments: r.comments ?? [], next: 0 }, options.style);
  return { text, diagnostics: r.diagnostics, ok: true };
}
