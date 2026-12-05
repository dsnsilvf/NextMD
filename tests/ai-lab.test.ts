import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { grade, extract } from '../benchmarks/ai-harness/lab/grade.ts';
import { run, summarise, type Provider } from '../benchmarks/ai-harness/lab/runner.ts';

const OK = '@badge("Hello")\n', BAD = '@canvas(100, 100) {\n@circle(50, 50, 20, bg="#f00")\n}\n';
describe('lab grading separates metrics', () => {
  it('valid + clean', () => { const g = grade(OK, ['Hello']); expect(g).toMatchObject({ syntaxValid: true, semanticValid: true, noWarnings: true, requirementsMet: true, legacyClean: true, functional: null, visual: null }); });
  it('warning-only document: syntax/semantic valid, not clean, class recorded', () => { const g = grade(BAD, []); expect(g.syntaxValid && g.semanticValid).toBe(true); expect(g.noWarnings).toBe(false); expect(g.warningClasses['property-ignored']).toBe(1); expect(g.legacyClean).toBe(false); });
  it('syntax error is separated from semantic', () => { const g = grade('@accordion("Q") { Yes }\n', []); expect(g.syntaxValid).toBe(false); });
  it('missing text splits absent-from-source vs hidden-by-state', () => { const g = grade('@state s = false\n@if s {\n@badge("Hidden")\n}\n', ['Hidden', 'Nowhere']); expect(g.missingHiddenByState).toEqual(['Hidden']); expect(g.missingAbsentFromSource).toEqual(['Nowhere']); });
  it('extraction records fence count and falls back to raw text', () => { expect(extract('```mdx2\nA\n```\n```\nB\n```').fences).toBe(2); expect(extract('plain').extracted).toBe(false); });
});
describe('lab runner persists every call and resumes', () => {
  const tasks = [{ id: 'T1', title: 't', brief: 'b', requiredText: ['Hello'] }, { id: 'T2', title: 't', brief: 'b', requiredText: ['Hello'] }];
  const mk = (answers: string[], fail?: { at: number }) => { let n = 0; const p: Provider = { id: 'fake', async complete() { if (fail && n === fail.at) { n++; throw new Error('interrupted'); } const a = answers[n++ % answers.length]!; return { text: '```mdx2\n' + a + '```', inputTokens: 10, outputTokens: 2 }; } }; return { p, count: () => n }; };
  const read = () => 'REF';
  it('an interruption keeps earlier evidence and a re-run only does the remaining calls', async () => {
    const root = mkdtempSync(join(tmpdir(), 'lab-'));
    const a = mk([OK]);
    const base = { root, runId: 'r1', configs: [{ name: 'c', reference: 'x', temperature: null }], tasks, samples: 2, repairs: 1, maxCalls: 99, read };
    await expect(run({ ...base, provider: mk([OK], { at: 2 }).p })).rejects.toThrow('interrupted');
    expect(readdirSync(join(root, 'r1', 'c')).length).toBeGreaterThanOrEqual(2);       // evidence of earlier cells survived
    const r = await run({ ...base, provider: a.p });
    expect(r.skipped).toBe(2); expect(r.calls).toBe(2);                                  // 4 cells x 1 round total; 2 were already stored
    expect(summarise(join(root, 'r1')).c!.cells).toBe(4);
    const f = JSON.parse(readFileSync(join(root, 'r1', 'c', 'T1-0', 'round-0.json'), 'utf8'));
    expect(f.prompt).toContain('TASK:'); expect(f.raw).toContain('```'); expect(f.grade.legacyClean).toBe(true); expect(f.provider).toBe('fake');
  });
  it('repairs a failing first round and stores both', async () => {
    const root = mkdtempSync(join(tmpdir(), 'lab-'));
    await run({ root, runId: 'r2', provider: mk([BAD, OK]).p, configs: [{ name: 'c', reference: 'x', temperature: null }], tasks: [tasks[0]!], samples: 1, repairs: 1, maxCalls: 9, read });
    const rounds = readdirSync(join(root, 'r2', 'c', 'T1-0')).filter((f) => f.startsWith('round-')); expect(rounds.length).toBe(2);
    const s = summarise(join(root, 'r2')).c!; expect(s.firstTryLegacyClean).toBe(0); expect(s.firstTrySemanticValid).toBe(1); expect(s.finalLegacyClean).toBe(1);
  });
  it('maxCalls stops the run without losing stored rounds', async () => {
    const root = mkdtempSync(join(tmpdir(), 'lab-'));
    const r = await run({ root, runId: 'r3', provider: mk([OK]).p, configs: [{ name: 'c', reference: 'x', temperature: null }], tasks, samples: 2, repairs: 0, maxCalls: 1, read });
    expect(r.stopped).toBe(true); expect(r.calls).toBe(1);
  });
});

import { CHALLENGES, runChallenge } from '../benchmarks/ai-harness/lab/challenges.ts';
describe('micro-challenges: references pass, observed-failure traps fail', () => {
  for (const c of CHALLENGES) {
    it(`${c.id} ${c.concept}`, () => {
      expect(runChallenge(c, c.reference).clean, `reference ${c.id}`).toBe(true);
      expect(runChallenge(c, c.trap).clean, `trap ${c.id} (${c.trapClass})`).toBe(false);
    });
  }
});

import { SCENARIOS } from '../benchmarks/ai-harness/lab/scenarios.ts';
import { gradeProfile } from '../benchmarks/ai-harness/lab/profile-grade.ts';
import { convert, type ProfileName } from '../experiments/authoring-profiles/index.ts';
describe('dual-syntax scenarios: references pass in every syntax; observed-failure traps fail', () => {
  for (const s of SCENARIOS) {
    it(`${s.id} ${s.concept}`, () => {
      for (const syn of ['canonical', 'human', 'compact'] as const) {
        const doc = syn === 'canonical' ? s.reference : convert(s.reference, 'canonical', syn as ProfileName).text; const g = gradeProfile(doc, syn, s);
        expect(g.clean, `${syn}: ${g.failure} ${JSON.stringify(g.categories)}`).toBe(true);
      }
      for (const t of s.traps) { const syn = /human|Human/.test(t.class) ? 'human' : 'canonical'; const g = gradeProfile(t.src, syn, s); expect(g.clean, `trap "${t.class}" must fail`).toBe(false); }
    });
  }
  it('a profile document with naming violations is NOT clean even though its task is satisfied (no hidden repair); silent failures are flagged', () => {
    const s = SCENARIOS[0]!; const g = gradeProfile('@canvas(200, 200) {\n  @circle(100, 100, 40, fill="#e11d48")\n}\n', 'human', s); expect(g.taskSatisfiedLenient).toBe(true);   // positional-only: conformant
    const g2 = gradeProfile('@box(bg="red")', 'human', { check: () => null, requiredText: [] }); expect(g2.taskSatisfiedLenient).toBe(true); expect(g2.profileConformant).toBe(false); expect(g2.clean).toBe(false);
    const g3 = gradeProfile('@badge("Items: {{ n }}")\n', 'canonical', { check: (e) => (e.text().includes('{{') ? 'literal braces' : null), requiredText: [] }); expect(g3.silentFailure).toBe(false); expect(g3.warningFree).toBe(false);   // 2.7.5: the interpolation trap now raises `interpolation-in-string`, so it is no longer SILENT
  });
});
