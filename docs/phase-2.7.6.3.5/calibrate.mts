import { readFileSync } from 'node:fs'; import { verifyRequirements } from '../../benchmarks/ai-harness/requirements';
for (let i = 1; i <= 10; i++) { const id = 'B' + String(i).padStart(2, '0'); const r = verifyRequirements(id, readFileSync(`benchmarks/expressiveness/implementations/nextmd/${id}/main.mdx2`, 'utf8')); console.log(id, `${r.met}/${r.total}`, r.unmet.join(',')); }
process.exit(0);
