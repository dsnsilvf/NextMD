/** Phase 2.7.6.4 — OFFLINE budget estimate for the proposed pilot (no model is called, nothing is spent). Output: docs/phase-2.7.6.4/data/budget.json
 *  Prompt sizes are built with the SAME template the runner uses; output sizes come from the stored 2.7.3 generations of the same scenarios (proxy); first-round failure rates come from grading those stored generations with the v2 rules. */
import { readFileSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';
import { countTokens } from '@nextmd/tokens';
import { briefFor, checkNextMD, warningsOf, scenarios } from '../../benchmarks/ai-harness/run'; import { verifyRequirements } from '../../benchmarks/ai-harness/requirements';
const PILOT = ['B02', 'B05', 'B07', 'B08']; const SAMPLES = 2; const REPAIRS = 2;
const ref = ['docs/ai/v2/core.txt']; const mods: Record<string, string[]> = JSON.parse(readFileSync('benchmarks/ai-harness/modules.json', 'utf8'));
const run = JSON.parse(readFileSync('benchmarks/ai-harness/results/run-1796474812829.json', 'utf8'));
const tk = (s: string) => countTokens(s).claudeLegacy; const o2 = (s: string) => countTokens(s).o200k;
const rows: any[] = []; let tin = 0, tout = 0, callsExp = 0, callsMax = 0, tinMax = 0, toutMax = 0;
for (const s of scenarios().filter((x: any) => PILOT.includes(x.id))) {
  const brief = briefFor(s.id, 2);
  const refText = [...ref, ...(mods[s.id] ?? []).map((x) => `docs/ai/v2/modules/${x}.txt`)].map((f) => readFileSync(f, 'utf8')).join('\n\n');
  const head = `You write documents in NextMD (.mdx2). Use ONLY the reference below.\n\n${refText}\n\nTASK: ${brief}`; const p1 = `${head}\nThe rendered page must contain these texts: ${JSON.stringify(s.requiredText)}.\nAnswer with ONE fenced code block containing the complete document and nothing else.`;
  const stored = run.cells.filter((c: any) => c.tech === 'nextmd' && c.scenario === s.id).map((c: any) => c.outputs[0] as string);
  const outT = stored.map((d: string) => tk('```mdx2\n' + d + '```')); const mean = outT.reduce((a: number, b: number) => a + b, 0) / outT.length; const max = Math.max(...outT);
  // v2 first-round failure rate on the stored generations (proxy for the new run)
  const fails = stored.filter((d: string) => { const ok = checkNextMD(d, s.requiredText).ok && warningsOf(d).length === 0 && verifyRequirements(s.id, d).unmet.length === 0; return !ok; }).length; const pFail = fails / stored.length;
  const refTok = tk('```mdx2\n' + readFileSync(`benchmarks/expressiveness/implementations/nextmd/${s.id}/main.mdx2`, 'utf8') + '```'); const P1 = tk(p1); const reqBlock = 120, diagBlock = 350;
  const P2 = P1 + mean + diagBlock + reqBlock, P3 = P2 + mean + diagBlock + reqBlock;                               // prompts GROW: each repair repeats the whole previous prompt + answer + problems
  // expected calls per cell: 1 + pFail + pFail*q, q = chance the first repair also fails (assumed 0.5; the pilot exists to measure it)
  const q = 0.5; const exp1 = 1 + pFail + pFail * q; const cells = SAMPLES;
  const inExp = cells * (P1 + pFail * P2 + pFail * q * P3), outExp = cells * mean * exp1, inMax = cells * (P1 + P2 + P3), outMax = cells * max * 3;
  rows.push({ scenario: s.id, title: s.title, firstPromptTokens: P1, firstPromptO200k: o2(p1), storedDocs: stored.length, outputTokensMean: Math.round(mean), referenceSolutionTokens: refTok, outputTokensMax: max, v2FirstRoundFailRateOnStored: +pFail.toFixed(2), expectedCallsPerCell: +exp1.toFixed(2), expectedCalls: +(cells * exp1).toFixed(1), maxCalls: cells * 3, expectedInputTokens: Math.round(inExp), expectedOutputTokens: Math.round(outExp), maxInputTokens: Math.round(inMax), maxOutputTokens: Math.round(outMax) });
  (globalThis as any).refSum = ((globalThis as any).refSum ?? 0) + refTok * cells * exp1; tin += inExp; tout += outExp; callsExp += cells * exp1; callsMax += cells * 3; tinMax += inMax; toutMax += outMax;
}
const out = { pilot: PILOT, samplesPerScenario: SAMPLES, maxRepairs: REPAIRS, cells: PILOT.length * SAMPLES, reference: ref, rows, totals: { outputTokensIfReferenceSized: Math.round((globalThis as any).refSum), hardOutputCeiling: callsMax * 6000, minCalls: PILOT.length * SAMPLES, expectedCalls: +callsExp.toFixed(1), maxCalls: callsMax, expectedInputTokens: Math.round(tin), expectedOutputTokens: Math.round(tout), maxInputTokens: Math.round(tinMax), maxOutputTokens: Math.round(toutMax) }, assumptions: ['tokens: Claude legacy tokenizer (@anthropic-ai/tokenizer) is an approximation of the current model tokenizer; real usage is recorded by the provider in the result file', 'output size = mean/max of the stored 2.7.3 generations of the same scenario (proxy)', 'first-round failure rate = share of those stored generations that would not be First-Pass Success under v2', 'second-repair failure chance assumed 0.5 (unknown until measured)', 'repair prompt = previous prompt + previous answer + ~350 tokens of diagnostics + ~120 of requirements (it grows each round, as in the runner)'] };
writeFileSync('docs/phase-2.7.6.4/data/budget.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1)); process.exit(0);
