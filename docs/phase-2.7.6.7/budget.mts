/** Phase 2.7.6.7 — OFFLINE readiness & budget estimate for B01–B10 (10 scenarios) and the 6 newly calibrated scenarios (B01, B03, B04, B06, B07, B09). No model is called.
 *  Reuses the 2.7.6.4.1 method: real prompts from runCell(protocol=2) with a recording fake provider; output sizes from stored 2.7.3 generations and calibrated references.
 *  Also computes observed per-call token calibration from the two real cli-isolated pilot runs. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { countTokens } from '@nextmd/tokens';
import { briefFor, runCell, scenarios } from '../../benchmarks/ai-harness/run';
import { fake } from '../../benchmarks/ai-harness/providers';
import { REQUIREMENTS, UNVERIFIABLE, verifyRequirements } from '../../benchmarks/ai-harness/requirements';

const ALL = ['B01', 'B02', 'B03', 'B04', 'B05', 'B06', 'B07', 'B08', 'B09', 'B10'];
const SIX = ['B01', 'B03', 'B04', 'B06', 'B07', 'B09'];
const SAMPLES = 2, REPAIRS = 2, Q = 0.5;
const mods: Record<string, string[]> = JSON.parse(readFileSync('benchmarks/ai-harness/modules.json', 'utf8'));
const storedRun = JSON.parse(readFileSync('benchmarks/ai-harness/results/run-1796474812829.json', 'utf8'));
const tk = (s: string) => countTokens(s).claudeLegacy;
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const refPath = (id: string) => {
  const cal = `benchmarks/ai-harness/calibration/${id}.mdx2`;
  return existsSync(cal) ? cal : `benchmarks/expressiveness/implementations/nextmd/${id}/main.mdx2`;
};

// 1. Observed calibration from the two real cli-isolated pilot runs
const realPilots = [
  'benchmarks/ai-harness/results/run-1796606618539.json',
  'benchmarks/ai-harness/results/run-1796668941171.json',
].map((f) => {
  const j = JSON.parse(readFileSync(f, 'utf8'));
  const cells = j.cells as { scenario: string; rounds: number; inputTokens: number; outputTokens: number; firstPassSuccess: boolean; success: boolean }[];
  const calls = cells.reduce((s, c) => s + c.rounds, 0);
  const inTok = cells.reduce((s, c) => s + c.inputTokens, 0);
  const outTok = cells.reduce((s, c) => s + c.outputTokens, 0);
  const fps = cells.filter((c) => c.firstPassSuccess).length;
  return { file: f, label: j.label, provider: j.provider, cells: cells.length, calls, firstPassSuccess: `${fps}/${cells.length}`, inputTokens: inTok, outputTokens: outTok, meanInputPerCall: Math.round(inTok / calls), meanOutputPerCall: Math.round(outTok / calls) };
});

// Compute exact prompt-only round-1 size for the 4 pilot scenarios to derive CLI overhead
const pilotP1s: number[] = [];
for (const sid of ['B02', 'B05', 'B08', 'B10']) {
  const s = scenarios().find((x: any) => x.id === sid)!;
  const refText = ['docs/ai/v2/core.txt', ...(mods[sid] ?? []).map((m) => `docs/ai/v2/modules/${m}.txt`)].map((f) => readFileSync(f, 'utf8')).join('\n\n');
  const prompts: string[] = [];
  await runCell(fake((p) => { prompts.push(p); return '```mdx2\n' + readFileSync(refPath(sid), 'utf8') + '```'; }), { id: sid, title: s.title, brief: briefFor(sid, 2), requiredText: s.requiredText }, 0, 0, refText, 'nextmd', { protocol: 2 });
  pilotP1s.push(tk(prompts[0]!));
}

// 2. Per-scenario coverage and exact prompt/token metrics across B01–B10
const rows: any[] = [];
for (const s of scenarios().filter((x: any) => ALL.includes(x.id))) {
  const rs = REQUIREMENTS[s.id] ?? [];
  const S = rs.filter((r) => (r.kind ?? 'structural') === 'structural').length;
  const F = rs.filter((r) => r.kind === 'functional').length;
  const U = (UNVERIFIABLE[s.id] ?? []).length;
  const refDoc = readFileSync(refPath(s.id), 'utf8');
  const rq = verifyRequirements(s.id, refDoc);

  const refText = ['docs/ai/v2/core.txt', ...(mods[s.id] ?? []).map((m) => `docs/ai/v2/modules/${m}.txt`)].map((f) => readFileSync(f, 'utf8')).join('\n\n');
  const sc = { id: s.id, title: s.title, brief: briefFor(s.id, 2), requiredText: s.requiredText };
  const stored: string[] = storedRun.cells.filter((c: any) => c.tech === 'nextmd' && c.scenario === s.id).map((c: any) => c.outputs[0]);
  const sizes: number[][] = [];
  for (const doc of stored) {
    const prompts: string[] = [];
    await runCell(fake((p) => { prompts.push(p); return '```mdx2\n' + doc + '```'; }), sc, 0, REPAIRS, refText, 'nextmd', { protocol: 2 });
    sizes.push(prompts.map(tk));
  }
  const rounds = (i: number) => mean(sizes.filter((z) => z[i] !== undefined).map((z) => z[i]!));
  const P1 = rounds(0), P2 = rounds(1) || P1, P3 = rounds(2) || P2;
  const refTok = tk('```mdx2\n' + refDoc + '```');
  const outStored = mean(stored.map((d) => tk('```mdx2\n' + d + '```')));
  const out = Math.max(outStored, refTok);
  // Prior: stored 2.7.3 fail rate on v2 (for B01–B10), falling back to 0.5 minimum prior so repairs are budgeted realistically
  const failCount = stored.filter((d) => verifyRequirements(s.id, d).unmet.length > 0).length;
  const pFail = Math.max(0.5, failCount / (stored.length || 1));
  const callsPerCell = 1 + pFail + pFail * Q;
  rows.push({
    scenario: s.id, title: s.title, refPath: refPath(s.id), modules: mods[s.id] ?? [],
    S, F, U, coveragePct: Math.round(((S + F) / (S + F + U)) * 100), refMet: `${rq.met}/${rq.total}`,
    P1: Math.round(P1), P2: Math.round(P2), P3: Math.round(P3),
    outStoredMean: Math.round(outStored), outRef: refTok, outCentral: Math.round(out),
    pFailPrior: +pFail.toFixed(2),
    expectedCalls: +(SAMPLES * callsPerCell).toFixed(1), maxCalls: SAMPLES * 3,
    expectedInputApi: Math.round(SAMPLES * (P1 + pFail * P2 + pFail * Q * P3)),
    maxInputApi: Math.round(SAMPLES * (P1 + P2 + P3)),
    expectedOutput: Math.round(SAMPLES * callsPerCell * out),
    maxOutputCentral: Math.round(SAMPLES * 3 * out),
  });
}

const CLI_OVERHEAD_PER_CALL = 5700;
function summarize(ids: string[]) {
  const sub = rows.filter((r) => ids.includes(r.scenario));
  const minCalls = sub.length * SAMPLES;
  const expectedCalls = +sub.reduce((s, r) => s + r.expectedCalls, 0).toFixed(1);
  const maxCalls = sub.length * SAMPLES * 3;
  const expectedInputApi = sub.reduce((s, r) => s + r.expectedInputApi, 0);
  const maxInputApi = sub.reduce((s, r) => s + r.maxInputApi, 0);
  const expectedOutput = sub.reduce((s, r) => s + r.expectedOutput, 0);
  const maxOutputCentral = sub.reduce((s, r) => s + r.maxOutputCentral, 0);
  return {
    scenarios: ids, cells: minCalls, minCalls, expectedCalls, maxCalls,
    api: { expectedInputTokens: expectedInputApi, maxInputTokens: maxInputApi },
    cliIsolatedApprox: { overheadPerCall: CLI_OVERHEAD_PER_CALL, expectedInputTokens: Math.round(expectedInputApi + expectedCalls * CLI_OVERHEAD_PER_CALL), maxInputTokens: Math.round(maxInputApi + maxCalls * CLI_OVERHEAD_PER_CALL) },
    expectedOutputTokens: expectedOutput, maxCentralOutputTokens: maxOutputCentral, hardOutputCeiling: maxCalls * 6000,
  };
}

const report = {
  protocol: 'bench-protocol-2', samplesPerScenario: SAMPLES, maxRepairs: REPAIRS, reference: 'docs/ai/v2/core.txt + modules=auto',
  coreTokensO200k: countTokens(readFileSync('docs/ai/v2/core.txt', 'utf8')).o200k,
  observedRealPilots: realPilots,
  pilotRound1PromptMeanApi: Math.round(mean(pilotP1s)),
  variants: { all10: summarize(ALL), calibrated6: summarize(SIX) },
  rows,
};
writeFileSync('docs/phase-2.7.6.7/budget.json', JSON.stringify(report, null, 2) + '\n');
console.log('=== COVERAGE ===');
for (const r of rows) console.log(`${r.scenario} | S=${r.S} F=${r.F} U=${r.U} | ${r.coveragePct}% | ref ${r.refMet} | P1=${r.P1} out=${r.outCentral} calls=${r.expectedCalls}`);
console.log('\n=== REAL PILOTS ===');
console.log(JSON.stringify(realPilots, null, 2));
console.log('pilotRound1PromptMeanApi:', report.pilotRound1PromptMeanApi);
console.log('\n=== VARIANTS ===');
console.log(JSON.stringify(report.variants, null, 2));
process.exit(0);
