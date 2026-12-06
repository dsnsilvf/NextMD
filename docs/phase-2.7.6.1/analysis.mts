/** Phase 2.7.6.1 — descriptive statistics over the stored first-pass documents + what the current mechanical repair (`fix --safe`) does to them. Offline, read-only.
 *  Output: docs/phase-2.7.6.1/data/analysis.json   Usage: npx tsx docs/phase-2.7.6.1/analysis.mts */
import { readFileSync, writeFileSync } from 'node:fs';
import { buildReport, applyFixes } from '../../packages/cli/src/repair.ts';
import { checkNextMD, scenarios } from '../../benchmarks/ai-harness/run.ts';
import { createHost } from '@nextmd/host';
const diagN = (source: string) => { const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never); inst.runtime.setSurface({ width: 1200 }); const n = [...inst.diagnostics, ...inst.runtime.render().diagnostics].filter((x: any) => x.severity !== 'info'); inst.runtime.destroy?.(); return n; };

const rep = JSON.parse(readFileSync('docs/phase-2.7.6.1/data/replay.json', 'utf8')); const d73 = rep.d73 as any[];
const sc = Object.fromEntries(scenarios().map((s: any) => [s.id, s]));
const wilson = (k: number, n: number) => { const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt((p * (1 - p) + z * z / (4 * n)) / n); return [Math.round(100 * (c - m) / d), Math.round(100 * (c + m) / d)]; };
// 1. fix --safe on every failing 2.7.3 doc (and the failing later docs)
const out: any[] = [];
for (const r of d73.filter((x) => !x.nowClean)) {
  const report = buildReport(r.doc); const fx = applyFixes(r.doc, report, { safeOnly: true }); const after0 = checkNextMD(fx.text, sc[r.scenario].requiredText), dn = diagN(fx.text); const after = { ok: dn.length === 0 && after0.missing.length === 0, missing: after0.missing, errors: dn.filter((x: any) => x.severity === 'error') };
  out.push({ cell: r.cell, applied: fx.applied.length, errorsBefore: report.counts.error, warningsBefore: report.counts.warning, ok: after.ok, missing: after.missing, errorsAfter: after.errors.length });
}
const fixSummary = { failing: out.length, anyFixApplied: out.filter((x) => x.applied > 0).length, becameClean: out.filter((x) => x.ok).length, cells: out };
// 2. diagnostics: share carrying a hint, by code (failing docs, current toolchain)
const byCode: Record<string, { n: number; withHint: number }> = {};
for (const r of d73) for (const q of r.nowDiags) { const b = (byCode[q.code] ??= { n: 0, withHint: 0 }); b.n++; if (q.hint) b.withHint++; }
// 3. size vs failure
const sizeOf = (doc: string) => ({ lines: doc.split('\n').length, comps: new Set([...doc.matchAll(/@([A-Za-z][\w.]*)/g)].map((m) => m[1])).size, calls: [...doc.matchAll(/@[A-Za-z]/g)].length });
const rows = d73.map((r) => ({ ...sizeOf(r.doc), clean: r.nowClean, scenario: r.scenario }));
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const stat = (f: (x: any) => boolean) => { const g = rows.filter(f); return { n: g.length, medianLines: med(g.map((x) => x.lines)), medianComponents: med(g.map((x) => x.comps)), medianCalls: med(g.map((x) => x.calls)) }; };
const bySc: Record<string, { n: number; clean: number; medianCalls: number }> = {}; for (const s of [...new Set(rows.map((r) => r.scenario))]) { const g = rows.filter((r) => r.scenario === s); bySc[s as string] = { n: g.length, clean: g.filter((x) => x.clean).length, medianCalls: med(g.map((x) => x.calls)) }; }
// 4. independent causes per failing cell (taxonomy tags of 2.7.4.1), excluding cascade and benchmark-only
const tags = d73.filter((r) => r.tags.length).map((r) => ({ cell: r.cell, n: r.tags.filter((t: string) => !t.startsWith('T13') && !t.startsWith('(cascade)')).length, benchmarkOnly: r.tags.every((t: string) => t.startsWith('T13')) }));
const dist: Record<number, number> = {}; for (const t of tags) dist[t.n] = (dist[t.n] ?? 0) + 1;
// 5. wilson for the headline rates
const k = d73.filter((r) => r.nowClean).length, n = d73.length;
const res = { fixSafe: fixSummary, hintShareByCode: byCode, size: { clean: stat((x) => x.clean), failing: stat((x) => !x.clean) }, byScenario: bySc, causesPerFailingCell: dist, wilson2_7_3: { k, n, ci95: wilson(k, n) } };
writeFileSync('docs/phase-2.7.6.1/data/analysis.json', JSON.stringify(res, null, 1));
console.log(JSON.stringify({ fix: { failing: fixSummary.failing, anyFixApplied: fixSummary.anyFixApplied, becameClean: fixSummary.becameClean }, hint: byCode, size: res.size, byScenario: bySc, dist, wilson: res.wilson2_7_3 }, null, 1));
process.exit(0);
