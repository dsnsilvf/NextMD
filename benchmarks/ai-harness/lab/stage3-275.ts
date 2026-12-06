/** Phase 2.7.5 — Stage 3: repair efficiency, SEPARATE from Stage 1 (own run-id, own report: docs/relatorio-fase-2.7.5-estagio3.md).
 *  Question: given a document that fails for a reason the toolchain DOES diagnose, does a structured diagnostic (line:col, code, message, suggestion/fix)
 *  get the model to a correct document in ONE repair call more often than the same information as bare `code: message`?
 *  Design: 9 seeded-defect documents (known failure shapes with a diagnostic) × 2 repair-prompt arms × 2 samples = 36 calls, each ONE repair call; both arms see the same
 *  generated reference, task and defective document; only the diagnostics block differs. Defective documents are fixed inputs (no first-round model call).
 *    --plan | --dry-run | --run --authorized="…" --run-id=… [--max-calls=36] */
import { readFileSync, writeFileSync, mkdirSync, existsSync, mkdtempSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { buildReport } from '@nextmd/cli';
import { SCENARIOS } from './scenarios.ts';
import { SUITE } from './suite275.ts';
import { gradeProfile } from './profile-grade.ts';
import { buildPrompt } from './runner.ts';
import { extract } from './grade.ts';

const ROOT = join(import.meta.dirname, '../../..'), OUT = join(import.meta.dirname, '../results/suite275');
const ALL = [...SCENARIOS, ...SUITE.filter((s) => !['R4', 'R5'].includes(s.id))];
const PICK: [string, string][] = [['S1', 'T01 box vocabulary on a shape'], ['S2', 'T02'], ['S3', 'T06'], ['S4', 'T12'], ['S5', 'binding to a non-state'], ['H1', 'static price'], ['H2', 'bg on shapes'], ['R1', 'mobile-first'], ['R6', 'interpolation']];
export const CASES = PICK.map(([id, cls]) => { const s = ALL.find((x) => x.id === id)!; const t = s.traps.find((x) => x.class.startsWith(cls) || x.class.includes(cls))!; return { id: `${id}`, scenario: s, trapClass: t.class, doc: t.src }; });
const ARMS = ['raw', 'structured'] as const;
const arg = (k: string, d = '') => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const samples = +arg('samples', '2');
const refText = readFileSync(join(ROOT, 'docs/phase-2.7.5/generated/ai-reference.txt'), 'utf8');

export function repairPromptFor(arm: (typeof ARMS)[number], c: { scenario: (typeof CASES)[number]['scenario']; doc: string }): string {
  const base = buildPrompt(refText, { id: c.scenario.id, title: c.scenario.concept, brief: c.scenario.brief, requiredText: c.scenario.requiredText });
  const ds = buildReport(c.doc).diagnostics.filter((d) => !d.cascade && d.severity !== 'info').slice(0, 8);
  const block = arm === 'raw'
    ? `Problems found: ${ds.map((d) => `${d.code}: ${d.message}`).join(' | ')}`
    : `Diagnostics (line:col code message → fix):\n${ds.map((d) => `${d.range.start.line}:${d.range.start.col} ${d.code} ${d.message}${d.suggestion ? ` → ${d.suggestion}` : d.hint ? ` → ${d.hint}` : ''}${d.fixes[0] ? ` [${d.fixes[0].description}]` : ''}`).join('\n')}`;
  return `${base}\n\nYour previous answer:\n\`\`\`\n${c.doc}\`\`\`\n${block}\nReturn the corrected complete document in ONE fenced block.`;
}
const jobs = () => { const j: { c: (typeof CASES)[number]; arm: (typeof ARMS)[number]; s: number }[] = []; for (const [ci, c] of CASES.entries()) for (let s = 0; s < samples; s++) for (let k = 0; k < 2; k++) j.push({ c, arm: ARMS[(k + ci + s) % 2]!, s }); return j; };
const sc = (c: (typeof CASES)[number]) => c.scenario;

if (process.argv[1]?.endsWith('stage3-275.ts')) {
  if (process.argv.includes('--plan')) {
    const tok = (a: (typeof ARMS)[number]) => CASES.reduce((n, c) => n + Math.ceil(repairPromptFor(a, c).length / 3.2), 0) * samples;
    console.log(JSON.stringify({ stage: 3, calls: CASES.length * 2 * samples, cases: CASES.map((c) => `${c.id}: ${c.trapClass}`), arms: ARMS, estimate: { label: 'ESTIMATE (chars/3.2 + ~12k client overhead per call)', inputTokens: (tok('raw') + tok('structured')) + 12000 * CASES.length * 2 * samples, outputTokens: CASES.length * 2 * samples * 300 }, model: 'claude-sonnet-5-5, medium effort, claude CLI', authorization: 'REQUIRED' }, null, 1)); process.exit(0);
  }
  const dry = process.argv.includes('--dry-run');
  if (!dry && (!process.argv.includes('--run') || !arg('authorized'))) { console.error('Refusing: use --plan, --dry-run, or --run with --authorized="<owner sentence>".'); process.exit(2); }
  const runId = dry ? 'dry' : arg('run-id'), base = join(dry ? mkdtempSync(join(tmpdir(), 's3-dry-')) : OUT, runId); mkdirSync(base, { recursive: true });
  const provider = dry ? { id: 'fake', async complete(p: string) { const c = CASES.find((x) => p.includes(x.scenario.brief))!; return { text: '```mdx2\n' + c.scenario.reference + '```', inputTokens: p.length >> 2, outputTokens: 100 }; } } : await (async () => { const { claudeCli, anthropicApi } = await import('../providers.ts'); return arg('provider', 'cli') === 'cli' ? claudeCli(arg('model', 'sonnet')) : anthropicApi(arg('model', 'claude-sonnet-5-5')); })();
  if (!dry) writeFileSync(join(base, 'AUTHORIZATION.txt'), `${new Date().toISOString()} ${createHash('sha256').update(arg('authorized')).digest('hex').slice(0, 12)} ${arg('authorized')}\n`);
  const max = +arg('max-calls', '36'); let calls = 0, fails = 0, skipped = 0; const res: any[] = [];
  for (const { c, arm, s } of jobs()) {
    const f = join(base, `${arm}-${c.id}-${s}.json`);
    if (existsSync(f)) { res.push(JSON.parse(readFileSync(f, 'utf8'))); skipped++; continue; }
    if (calls >= max) break;
    const prompt = repairPromptFor(arm, c); const t0 = Date.now();
    try { const r = await provider.complete(prompt); fails = 0; calls++; const ex = extract(r.text); const g: any = gradeProfile(ex.doc, 'canonical', sc(c));
      const row = { arm, case: c.id, trapClass: c.trapClass, sample: s, ok: !!g.taskSatisfied, clean: !!g.clean, syntaxValid: g.syntaxValid, semanticValid: g.semanticValid, warningFree: g.warningFree, failure: g.failure, inputTokens: r.inputTokens, outputTokens: r.outputTokens, promptChars: prompt.length, ms: Date.now() - t0, doc: ex.doc, raw: r.text, startedAt: new Date().toISOString(), provider: provider.id };
      const tmp = `${f}.tmp`; writeFileSync(tmp, JSON.stringify(row, null, 1)); renameSync(tmp, f); res.push(row); console.log(`${arm} ${c.id}#${s} ok=${row.ok} clean=${row.clean} in=${row.inputTokens} out=${row.outputTokens}`);
    } catch (e) { if (++fails >= 3) { console.error('stopped: 3 consecutive provider failures', String(e).slice(0, 200)); break; } }
  }
  const sum = (a: string) => { const r = res.filter((x) => x.arm === a); return { n: r.length, ok: r.filter((x) => x.ok).length, clean: r.filter((x) => x.clean).length, inTok: r.reduce((n, x) => n + x.inputTokens, 0), outTok: r.reduce((n, x) => n + x.outputTokens, 0) }; };
  console.log(JSON.stringify({ calls, skipped, raw: sum('raw'), structured: sum('structured') }));
}
