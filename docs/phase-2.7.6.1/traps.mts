/** Phase 2.7.6.1 — do the OBSERVED-FAILURE shapes (traps of the lab: challenges M01–M13, scenarios S/H, suite R) still fail on the current toolchain, and loudly or silently?
 *  Read-only: the fixtures are imported, never edited. Note: the T02 trap fixtures were rewritten in 2.7.5.1.1 (w/h now accepted), so T02 is also replayed from its ORIGINAL shape.
 *  Output: docs/phase-2.7.6.1/data/traps.json */
import { writeFileSync } from 'node:fs';
import { createHost } from '@nextmd/host';
import { CHALLENGES, runChallenge } from '../../benchmarks/ai-harness/lab/challenges.ts';
import { SCENARIOS } from '../../benchmarks/ai-harness/lab/scenarios.ts';
import { gradeProfile } from '../../benchmarks/ai-harness/lab/profile-grade.ts';
import { SUITE } from '../../benchmarks/ai-harness/lab/suite275.ts';
import { buildReport, applyFixes } from '../../packages/cli/src/repair.ts';

const diag = (source: string) => { const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never); inst.runtime.setSurface({ width: 1200 }); const n = [...inst.diagnostics, ...inst.runtime.render().diagnostics].filter((x: any) => x.severity !== 'info'); inst.runtime.destroy?.(); return n; };
const rows: any[] = [];
const rec = (set: string, id: string, cls: string, src: string, failed: boolean, why: string | null) => {
  const d = diag(src); const first = d.find((x: any) => x.severity === 'error') ?? d[0]; let fixedByFixSafe = false; try { const r = buildReport(src); const fx = applyFixes(src, r, { safeOnly: true }); fixedByFixSafe = fx.applied.length > 0 && diag(fx.text).length === 0; } catch { /* no report */ }
  rows.push({ set, id, class: cls, stillFails: failed, why, loud: d.length > 0, diagnostics: d.slice(0, 3).map((x: any) => `${x.severity}:${x.code}`), firstMessage: first ? String(first.message).slice(0, 130) : null, firstHint: first?.hint ? String(first.hint).slice(0, 130) : null, fixSafeRepairs: fixedByFixSafe });
};
for (const c of CHALLENGES) { const r = runChallenge(c, c.trap); rec('challenges', c.id, (c as any).trapClass ?? c.concept, c.trap, !r.clean, r.predicate ?? (r.errorsFree ? null : 'diagnostics')); }
for (const s of [...SCENARIOS, ...SUITE] as any[]) for (const t of s.traps) { const g = gradeProfile(t.src, 'canonical', s); rec(s.id.startsWith('R') ? 'suite275' : 'dual-scenarios', s.id, t.class, t.src, !g.clean, g.failure); }
writeFileSync('docs/phase-2.7.6.1/data/traps.json', JSON.stringify({ generatedBy: 'docs/phase-2.7.6.1/traps.mts', rows }, null, 1));
for (const r of rows) console.log(r.set.padEnd(15), r.id.padEnd(4), String(r.stillFails).padEnd(6), r.loud ? 'LOUD  ' : 'SILENT', String(r.fixSafeRepairs).padEnd(5), r.class.slice(0, 48));
process.exit(0);
