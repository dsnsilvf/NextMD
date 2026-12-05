/** Re-grade the 50 preserved 2.7.3 NextMD generations with the multi-metric grader (offline). */
import { readFileSync, writeFileSync } from 'node:fs';
import { grade } from '../lab/grade.ts';
import { scenarios } from '../run.ts';
const d = JSON.parse(readFileSync('benchmarks/ai-harness/results/run-1796474812829.json', 'utf8'));
const sc = Object.fromEntries(scenarios().map((s) => [s.id, s]));
const rows = d.cells.filter((c: any) => c.tech === 'nextmd').map((c: any) => ({ scenario: c.scenario, sample: c.sample, rounds: c.outputs.length, first: grade(c.outputs[0], sc[c.scenario].requiredText), final: grade(c.outputs.at(-1), sc[c.scenario].requiredText) }));
writeFileSync('docs/phase-2.7.4.1/data/multi-metric.json', JSON.stringify(rows, null, 1));
const n = rows.length, f = (k: (r: any) => boolean) => rows.filter(k).length;
const T: Record<string, number> = { 'n': n, 'legacy clean (first)': f((r) => r.first.legacyClean), 'syntax valid (first)': f((r) => r.first.syntaxValid), 'semantic valid (first)': f((r) => r.first.semanticValid), 'no errors at all (first)': f((r) => r.first.syntaxValid && r.first.semanticValid), 'no warnings (first)': f((r) => r.first.noWarnings), 'requirements met (first)': f((r) => r.first.requirementsMet),
  'no errors, only warnings (first)': f((r) => r.first.syntaxValid && r.first.semanticValid && !r.first.noWarnings), 'no errors/warnings, text missing only (first)': f((r) => r.first.syntaxValid && r.first.semanticValid && r.first.noWarnings && !r.first.requirementsMet),
  'missing text hidden by state, not absent (first)': f((r) => r.first.missingHiddenByState.length > 0), 'missing text absent from source (first)': f((r) => r.first.missingAbsentFromSource.length > 0),
  'legacy clean (final)': f((r) => r.final.legacyClean), 'no errors (final)': f((r) => r.final.syntaxValid && r.final.semanticValid) };
console.log(T);
