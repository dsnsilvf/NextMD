/** Phase 2.7.5 — Stage 0 (offline, zero model calls). Deterministic evidence for the benchmark methodology:
 *   1. reference sizes (tokens) of baseline A vs the generated 2.7.5 reference,
 *   2. replay of the 2.7.4.2 recorded model outputs (real answers, canonical syntax) through the 2.7.5 toolchain: what changed, what is still silent,
 *   3. trap detection: does the toolchain say anything about each known failure shape (diagnostic) and can `fix --safe` repair it,
 *   4. repair-prompt size: raw diagnostics vs structured (what a repair round costs the model).
 *  `npx tsx benchmarks/ai-harness/lab/offline275.ts` writes docs/phase-2.7.5/data/offline-stage0.json. */
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { countTokens } from '@nextmd/tokens';
import { applyFixes, buildReport } from '@nextmd/cli';
import { SCENARIOS } from './scenarios.ts';
import { SUITE } from './suite275.ts';
import { gradeProfile } from './profile-grade.ts';
import { repairPrompt } from './runner.ts';

const ROOT = join(import.meta.dirname, '../../..'), RES = join(import.meta.dirname, '../results/dual');
const rd = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const ALL = [...SCENARIOS, ...SUITE.filter((s) => !['R4', 'R5'].includes(s.id))];
const scen = (id: string) => ALL.find((s) => s.id === id)!;
const nonInfo = (doc: string) => buildReport(doc).diagnostics.filter((d) => d.severity !== 'info' && !d.cascade);

// 1. reference sizes
const refA = rd('docs/phase-2.7.4.2/references/A-current.txt'), refNew = rd('docs/phase-2.7.5/generated/ai-reference.txt');
const refs = { A_baseline: countTokens(refA), generated_2_7_5: countTokens(refNew) };

// 2. replay of recorded answers (canonical syntax = configuration A-current of every stage)
const rows: any[] = [];
for (const run of readdirSync(RES)) { const dir = join(RES, run, 'A-current'); if (!existsSync(dir)) continue;
  for (const cell of readdirSync(dir)) for (const f of readdirSync(join(dir, cell)).filter((x) => /^round-0\.json$/.test(x))) {
    const r = JSON.parse(readFileSync(join(dir, cell, f), 'utf8')); const s = scen(r.task); if (!s) continue;
    const old = r.grade; const g: any = gradeProfile(r.doc, 'canonical', s); const diags = nonInfo(r.doc);
    const fx = applyFixes(r.doc, buildReport(r.doc)); const g2: any = fx.applied.length ? gradeProfile(fx.text, 'canonical', s) : g;
    rows.push({ run, task: r.task, sample: r.sample, was: { taskSatisfied: old.taskSatisfied, silentFailure: old.silentFailure, clean: old.clean }, now: { taskSatisfied: g.taskSatisfied, silentFailure: g.silentFailure, clean: g.clean, diagnostics: diags.map((d) => d.code) }, safeFixes: fx.applied.length, afterSafeFix: { taskSatisfied: g2.taskSatisfied, clean: g2.clean } });
  } }
const sum = (f: (r: any) => boolean) => rows.filter(f).length;
const replay = { documents: rows.length, passedBefore: sum((r) => r.was.taskSatisfied), passedNow: sum((r) => r.now.taskSatisfied), passedAfterSafeFix: sum((r) => r.afterSafeFix.taskSatisfied),
  failedBefore: sum((r) => !r.was.taskSatisfied), silentFailuresBefore: sum((r) => r.was.silentFailure), silentFailuresNow: sum((r) => r.now.silentFailure),
  failuresNowWithDiagnostic: sum((r) => !r.now.taskSatisfied && r.now.diagnostics.length > 0), flipped: rows.filter((r) => !r.was.taskSatisfied && r.now.taskSatisfied).map((r) => `${r.run}/${r.task}#${r.sample}`),
  regressed: rows.filter((r) => r.was.taskSatisfied && !r.now.taskSatisfied).map((r) => `${r.run}/${r.task}#${r.sample}`), rows };

// 3. trap detection
const traps = ALL.flatMap((s) => s.traps.map((t) => { const g: any = gradeProfile(t.src, 'canonical', s); const d = nonInfo(t.src); const fx = applyFixes(t.src, buildReport(t.src)); const g2: any = fx.applied.length ? gradeProfile(fx.text, 'canonical', s) : g;
  return { scenario: s.id, class: t.class, failsCheck: !g.taskSatisfied, diagnostics: d.map((x) => x.code), silent: !g.taskSatisfied && d.length === 0, safeFixes: fx.applied.length, passesAfterSafeFix: g2.taskSatisfied }; }));
const trapSummary = { traps: traps.length, failCheck: traps.filter((t) => t.failsCheck).length, withDiagnostic: traps.filter((t) => t.diagnostics.length).length, silent: traps.filter((t) => t.silent).length, repairedBySafeFix: traps.filter((t) => t.passesAfterSafeFix).length, rows: traps };

// 4. repair prompt size: raw diagnostics (baseline) vs structured agent lines (2.7.5)
const probe = ALL.flatMap((s) => s.traps.map((t) => ({ s, t }))).map(({ s, t }) => { const g: any = gradeProfile(t.src, 'canonical', s); const base = repairPrompt('', t.src, { syntaxErrors: [], semanticErrors: [], warnings: [], missingAbsentFromSource: [], missingHiddenByState: [] } as never);
  const structured = JSON.stringify(buildReport(t.src).diagnostics.filter((d) => !d.cascade).map((d) => ({ at: `${d.range.start.line}:${d.range.start.col}`, code: d.code, message: d.message, suggestion: d.suggestion, fix: d.fixes[0]?.description })));
  return { scenario: s.id, rawDiagnosticChars: g.diagnosticChars, structuredChars: structured.length, baselineRepairTemplateTokens: countTokens(base).o200k }; });

const out = { generatedBy: 'benchmarks/ai-harness/lab/offline275.ts', modelCalls: 0, refs, replay, trapSummary, repairPromptSizes: probe };
writeFileSync(join(ROOT, 'docs/phase-2.7.5/data/offline-stage0.json'), JSON.stringify(out, null, 1) + '\n');
console.log(JSON.stringify({ refs, replay: { ...replay, rows: undefined }, trapSummary: { ...trapSummary, rows: undefined } }, null, 1));
