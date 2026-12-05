/** Phase 2.7.4.2 — controlled benchmark driver for Configurations A (current, corrected) / B (Human) / C (Compact).
 *    --plan   [--stage=1|2|3] [--configs=A,B,C] [--samples=2]   prints calls, estimate, order and stop conditions (no model)
 *    --dry-run                                                  runs the WHOLE pipeline with a deterministic fake provider that answers the reference solutions (no model)
 *    --summary --run-id=…                                       per-challenge/config tables, Wilson intervals, paired comparisons
 *    --run --authorized="<owner sentence>" --run-id=… --stage=…  REAL calls. Refuses without --authorized. Persists every call; resumable; stops on provider failure.
 *  The usage quota of the account cannot be read by this tool: the budget is enforced as a CALL cap (--max-calls) that the owner sets. */
import { readFileSync, mkdirSync, writeFileSync, readdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { run, type Config, type Provider, type Round, type Task } from './runner.ts';
import { SCENARIOS } from './scenarios.ts';
import { gradeProfile } from './profile-grade.ts';
import { diffCI, paired, wilson } from './stats.ts';
import { convert, type ProfileName } from '../../../experiments/authoring-profiles/index.ts';

const ROOT = join(import.meta.dirname, '../../..'), OUT = join(import.meta.dirname, '../results/dual');
const CONFIGS: Record<string, Config> = { A: { name: 'A-current', reference: 'docs/phase-2.7.4.2/references/A-current.txt', syntax: 'canonical', temperature: null }, B: { name: 'B-human', reference: 'docs/phase-2.7.4.2/references/B-human.txt', syntax: 'human', temperature: null }, C: { name: 'C-compact', reference: 'docs/phase-2.7.4.2/references/C-compact.txt', syntax: 'compact', temperature: null }, Q: { name: 'Q-quoted', reference: 'docs/phase-2.7.4.2/references/Q-quoted.txt', syntax: 'quoted', temperature: null, note: 'ablation: canonical names + quoted scalars + shared values' } };
const SCREENING = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'], HOLDOUT = ['H1', 'H2', 'H3'];
const arg = (k: string, d = '') => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const tasksOf = (ids: string[]): Task[] => SCENARIOS.filter((s) => ids.includes(s.id)).map((s) => ({ id: s.id, title: s.concept, brief: s.brief, requiredText: s.requiredText, check: s.check }));
const stage = +arg('stage', '1'), cfgKeys = arg('configs', 'A,B,C').split(','), samples = +arg('samples', '2');
const stageTasks = stage === 1 ? SCREENING : stage === 2 ? HOLDOUT : arg('tasks', 'S1').split(',');
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const gradeDoc = (doc: string, t: Task, cfg: Config) => gradeProfile(doc, (cfg.syntax ?? 'canonical') as never, { check: t.check!, requiredText: t.requiredText }) as never;

/** Estimates are labelled ESTIMATES: reference tokens measured offline (o200k proxy); fixed client overhead ≈12k input tokens measured in 2.7.4 (median input of reference-free calls); output ≈ 150–800 tokens/call from 2.7.4 medians. */
function plan() {
  const refTok = JSON.parse(read('docs/phase-2.7.4.2/references/tokens.json')) as { id: string; o200k: number }[];
  const cfgs = cfgKeys.map((k) => CONFIGS[k]!); const tasks = tasksOf(stageTasks); const calls = cfgs.length * tasks.length * samples;
  const perCfg = Object.fromEntries(cfgs.map((c) => { const t = refTok.find((x) => x.id === c.name[0])!.o200k; return [c.name, { referenceTokensExact_o200k: t, estInputPerCall: t + 12000 + 150, estOutputPerCall: 400 }]; }));
  const inTok = cfgs.reduce((s, c) => s + (perCfg[c.name] as { estInputPerCall: number }).estInputPerCall * tasks.length * samples, 0);
  const p = { stage, configs: cfgs.map((c) => c.name), tasks: tasks.map((t) => t.id), samplesPerCell: samples, initialCalls: calls, repairCalls: 0, order: 'interleaved: configurations rotate per (task, sample); independent sessions (one `claude -p` per call, no shared context)', model: 'same alias and same parameters for every call; the CLI provider cannot set temperature (recorded as null)', estimates: { LABEL: 'ESTIMATE, not a measurement', perConfig: perCfg, totalInputTokens: inTok, totalOutputTokens: calls * 400 },
    stopConditions: ['--max-calls reached', '3 consecutive provider failures', 'owner interrupts (every completed call is already on disk; re-running the same --run-id skips them)'], successCriteriaPreRegistered: 'docs/phase-2.7.4.2/pre-registration.md', command: `npx tsx benchmarks/ai-harness/lab/dual-cli.ts --run --authorized="<owner sentence>" --run-id=dual-s${stage} --stage=${stage} --configs=${cfgKeys.join(',')} --samples=${samples} --max-calls=${calls}` };
  console.log(JSON.stringify(p, null, 1)); return p;
}
function fakeProvider(): Provider {
  return { id: 'fake-reference-answerer', async complete(prompt) {
    const sc = SCENARIOS.find((s) => prompt.includes(s.brief))!; const syn = prompt.includes('— Human Syntax') ? 'human' : prompt.includes('— Compact Syntax') ? 'compact' : prompt.includes('Quoted-canonical') ? 'quoted' : 'canonical';
    const doc = syn === 'canonical' ? sc.reference : convert(sc.reference, 'canonical', syn as ProfileName).text; return { text: '```mdx2\n' + doc + '```', inputTokens: prompt.length >> 2, outputTokens: doc.length >> 2 };
  } };
}
export function summarise(base: string) {
  const rounds: Round[] = []; for (const cfg of readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory())) for (const cell of readdirSync(join(base, cfg.name))) for (const f of readdirSync(join(base, cfg.name, cell)).filter((x) => /^round-0\.json$/.test(x))) rounds.push(JSON.parse(readFileSync(join(base, cfg.name, cell, f), 'utf8')));
  const by = (c: string) => rounds.filter((r) => r.config === c); const names = [...new Set(rounds.map((r) => r.config))].sort();
  const g = (r: Round) => r.grade as any; const rate = (rs: Round[], f: (x: any) => boolean) => { const k = rs.filter((r) => f(g(r))).length; const [lo, hi] = wilson(k, rs.length); return { k, n: rs.length, pct: rs.length ? +(100 * k / rs.length).toFixed(1) : 0, ci95: [+(100 * lo).toFixed(1), +(100 * hi).toFixed(1)] }; };
  const metric: Record<string, (x: any) => boolean> = { syntaxValid: (x) => x.syntaxValid, semanticValid: (x) => x.semanticValid, warningFree: (x) => x.warningFree, profileConformant: (x) => x.profileConformant, taskSatisfied: (x) => x.taskSatisfied, taskSatisfiedLenient: (x) => x.taskSatisfiedLenient, silentFailure: (x) => x.silentFailure, clean: (x) => x.clean };
  const out: any = { calls: rounds.length, perConfig: {}, perChallenge: {}, tokens: {}, paired: {}, differences: {}, categories: {} };
  for (const c of names) { out.perConfig[c] = Object.fromEntries(Object.entries(metric).map(([k, f]) => [k, rate(by(c), f)])); const rs = by(c); const sum = (f: (r: Round) => number) => rs.reduce((s, r) => s + f(r), 0); const okRs = rs.filter((r) => g(r).clean);
    out.tokens[c] = { calls: rs.length, input: sum((r) => r.inputTokens), output: sum((r) => r.outputTokens), outputPerCall: rs.length ? +(sum((r) => r.outputTokens) / rs.length).toFixed(1) : 0, docChars: sum((r) => r.doc.length), diagnosticChars: sum((r) => g(r).diagnosticChars ?? 0), tokensPerCleanDoc: okRs.length ? +((sum((r) => r.inputTokens + r.outputTokens)) / okRs.length).toFixed(0) : null, tokensOnUnsuccessfulCalls: rs.filter((r) => !g(r).clean).reduce((s, r) => s + r.inputTokens + r.outputTokens, 0) };
    const cat: Record<string, number> = {}; for (const r of rs) for (const [k, v] of Object.entries(g(r).categories ?? {})) cat[k] = (cat[k] ?? 0) + (v as number); out.categories[c] = cat; }
  const tasks = [...new Set(rounds.map((r) => r.task))].sort();
  for (const t of tasks) out.perChallenge[t] = Object.fromEntries(names.map((c) => { const rs = by(c).filter((r) => r.task === t); return [c, { n: rs.length, clean: rs.filter((r) => g(r).clean).length, taskSatisfied: rs.filter((r) => g(r).taskSatisfied).length, failures: rs.filter((r) => !g(r).clean).map((r) => g(r).failure ?? Object.keys(g(r).categories ?? {}).join(',')) }]; }));
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { const a = by(names[i]!), b = by(names[j]!); const key = (r: Round) => `${r.task}-${r.sample}`; const ks = a.map(key).filter((k) => b.some((r) => key(r) === k)); const pa = ks.map((k) => g(a.find((r) => key(r) === k)!).clean), pb = ks.map((k) => g(b.find((r) => key(r) === k)!).clean);
    out.paired[`${names[i]} vs ${names[j]}`] = paired(pa, pb); const ka = a.filter((r) => g(r).clean).length, kb = b.filter((r) => g(r).clean).length; const d = diffCI(ka, a.length, kb, b.length); out.differences[`${names[j]} − ${names[i]} (clean, pp)`] = { diffPP: +(100 * d.diff).toFixed(1), ci95PP: [+(100 * d.lo).toFixed(1), +(100 * d.hi).toFixed(1)] }; }
  return out;
}
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('dual-cli.ts')) {
  if (process.argv.includes('--plan')) { plan(); process.exit(0); }
  if (process.argv.includes('--summary')) { console.log(JSON.stringify(summarise(join(OUT, arg('run-id'))), null, 1)); process.exit(0); }
  const common = { configs: cfgKeys.map((k) => CONFIGS[k]!), tasks: tasksOf(stageTasks), samples, repairs: 0, read, gradeDoc, interleave: true, onError: 'stop' as const, maxConsecutiveErrors: 3 };
  if (process.argv.includes('--dry-run')) {
    const root = mkdtempSync(join(tmpdir(), 'dual-dry-')); const r = await run({ ...common, root, runId: 'dry', provider: fakeProvider(), maxCalls: 9999 }); const s = summarise(join(root, 'dry'));
    const bad = Object.entries(s.perConfig).filter(([, v]: any) => v.clean.k !== v.clean.n); console.log(JSON.stringify({ dryRunCalls: r.calls, fake: 'answers the reference solutions; NOT a model result', cleanPerConfig: Object.fromEntries(Object.entries(s.perConfig).map(([k, v]: any) => [k, `${v.clean.k}/${v.clean.n}`])) })); process.exit(bad.length ? 1 : 0);
  }
  if (!process.argv.includes('--run') || !arg('authorized')) { console.error('Refusing: use --plan, --dry-run, --summary, or --run with --authorized="<owner sentence>". No model is called otherwise.'); process.exit(2); }
  const { claudeCli, anthropicApi } = await import('../providers.ts'); const provider = arg('provider', 'cli') === 'cli' ? claudeCli(arg('model', 'sonnet')) : anthropicApi(arg('model', 'claude-sonnet-5-5'));
  mkdirSync(join(OUT, arg('run-id')), { recursive: true }); writeFileSync(join(OUT, arg('run-id'), 'AUTHORIZATION.txt'), `${new Date().toISOString()} ${createHash('sha256').update(arg('authorized')).digest('hex').slice(0, 12)} ${arg('authorized')}\n`);
  const r = await run({ ...common, root: OUT, runId: arg('run-id'), provider, maxCalls: +arg('max-calls', '36'), onCall: (x) => console.log(`${x.config} ${x.task}#${x.sample} clean=${(x.grade as any).clean} syntax=${(x.grade as any).syntaxValid} sem=${(x.grade as any).semanticValid} conformant=${(x.grade as any).profileConformant} task=${(x.grade as any).taskSatisfied} in=${x.inputTokens} out=${x.outputTokens}`) });
  console.log(r); console.log(JSON.stringify(summarise(join(OUT, arg('run-id'))).perConfig));
}
