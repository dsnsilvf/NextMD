/** Phase 2.7.5 — benchmark driver. Configurations (identical runtime and task checks; only what the model is given/gets back differs):
 *    A  baseline        2.7.4.2 reference (A-current) + raw-diagnostics repair prompt
 *    B  docs-only       the generated 2.7.5 reference + the SAME raw-diagnostics repair prompt          (control: isolates the effect of the documentation)
 *    C  2.7.5           generated reference + structured diagnostics repair prompt + `fix --safe` applied before grading/repair
 *  Stages: 0 offline (offline275.ts) · 1 screening R1–R6 × A,B,C × 2 samples = 36 calls · 2 holdout (new scenarios written after seeing stage-1) · 3 repair efficiency (repairs=1)
 *    --plan [--stage=1|2|3] [--samples=2]            exact calls, token ESTIMATES, order, stop conditions (no model)
 *    --dry-run                                        whole pipeline with a deterministic fake provider that answers the reference solutions (no model)
 *    --run --authorized="<owner sentence>" --run-id=… REAL calls; refuses without --authorized; resumable; stops after 3 consecutive provider failures */
import { readFileSync, mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { run, summarise as _s, type Config, type Provider, type Task } from './runner.ts';
import { SUITE } from './suite275.ts';
import { gradeProfile } from './profile-grade.ts';
import { applyFixes, buildReport } from '@nextmd/cli';
import { summarise } from './dual-cli.ts';
void _s;

const ROOT = join(import.meta.dirname, '../../..'), OUT = join(import.meta.dirname, '../results/suite275');
export const CONFIGS: Record<string, Config> = {
  A: { name: 'A-baseline', reference: 'docs/phase-2.7.4.2/references/A-current.txt', syntax: 'canonical', temperature: null },
  B: { name: 'B-docs-only', reference: 'docs/phase-2.7.5/generated/ai-reference.txt', syntax: 'canonical', temperature: null },
  C: { name: 'C-2.7.5', reference: 'docs/phase-2.7.5/generated/ai-reference.txt', syntax: 'canonical', temperature: null },
};
const arg = (k: string, d = '') => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const stage = +arg('stage', '1'), samples = +arg('samples', '2'), cfgKeys = arg('configs', 'A,B,C').split(',');
const tasks: Task[] = SUITE.map((s) => ({ id: s.id, title: s.concept, brief: s.brief, requiredText: s.requiredText, check: s.check }));
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8');
/** C applies the safe fixes first (they are mechanical and free); the grade is of the fixed document, the raw one stays in the round file. */
const gradeDoc = (doc: string, t: Task, cfg: Config) => { let d = doc, fixed = 0; if (cfg.name === 'C-2.7.5') { const r = applyFixes(doc, buildReport(doc)); d = r.text; fixed = r.applied.length; } return { ...(gradeProfile(d, 'canonical', { check: t.check!, requiredText: t.requiredText }) as object), safeFixesApplied: fixed } as never; };
const repairFn = (cfg: Config, prev: string, doc: string) => {
  if (cfg.name !== 'C-2.7.5') { const rep = buildReport(doc); return `${prev}\n\nYour previous answer:\n\`\`\`\n${doc}\`\`\`\nProblems found: ${rep.diagnostics.filter((d) => d.severity !== 'info').slice(0, 8).map((d) => `${d.code}: ${d.message}`).join(' | ') || 'the page does not do what the task asks'}\nReturn the corrected complete document in ONE fenced block.`; }
  const rep = buildReport(doc); const lines = rep.diagnostics.filter((d) => !d.cascade && d.severity !== 'info').slice(0, 8).map((d) => `${d.range.start.line}:${d.range.start.col} ${d.code} ${d.message}${d.suggestion ? ` → ${d.suggestion}` : d.hint ? ` → ${d.hint}` : ''}`);
  return `${prev}\n\nYour previous answer:\n\`\`\`\n${doc}\`\`\`\nDiagnostics (line:col code message → fix):\n${lines.join('\n') || '(none: re-read the task; the page does not do what it asks)'}\nReturn the corrected complete document in ONE fenced block.`;
};
function plan() {
  const refTok = Object.fromEntries(cfgKeys.map((k) => [CONFIGS[k]!.name, +(JSON.parse(readFileSync(join(ROOT, 'docs/phase-2.7.5/data/offline-stage0.json'), 'utf8')).refs[k === 'A' ? 'A_baseline' : 'generated_2_7_5'].o200k)]));
  const calls = cfgKeys.length * tasks.length * samples, repairs = stage === 3 ? calls : 0;
  const inTok = cfgKeys.reduce((s, k) => s + (refTok[CONFIGS[k]!.name]! + 12000 + 150) * tasks.length * samples, 0);
  const p = { stage, configs: cfgKeys.map((k) => CONFIGS[k]!.name), tasks: tasks.map((t) => t.id), samplesPerCell: samples, initialCalls: calls, maxRepairCalls: repairs, maxTotalCalls: calls + repairs,
    estimate: { label: 'ESTIMATE (reference tokens measured offline, o200k proxy; ≈12k fixed client overhead and ≈400 output tokens/call from 2.7.4.2 medians)', referenceTokensExact_o200k: refTok, inputTokens: inTok, outputTokens: (calls + repairs) * 400 },
    model: 'claude-sonnet-5-5, medium effort, claude CLI (subscription) — as in 2.7.4.2', order: 'interleaved: configurations rotate per (task, sample); independent sessions',
    stopConditions: ['--max-calls reached', '3 consecutive provider failures', 'owner interrupts (every completed call is on disk; re-running the same --run-id skips them)'],
    authorization: 'REQUIRED: --run refuses without --authorized="<owner sentence>"; nothing has been run' };
  console.log(JSON.stringify(p, null, 1)); return p;
}
function fakeProvider(): Provider {
  return { id: 'fake-reference-answerer', async complete(prompt) { const sc = SUITE.find((s) => prompt.includes(s.brief))!; return { text: '```mdx2\n' + sc.reference + '```', inputTokens: prompt.length >> 2, outputTokens: sc.reference.length >> 2 }; } };
}
if (process.argv[1]?.endsWith('suite275-cli.ts')) {
  if (process.argv.includes('--plan')) { plan(); process.exit(0); }
  const common = { configs: cfgKeys.map((k) => CONFIGS[k]!), tasks, samples, repairs: stage === 3 ? 1 : 0, read, gradeDoc, repairFn, interleave: true, onError: 'stop' as const, maxConsecutiveErrors: 3 };
  if (process.argv.includes('--dry-run')) {
    const root = mkdtempSync(join(tmpdir(), 's275-dry-')); const r = await run({ ...common, root, runId: 'dry', provider: fakeProvider(), maxCalls: 9999 }); const s = summarise(join(root, 'dry'));
    console.log(JSON.stringify({ dryRunCalls: r.calls, fake: 'answers the reference solutions; NOT a model result', taskSatisfiedPerConfig: Object.fromEntries(Object.entries(s.perConfig).map(([c, v]: any) => [c, `${v.taskSatisfied.k}/${v.taskSatisfied.n}`])) })); process.exit(0);
  }
  if (!process.argv.includes('--run') || !arg('authorized')) { console.error('Refusing: use --plan, --dry-run, or --run with --authorized="<owner sentence>". No model is called otherwise.'); process.exit(2); }
  const { claudeCli, anthropicApi } = await import('../providers.ts'); const provider = arg('provider', 'cli') === 'cli' ? claudeCli(arg('model', 'sonnet')) : anthropicApi(arg('model', 'claude-sonnet-5-5'));
  mkdirSync(join(OUT, arg('run-id')), { recursive: true }); writeFileSync(join(OUT, arg('run-id'), 'AUTHORIZATION.txt'), `${new Date().toISOString()} ${createHash('sha256').update(arg('authorized')).digest('hex').slice(0, 12)} ${arg('authorized')}\n`);
  const r = await run({ ...common, root: OUT, runId: arg('run-id'), provider, maxCalls: +arg('max-calls', '36') });
  console.log(r, JSON.stringify(summarise(join(OUT, arg('run-id'))).perConfig));
}
