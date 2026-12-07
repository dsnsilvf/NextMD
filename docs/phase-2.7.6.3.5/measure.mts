/** Phase 2.7.6.3.5 — requirement verification over STORED generations (offline, no model). Output: docs/phase-2.7.6.3.5/data/measure.json */
import { readFileSync, writeFileSync } from 'node:fs';
import { verifyRequirements } from '../../benchmarks/ai-harness/requirements'; import { checkNextMD, warningsOf, scenarios } from '../../benchmarks/ai-harness/run';
const req: Record<string, string[]> = Object.fromEntries(scenarios().map((s: any) => [s.id, s.requiredText]));
const rows: any[] = []; const byScn: Record<string, any> = {}; const unmetCount: Record<string, number> = {};
for (const f of ['benchmarks/ai-harness/results/run-1796474812829.json', 'benchmarks/ai-harness/results/run-1796471125898.json']) { let run: any; try { run = JSON.parse(readFileSync(f, 'utf8')); } catch { continue; }
  for (const c of run.cells.filter((x: any) => (x.tech ?? 'nextmd') === 'nextmd')) { const doc = c.outputs[0]; const chk = checkNextMD(doc, req[c.scenario] ?? []); const w = warningsOf(doc).length; const clean = chk.ok && w === 0; const rq = verifyRequirements(c.scenario, doc);
    rows.push({ file: f.split('/').pop(), scenario: c.scenario, sample: c.sample, storedFirstTryPass: c.firstTryPass, cleanNow: clean, requirements: `${rq.met}/${rq.total}`, unmet: rq.unmet, silentFailure: clean && rq.unmet.length > 0 });
    const b = (byScn[c.scenario] ??= { docs: 0, clean: 0, allReqMet: 0, silent: 0 }); b.docs++; if (clean) b.clean++; if (!rq.unmet.length) b.allReqMet++; if (clean && rq.unmet.length) b.silent++; for (const u of rq.unmet) unmetCount[`${c.scenario}:${u}`] = (unmetCount[`${c.scenario}:${u}`] ?? 0) + 1; } }
const out = { docs: rows.length, cleanNow: rows.filter((r) => r.cleanNow).length, allRequirementsMet: rows.filter((r) => !r.unmet.length).length, silentFailures: rows.filter((r) => r.silentFailure).length, byScenario: byScn, unmetCount: Object.fromEntries(Object.entries(unmetCount).sort((a, b) => b[1] - a[1])), rows };
writeFileSync('docs/phase-2.7.6.3.5/data/measure.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify({ ...out, rows: undefined }, null, 1)); process.exit(0);
