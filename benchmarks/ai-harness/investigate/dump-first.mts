/** Phase 2.7.4.1 — offline re-validation of the preserved raw 2.7.3 generations (NO model calls).
 *  For each NextMD cell: first-round and last-round documents -> full diagnostics (code, severity, line, message, hint) + missing text.
 *  Output: docs/phase-2.7.4.1/data/raw-diagnostics.json */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHost } from '@nextmd/host';
import { checkNextMD, scenarios } from '../run.ts';
const d = JSON.parse(readFileSync('benchmarks/ai-harness/results/run-1796474812829.json', 'utf8'));
const sc = Object.fromEntries(scenarios().map((s) => [s.id, s]));
const diag = (source: string) => { const lines = source.split('\n'); const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never); inst.runtime.setSurface({ width: 1200 });
  return [...inst.diagnostics, ...inst.runtime.render().diagnostics].filter((x) => x.severity !== 'info').map((x: any) => ({ severity: x.severity, code: x.code, message: x.message, hint: x.hint, phase: x.phase, line: x.span?.start?.line ?? null, src: lines[(x.span?.start?.line ?? 1) - 1]?.trim().slice(0, 160) })); };
const rows: any[] = [];
for (const c of d.cells.filter((x: any) => x.tech === 'nextmd')) {
  const res = c.outputs.map((o: string) => ({ doc: o, diags: diag(o), missing: checkNextMD(o, sc[c.scenario].requiredText).missing }));
  rows.push({ scenario: c.scenario, sample: c.sample, firstTryClean: res[0].diags.length === 0 && res[0].missing.length === 0, rounds: res.length, res });
}
mkdirSync('docs/phase-2.7.4.1/data', { recursive: true });
writeFileSync('docs/phase-2.7.4.1/data/raw-diagnostics.json', JSON.stringify(rows, null, 1));
console.log(rows.filter((r) => r.firstTryClean).length, '/', rows.length, 'clean first try (revalidated)');
