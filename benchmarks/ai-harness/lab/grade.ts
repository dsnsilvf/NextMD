/** Phase 2.7.4.1 — multi-metric grading. Replaces the single "clean" boolean with separable measurements.
 *  The validator and the language are NOT altered here: this only classifies what they already report.
 *  Metrics (see docs/relatorio-fase-2.7.4.1.md §3):
 *    1 syntaxValid      no error with phase "syntax"           2 semanticValid  no error in later phases
 *    3 noWarnings       zero warnings                          4 executes       the runtime rendered without throwing
 *    5 requirementsMet  every required text present in the static render (split: absent from source vs hidden by state)
 *    6 functional/7 visual are NOT measurable offline: reported as null, never guessed. */
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { createElement } from 'react';
import { collectDiagnostics } from '../diagnostics';
import { renderToStaticMarkup } from 'react-dom/server';

/** Impact class of a warning code. "property-ignored"/"value-ignored" mean the author's intent is dropped at render (verified for the common cases by
 *  docs/phase-2.7.4.1/data/probes.json: bg on a shape falls back to the default fill; a string `points` renders an empty polygon; `color` on @text is lost).
 *  Per-instance effect is NOT computed — a class is a property of the code, not of the occurrence. */
export const WARNING_CLASS: Record<string, 'property-ignored' | 'value-ignored' | 'structural' | 'other'> = {
  'unknown-prop': 'property-ignored', 'bad-prop': 'value-ignored', 'bad-style-value': 'value-ignored', 'bad-token': 'value-ignored',
  'invalid-child': 'structural', 'invalid-value': 'value-ignored',
};
export interface Diag { severity: string; code: string; message: string; hint?: string; phase?: string; line: number | null; src?: string }
export interface Grade {
  extracted: boolean; fences: number;
  syntaxValid: boolean; semanticValid: boolean; noWarnings: boolean; executes: boolean;
  syntaxErrors: Diag[]; semanticErrors: Diag[]; warnings: Diag[]; warningClasses: Record<string, number>;
  requirementsMet: boolean; missingAbsentFromSource: string[]; missingHiddenByState: string[];
  functional: null; visual: null;
  /** Legacy strict criterion used by 2.7.1–2.7.4 (errors=0 && warnings=0 && texts present), kept for comparability. */
  legacyClean: boolean;
  components: Record<string, number>;
}
export function extract(answer: string): { doc: string; fences: number; extracted: boolean } {
  const re = /```[\w.-]*\n([\s\S]*?)```/g; const all = [...answer.matchAll(re)].map((m) => m[1]!);
  return all.length ? { doc: all[0]!.trim() + '\n', fences: all.length, extracted: true } : { doc: answer.trim() + '\n', fences: 0, extracted: false };
}
export function grade(source: string, requiredText: string[], env = '', ex = { fences: 1, extracted: true }): Grade {
  const full = env ? `${env}\n${source}` : source; const lines = full.split('\n');
  let diags: Diag[] = [], html = '', executes = true;
  try {
    const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source: full } as never); inst.runtime.setSurface({ width: 1200 });
    diags = collectDiagnostics(inst).filter((d) => d.severity !== 'info').map((d: any) => ({ severity: d.severity, code: d.code, message: d.message, hint: d.hint, phase: d.phase, line: d.span?.start?.line ?? null, src: lines[(d.span?.start?.line ?? 1) - 1]?.trim().slice(0, 160) }));
    html = renderToStaticMarkup(createElement(NextMDView, { runtime: inst.runtime }));
  } catch { executes = false; }
  const errors = diags.filter((d) => d.severity === 'error'), warnings = diags.filter((d) => d.severity === 'warning');
  const missing = requiredText.filter((t) => !html.includes(t));
  const warningClasses: Record<string, number> = {}; for (const w of warnings) { const c = WARNING_CLASS[w.code] ?? 'other'; warningClasses[c] = (warningClasses[c] ?? 0) + 1; }
  const components: Record<string, number> = {}; for (const m of source.matchAll(/@([A-Za-z][\w.]*)/g)) components[m[1]!] = (components[m[1]!] ?? 0) + 1;
  return {
    ...ex, syntaxValid: !errors.some((d) => d.phase === 'syntax'), semanticValid: !errors.some((d) => d.phase !== 'syntax'), noWarnings: warnings.length === 0, executes,
    syntaxErrors: errors.filter((d) => d.phase === 'syntax'), semanticErrors: errors.filter((d) => d.phase !== 'syntax'), warnings, warningClasses,
    requirementsMet: missing.length === 0,
    missingAbsentFromSource: missing.filter((t) => !source.includes(t)), missingHiddenByState: missing.filter((t) => source.includes(t)),
    functional: null, visual: null, legacyClean: errors.length === 0 && warnings.length === 0 && missing.length === 0 && executes, components,
  };
}
