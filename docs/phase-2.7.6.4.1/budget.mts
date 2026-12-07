/** Phase 2.7.6.4.1 — OFFLINE pilot estimate: B02, B05, B08, B10 × 2 samples, repairs ≤ 2, ≤ 24 calls, Core + automatic modules. No model is called.
 *  Prompts are produced by the REAL runner with a recording fake provider (exact template, exact repair-prompt growth); output sizes use the stored 2.7.3 generations and the scenario references as proxies. */
import { readFileSync, writeFileSync } from 'node:fs';
import { countTokens } from '@nextmd/tokens';
import { briefFor, runCell, scenarios } from '../../benchmarks/ai-harness/run'; import { fake } from '../../benchmarks/ai-harness/providers';
const PILOT = ['B02', 'B05', 'B08', 'B10']; const SAMPLES = 2, REPAIRS = 2, MAXCALLS = 24, Q = 0.5;
const mods: Record<string, string[]> = JSON.parse(readFileSync('benchmarks/ai-harness/modules.json', 'utf8')); const run = JSON.parse(readFileSync('benchmarks/ai-harness/results/run-1796474812829.json', 'utf8'));
const tk = (s: string) => countTokens(s).claudeLegacy; const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const rows: any[] = []; let eIn = 0, eOut = 0, eCalls = 0, mIn = 0, mOut = 0, hiOut = 0;
for (const s of scenarios().filter((x: any) => PILOT.includes(x.id))) {
  const refText = ['docs/ai/v2/core.txt', ...(mods[s.id] ?? []).map((m) => `docs/ai/v2/modules/${m}.txt`)].map((f) => readFileSync(f, 'utf8')).join('\n\n');
  const sc = { id: s.id, title: s.title, brief: briefFor(s.id, 2), requiredText: s.requiredText };
  const stored: string[] = run.cells.filter((c: any) => c.tech === 'nextmd' && c.scenario === s.id).map((c: any) => c.outputs[0]);
  // exact prompts of rounds 1..3 when the model keeps answering with a stored (failing) generation
  const sizes: number[][] = []; for (const doc of stored) { const prompts: string[] = []; await runCell(fake((p) => { prompts.push(p); return '```mdx2\n' + doc + '```'; }), sc, 0, REPAIRS, refText, 'nextmd', { protocol: 2 }); sizes.push(prompts.map(tk)); }
  const rounds = (i: number) => mean(sizes.filter((z) => z[i] !== undefined).map((z) => z[i]!));
  const P1 = rounds(0), P2 = rounds(1) || P1, P3 = rounds(2) || P2;
  const refTok = tk('```mdx2\n' + readFileSync(`benchmarks/expressiveness/implementations/nextmd/${s.id}/main.mdx2`, 'utf8') + '```'); const outStored = mean(stored.map((d) => tk('```mdx2\n' + d + '```')));
  const out = Math.max(outStored, refTok);                       // central estimate per call
  const p = 1;                                                    // every stored generation of these scenarios fails v2 in round 1 (proxy; the brief changed, so this is a prior, not a forecast)
  const calls = 1 + p + p * Q; const inE = SAMPLES * (P1 + p * P2 + p * Q * P3), inM = SAMPLES * (P1 + P2 + P3), outE = SAMPLES * calls * out;
  rows.push({ scenario: s.id, title: s.title, modules: mods[s.id], firstPromptTokens: Math.round(P1), repair1PromptTokens: Math.round(P2), repair2PromptTokens: Math.round(P3), storedOutputTokensMean: Math.round(outStored), referenceSolutionTokens: refTok, centralOutputPerCall: Math.round(out), cells: SAMPLES, expectedCalls: +(SAMPLES * calls).toFixed(1), maxCalls: SAMPLES * 3, expectedInputTokens: Math.round(inE), maxInputTokens: Math.round(inM), expectedOutputTokens: Math.round(outE), highOutputTokens: Math.round(SAMPLES * 3 * out * 2) });
  eIn += inE; eOut += outE; eCalls += SAMPLES * calls; mIn += inM; mOut += SAMPLES * 3 * out; hiOut += SAMPLES * 3 * out * 2;
}
const totals = { cells: PILOT.length * SAMPLES, minCalls: PILOT.length * SAMPLES, expectedCalls: +eCalls.toFixed(1), maxCalls: PILOT.length * SAMPLES * 3, callCap: MAXCALLS, expectedInputTokens: Math.round(eIn), maxInputTokens: Math.round(mIn), expectedOutputTokens: Math.round(eOut), maxCentralOutputTokens: Math.round(mOut), highOutputTokens: Math.round(hiOut), hardOutputCeiling: PILOT.length * SAMPLES * 3 * 6000 };
writeFileSync('docs/phase-2.7.6.4.1/data/budget.json', JSON.stringify({ model: 'claude-sonnet-5-5', samplesPerScenario: SAMPLES, maxRepairs: REPAIRS, protocol: 'bench-protocol-2', reference: 'docs/ai/v2/core.txt + modules=auto', rows, totals, assumptions: ['tokens: @anthropic-ai/tokenizer (legacy) approximates the real tokenizer; the result file records the provider-reported usage', 'repair prompts are exact (real runner, recording provider) for a failing stored answer; they grow every round', 'p(fail round 1)=1 is a prior from the stored generations (older prompt without the design); second-repair failure chance assumed 0.5', 'central output per call = max(stored mean, reference solution) because the old brief produced shorter documents; "high" = 2x that; hard ceiling = max_tokens 6000 per call'] }, null, 1));
console.log(JSON.stringify(rows.map((r) => ({ s: r.scenario, P1: r.firstPromptTokens, P2: r.repair1PromptTokens, P3: r.repair2PromptTokens, out: r.centralOutputPerCall, calls: r.expectedCalls, inE: r.expectedInputTokens, outE: r.expectedOutputTokens })))); console.log(JSON.stringify(totals)); process.exit(0);
