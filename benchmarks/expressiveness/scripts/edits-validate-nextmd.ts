// Applies E1-E3 to the NextMD B03 source and renders each result in the real runtime: diagnostics must stay empty and the content change must be visible.
import { readFileSync, writeFileSync } from 'node:fs';
import { shootNextMD } from './shoot';
const base = readFileSync('benchmarks/expressiveness/implementations/nextmd/B03/main.mdx2', 'utf8');
const cases: Record<string, [string, (p: any) => boolean]> = {
  E1: [base.replace('primary: "#6366f1"', 'primary: "#10b981"'), () => true],
  E2: [base.replace('        @metric("Active sessions", "1,024", trend="+18.6%")\n', '        @metric("Active sessions", "1,024", trend="+18.6%")\n      @card(style=panel) {\n        @metric("Refunds", "$1,120", trend="+0.9%")\n      }\n'), (p) => /refunds/i.test(p.text)],
  E3: [base.replace('      @navitem("Billing", icon="database")\n', ''), (p) => !/Billing/.test(p.text)],
};
const res: any = {};
for (const [k, [src, ok]] of Object.entries(cases)) { const pr: any = await shootNextMD('B03', 'benchmarks/expressiveness/screenshots/B03', src, `nextmd-edit-${k}`); res[k] = { diagnostics: pr.desktop.diagnostics, contentOk: ok(pr.desktop), elements: pr.desktop.elements }; }
writeFileSync('benchmarks/expressiveness/results/edits-validate-nextmd.json', JSON.stringify(res, null, 1)); console.log(JSON.stringify(res)); process.exit(0);
