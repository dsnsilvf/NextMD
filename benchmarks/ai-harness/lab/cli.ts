/** Lab CLI. Refuses to call a model unless `--authorized=<token-text>` is given AND the plan was printed (`--plan`) first. The token text must be a
 *  sentence the owner wrote; it is stored in the manifest. Usage:
 *    npx tsx benchmarks/ai-harness/lab/cli.ts --plan --config=core:docs/ai/v2/core.txt --scenarios=B02 --samples=3
 *    npx tsx benchmarks/ai-harness/lab/cli.ts --run --authorized="…" --run-id=exp1 --provider=cli --model=sonnet … */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { run, summarise } from './runner.ts';
import { scenarios } from '../run.ts';
const arg = (k: string, d = '') => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const ROOT = join(import.meta.dirname, '../../..'), OUT = join(import.meta.dirname, '../results/lab');
const configs = arg('config', 'core:docs/ai/v2/core.txt').split(',').map((c) => { const [name, reference, env] = c.split(':'); return { name: name!, reference: reference!, env, temperature: null as number | null }; });
const only = arg('scenarios', 'B01').split(','), samples = +arg('samples', '3'), repairs = +arg('repairs', '1'), maxCalls = +arg('max-calls', '20');
const tasks = scenarios().filter((s) => only.includes(s.id)).map((s) => { const m = JSON.parse(readFileSync(join(ROOT, 'benchmarks/expressiveness/scenarios', s.id, 'manifest.json'), 'utf8')) as { design: { layout: string; theme: string } }; return { id: s.id, title: s.title, brief: `${s.title}. Theme: ${m.design.theme}. Layout: ${m.design.layout}.`, requiredText: s.requiredText }; });
const cells = configs.length * tasks.length * samples, worst = cells * (1 + repairs);
if (process.argv.includes('--plan')) { console.log(JSON.stringify({ configs, scenarios: only, samples, repairs, cells, maxCallsPlanned: Math.min(worst, maxCalls), worstCaseCalls: worst, note: 'worst case = every cell fails and is repaired; each call re-sends the whole reference (cold)' }, null, 1)); process.exit(0); }
if (process.argv.includes('--summary')) { console.log(JSON.stringify(summarise(join(OUT, arg('run-id'))), null, 1)); process.exit(0); }
if (!process.argv.includes('--run') || !arg('authorized')) { console.error('Refusing: pass --plan, --summary, or --run with --authorized="<owner sentence>". No model is called otherwise.'); process.exit(2); }
const { claudeCli, anthropicApi } = await import('../providers.ts');
const provider = arg('provider', 'cli') === 'cli' ? claudeCli(arg('model', 'sonnet')) : anthropicApi(arg('model', 'claude-sonnet-5-5'));
const r = await run({ root: OUT, runId: arg('run-id'), provider, configs, tasks, samples, repairs, maxCalls, read: (f) => readFileSync(join(ROOT, f), 'utf8'), onCall: (x) => console.log(`${x.config} ${x.task}#${x.sample} r${x.round} syntax=${x.grade.syntaxValid} sem=${x.grade.semanticValid} warn=${x.grade.warnings.length} req=${x.grade.requirementsMet} in=${x.inputTokens} out=${x.outputTokens}`) });
console.log(r, JSON.stringify(summarise(join(OUT, arg('run-id')))));
