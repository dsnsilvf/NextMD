/** Phase 2.7.6.1 — deterministic replay of every STORED first-pass generation against the CURRENT toolchain. No model is called; no production file is touched.
 *  Inputs (read-only): benchmarks/ai-harness/results/{run-1796474812829.json, dual/*, suite275/s275-1}, docs/phase-2.7.4.1/data/{raw-diagnostics,taxonomy}.json
 *  Output: docs/phase-2.7.6.1/data/replay.json   Usage: npx tsx docs/phase-2.7.6.1/replay.mts */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHost } from '@nextmd/host';
import { checkNextMD, scenarios } from '../../benchmarks/ai-harness/run.ts';
import { SCENARIOS } from '../../benchmarks/ai-harness/lab/scenarios.ts';
import { SUITE } from '../../benchmarks/ai-harness/lab/suite275.ts';
import { gradeProfile } from '../../benchmarks/ai-harness/lab/profile-grade.ts';

const R = 'benchmarks/ai-harness/results';
const j = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
const diag = (source: string) => { const lines = source.split('\n'); const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never); inst.runtime.setSurface({ width: 1200 });
  const out = [...inst.diagnostics, ...inst.runtime.render().diagnostics].filter((x) => x.severity !== 'info').map((x: any) => ({ severity: x.severity as string, code: x.code as string, message: x.message as string, hint: x.hint as string | undefined, line: (x.span?.start?.line ?? null) as number | null, src: lines[(x.span?.start?.line ?? 1) - 1]?.trim().slice(0, 140) }));
  inst.runtime.destroy?.(); return out; };

// ---------- 2.7.3 (50 first-pass documents; the only round with every document preserved before 2.7.4.2) ----------
const run73 = j(`${R}/run-1796474812829.json`); const sc = Object.fromEntries(scenarios().map((s: any) => [s.id, s]));
const tax: Record<string, string[]> = Object.fromEntries(j('docs/phase-2.7.4.1/data/taxonomy.json').cells.map((c: any) => [c.cell, c.tags]));
const old = j('docs/phase-2.7.4.1/data/raw-diagnostics.json'); const oldBy = Object.fromEntries(old.map((r: any) => [`${r.scenario}#${r.sample}`, r]));
const d73 = run73.cells.filter((c: any) => c.tech === 'nextmd').map((c: any) => {
  const doc: string = c.outputs[0], req: string[] = sc[c.scenario].requiredText; const now = diag(doc), miss = checkNextMD(doc, req).missing; const k = `${c.scenario}#${c.sample}`, o = oldBy[k];
  return { cell: k, scenario: c.scenario, thenClean: c.firstTryPass === true, then2741: o ? o.res[0].diags.map((d: any) => `${d.severity}:${d.code}`) : null, nowDiags: now, nowMissing: miss, nowErrors: now.filter((d) => d.severity === 'error').length, nowWarnings: now.filter((d) => d.severity === 'warning').length,
    nowClean: now.length === 0 && miss.length === 0, tags: tax[k] ?? [], doc };
});

// ---------- 2.7.4.2 (dual-syntax) and 2.7.5 Stage 1 (suite) : every round-0 file ----------
const scen = Object.fromEntries([...SCENARIOS, ...SUITE].map((s: any) => [s.id, s]));
const syntaxOf = (m: any, cfg: string) => m.configs.find((c: any) => c.name === cfg)?.syntax ?? 'canonical';
const rows: any[] = [];
for (const [ds, dir] of [['2.7.4.2/s1', 'dual/dual-s1'], ['2.7.4.2/s2', 'dual/dual-s2'], ['2.7.4.2/s3', 'dual/dual-s3'], ['2.7.5/s1', 'suite275/s275-1']] as const) {
  const m = j(`${R}/${dir}/manifest.json`);
  for (const cfg of readdirSync(`${R}/${dir}`, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)) for (const cell of readdirSync(`${R}/${dir}/${cfg}`)) {
    const f = `${R}/${dir}/${cfg}/${cell}/round-0.json`; if (!existsSync(f)) continue; const d = j(f); const syn = syntaxOf(m, cfg); const s = scen[d.task]; if (!s) continue;
    const now = gradeProfile(d.doc, syn, s); const raw = syn === 'canonical' ? diag(d.doc) : diag(now.canonical ?? d.doc);
    rows.push({ dataset: ds, config: cfg, syntax: syn, task: d.task, sample: d.sample, prompt_chars: d.prompt.length, thenClean: !!d.grade.clean, thenLenient: !!d.grade.taskSatisfiedLenient, thenFailure: d.grade.failure, thenCategories: d.grade.categories,
      nowClean: now.clean, nowLenient: now.taskSatisfiedLenient, nowFailure: now.failure, nowCategories: now.categories, nowDiags: raw.map((x) => `${x.severity}:${x.code}`), doc: d.doc });
  }
}
writeFileSync('docs/phase-2.7.6.1/data/replay.json', JSON.stringify({ generatedBy: 'docs/phase-2.7.6.1/replay.mts', note: 'stored first-pass generations replayed on the CURRENT toolchain; no model call', d73, rows }, null, 1));
const pct = (a: number, b: number) => `${a}/${b} (${Math.round((100 * a) / b)}%)`;
console.log('2.7.3 first-pass clean: then', pct(d73.filter((r: any) => r.thenClean).length, d73.length), '| now', pct(d73.filter((r: any) => r.nowClean).length, d73.length), '| error-free now', pct(d73.filter((r: any) => !r.nowErrors).length, d73.length));
const by: Record<string, any[]> = {}; for (const r of rows) (by[`${r.dataset} ${r.config}`] ??= []).push(r);
for (const [k, v] of Object.entries(by)) console.log(k.padEnd(30), 'then', pct(v.filter((r) => r.thenClean).length, v.length), '| now', pct(v.filter((r) => r.nowClean).length, v.length));
process.exit(0);
