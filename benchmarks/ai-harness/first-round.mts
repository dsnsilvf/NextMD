import { readFileSync, writeFileSync } from 'node:fs';
import { checkNextMD, scenarios, warningsOf } from './run.ts';
const d = JSON.parse(readFileSync('/home/deivison/Projetos/NextMD/benchmarks/ai-harness/results/run-1796474812829.json', 'utf8'));
const sc = Object.fromEntries(scenarios().map((s) => [s.id, s]));
const rows: any[] = [];
for (const c of d.cells.filter((x: any) => x.tech === 'nextmd')) {
  const r = checkNextMD(c.outputs[0], sc[c.scenario].requiredText);
  rows.push({ scenario: c.scenario, sample: c.sample, firstTryPass: c.firstTryPass, errors: [...r.errors, ...warningsOf(c.outputs[0])], missing: r.missing });
}
writeFileSync('/home/deivison/Projetos/NextMD/docs/phase-2.7.4/first-round-diagnostics.json', JSON.stringify(rows, null, 1));
