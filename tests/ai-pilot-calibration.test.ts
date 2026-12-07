/** Phase 2.7.6.4.1 — calibration of the v2 pilot scenarios (B02, B05, B08, B10), offline: references, incomplete and deliberately broken implementations, repair trigger, determinism, v1 preserved. No model is called. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkNextMD, runCell, scenarios, warningsOf, briefFor } from '../benchmarks/ai-harness/run';
import { HIDDEN_TEXT, UNVERIFIABLE, hiddenTextOf, verifyRequirements } from '../benchmarks/ai-harness/requirements';
import { fake } from '../benchmarks/ai-harness/providers';

const PILOT = ['B02', 'B05', 'B08', 'B10'] as const; const SC = scenarios();
const ref = (id: string) => readFileSync(`benchmarks/expressiveness/implementations/nextmd/${id}/main.mdx2`, 'utf8');
const sc = (id: string) => { const s = SC.find((x) => x.id === id)!; return { id, title: s.title, brief: briefFor(id, 2), requiredText: s.requiredText }; };
const fence = (d: string) => '```mdx2\n' + d + '```';
const seq = (docs: string[]) => { const prompts: string[] = []; let i = 0; return { prompts, p: fake((pr) => { prompts.push(pr); return fence(docs[Math.min(i++, docs.length - 1)]!); }) }; };
const cell = (id: string, doc: string, repairs = 0, protocol: 1 | 2 = 2) => runCell(fake(() => fence(doc)), sc(id), 0, repairs, 'REF', 'nextmd', { protocol });
const rm = (doc: string, re: RegExp | string, to = '') => { const o = doc.replace(re, to); expect(o, `mutation did not apply: ${String(re)}`).not.toBe(doc); return o; };

/** incomplete = the document is clean (no diagnostic, required text present) but omits a mandatory feature */
const INCOMPLETE: Record<string, { name: string; doc: string; unmet: string[] }[]> = {
  B02: [
    { name: 'password error not shown as invalid', doc: rm(ref('B02'), 'error="Incorrect email or password"', 'helperText="Incorrect email or password"'), unmet: ['invalid'] },
    { name: 'SSO button not disabled', doc: rm(ref('B02'), ', disabled=true'), unmet: ['disabled'] },
    { name: 'Email field not bound (read-only)', doc: rm(ref('B02'), '@input("Email", bind=email)', '@input("Email", placeholder="ana@nimbus.dev")'), unmet: ['email-editable'] },
  ],
  B05: [
    { name: 'no scrolling area', doc: rm(rm(ref('B05'), /@scrollarea\(direction=y, height=1200, grow=1\)/, '@column(h=1200, grow=1)'), /@scrollarea\(direction=y\)/, '@column'), unmet: ['scroll'] },
    { name: 'composer not bound', doc: rm(ref('B05'), ', bind=draft'), unmet: ['composer-types'] },
  ],
  B08: [
    { name: 'no clipping', doc: rm(ref('B08'), ', clip="panel"'), unmet: ['clip-or-mask'] },
    { name: 'no shadow', doc: rm(ref('B08'), ', shadow=[0, 6, 12, "#00000066"]'), unmet: ['shadow'] },
    { name: 'no path', doc: rm(ref('B08'), /\n  @path\([^\n]*/), unmet: ['path'] },
  ],
  B10: [
    { name: 'New order button does nothing (modal never opens)', doc: rm(ref('B10'), ', click=newOpen = true'), unmet: ['hidden-content'] },
    { name: 'sidebar navigation is inert', doc: rm(ref('B10'), ', click=page = "orders"'), unmet: ['navigation-switches'] },
  ],
};
const BROKEN = [
  { name: 'syntax error', doc: '@card(widht=1\n' }, { name: 'unknown component', doc: ref('B02') + '\n@frobnicate("x")\n' }, { name: 'bind to an undeclared variable', doc: ref('B02').replace('@input("Email", bind=email)', '@input("Email", bind=nope)') },
];

describe('hidden content (B10): verified where it can appear, not weakened', () => {
  it('the texts stay mandatory: the scenario still requires them and v2 checks them functionally', () => {
    expect(SC.find((s) => s.id === 'B10')!.requiredText).toEqual(expect.arrayContaining(['Save', 'Cancel'])); expect(HIDDEN_TEXT.B10!.texts).toEqual(['Save', 'Cancel']); expect(hiddenTextOf('B10')).toEqual(['Save', 'Cancel']);
    expect(verifyRequirements('B10', ref('B10')).results.find((r) => r.id === 'hidden-content')).toMatchObject({ ok: true, kind: 'functional' });
  });
  it('a document without a way to reveal Save and Cancel fails the requirement (and the static check alone would not have caught it)', () => {
    const doc = rm(rm(ref('B10'), /\n@modal\([\s\S]*$/, '\n'), ', click=newOpen = true'); expect(verifyRequirements('B10', doc).unmet).toContain('hidden-content');
  });
  it('text that is only visible in a section the user must navigate to is not accepted as the modal (the reveal action is what is exercised)', () => {
    const doc = rm(ref('B10'), ', click=newOpen = true'); expect(verifyRequirements('B10', doc).results.find((r) => r.id === 'hidden-content')!.ok).toBe(false);
  });
  it('v1 keeps its historical result on the B10 reference (missing Save/Cancel), v2 does not report them as missing text', async () => {
    const a = await cell('B10', ref('B10'), 0, 1); const b = await cell('B10', ref('B10'), 0, 2);
    expect(a.errors).toEqual(['missing:Save', 'missing:Cancel']); expect(a.pass).toBe(false); expect(b.errors).toEqual([]); expect(b).toMatchObject({ pass: true, verdict: 'verified-success', success: true });
  });
  it('the v2 prompt tells the model that Save and Cancel live in a hidden element; other scenarios and v1 do not carry that sentence', async () => {
    const s10 = seq([ref('B10')]); await runCell(s10.p, sc('B10'), 0, 0, 'REF', 'nextmd', { protocol: 2 }); expect(s10.prompts[0]).toContain('live in an element that starts hidden');
    const s1 = seq([ref('B10')]); await runCell(s1.p, sc('B10'), 0, 0, 'REF', 'nextmd', { protocol: 1 }); expect(s1.prompts[0]).not.toContain('starts hidden');
    const s2 = seq([ref('B02')]); await runCell(s2.p, sc('B02'), 0, 0, 'REF', 'nextmd', { protocol: 2 }); expect(s2.prompts[0]).not.toContain('starts hidden');
  });
});

describe.each(PILOT)('%s: references, incomplete and broken implementations', (id) => {
  it('the reference satisfies its manifest: clean, required text present, every verifiable requirement and functional check met → verified success in round 1', async () => {
    const c = await cell(id, ref(id)); const r = verifyRequirements(id, ref(id));
    expect(r.unmet).toEqual([]); expect(warningsOf(ref(id))).toEqual([]);
    expect(c).toMatchObject({ pass: true, cleanPass: true, firstTryPass: true, firstPassSuccess: true, success: true, successRound: 1, rounds: 1, verdict: 'verified-success', firstPassVerdict: 'verified-success' });
  });
  it.each(INCOMPLETE[id]!.map((x) => [x.name, x] as const))('incomplete — %s: clean (v1 would accept it) but a mandatory requirement fails', async (_n, x) => {
    const c = await cell(id, x.doc); expect(warningsOf(x.doc)).toEqual([]); expect(checkNextMD(x.doc, sc(id).requiredText.filter((t) => !hiddenTextOf(id).includes(t))).ok).toBe(true);
    expect(c.requirements!.unmet).toEqual(x.unmet); expect(c.requirements!.status.failedRequirements).toEqual(x.unmet);
    expect(c).toMatchObject({ cleanPass: true, firstPassSuccess: false, success: false, verdict: 'failed-requirements', firstPassVerdict: 'failed-requirements' });
    const v1 = await cell(id, x.doc, 0, 1); expect(v1.firstTryPass || id === 'B10').toBe(true);                                                // the historical metric accepts it (B10: only its known missing-text gap differs)
  });
  it.each(BROKEN.map((x) => [x.name, x] as const))('deliberately broken — %s: failed validation, never a success', async (_n, x) => {
    const c = await cell(id, x.doc); expect(c).toMatchObject({ firstPassSuccess: false, success: false, verdict: 'failed-validation' }); expect(c.cleanPass).toBe(false);
  });
});

describe('a clean document with failed mandatory requirements triggers v2 repair (never ends successfully)', () => {
  it.each(PILOT.map((id) => [id, INCOMPLETE[id]![0]!] as const))('%s: round 1 incomplete → repair prompt with the requirement, round 2 reference → success in round 2', async (id, x) => {
    const s = seq([x.doc, ref(id)]); const c = await runCell(s.p, sc(id), 0, 2, 'REF', 'nextmd', { protocol: 2 });
    expect(c).toMatchObject({ firstTryPass: true, firstPassSuccess: false, firstPassVerdict: 'failed-requirements', success: true, successRound: 2, rounds: 2, verdict: 'verified-success' });
    expect(s.prompts).toHaveLength(2); expect(s.prompts[1]).toContain('Requirements of the task that the document does not meet yet:'); expect(s.prompts[1]).toContain('Problems found: none reported by the validator');
    for (const u of x.unmet) expect(s.prompts[1]).toContain(`- ${verifyRequirements(id, x.doc).results.find((r) => r.id === u)!.text}`);
    for (const line of ref(id).split('\n').filter((l) => l.trim().length > 40)) expect(s.prompts[1]!.includes(line) && !x.doc.includes(line)).toBe(false);   // the reference solution is never leaked
  });
  it.each(PILOT.map((id) => [id, INCOMPLETE[id]![0]!] as const))('%s: if the model never fixes it, the cell ends unsuccessful after the repair budget (3 calls)', async (id, x) => {
    const c = await cell(id, x.doc, 2); expect(c).toMatchObject({ success: false, successRound: 0, rounds: 3, verdict: 'failed-requirements' });
  });
});

describe('verified success, failed requirements and unverified mandatory requirements are three separate things', () => {
  it.each(PILOT)('%s: the cell reports them separately and the unverified ones never count as met', async (id) => {
    const c = await cell(id, INCOMPLETE[id]![0]!.doc); const r = c.requirements!;
    expect(r.status.unverifiedMandatory).toEqual(UNVERIFIABLE[id]!.map((u) => u.id)); expect(r.status.unverifiedMandatory.length).toBeGreaterThan(0);
    expect(r.status.failedRequirements.filter((f) => r.status.unverifiedMandatory.includes(f))).toEqual([]); expect(r.met + r.unmet.length).toBe(r.total);          // met + failed = verifiable only
    expect(r.status.coverage).toBeGreaterThan(0.5); expect(r.status.coverage).toBeLessThan(1); expect(r.unverifiable.every((u) => u.reason.length > 10)).toBe(true);
  });
  it('a verified success still lists what it did not verify (no automatic approval of the rest)', async () => {
    const c = await cell('B08', ref('B08')); expect(c.verdict).toBe('verified-success'); expect(c.requirements!.status.unverifiedMandatory).toEqual(['composition-quality', 'scales-with-viewport', 'hit-testing']);
  });
});

describe('determinism and v1 preservation', () => {
  const all = PILOT.flatMap((id) => [{ id, doc: ref(id) }, ...INCOMPLETE[id]!.map((x) => ({ id, doc: x.doc })), ...BROKEN.map((x) => ({ id, doc: x.doc }))]);
  it('evaluating the same document twice (and in another order) gives byte-identical reports', async () => {
    const strip = (c: any) => JSON.stringify({ ...c, ms: 0 }); const a = await Promise.all(all.map((x) => cell(x.id, x.doc))); const b = await Promise.all([...all].reverse().map((x) => cell(x.id, x.doc)));
    expect(a.map(strip)).toEqual([...b].reverse().map(strip)); for (const x of all.slice(0, 6)) expect(JSON.stringify(verifyRequirements(x.id, x.doc))).toBe(JSON.stringify(verifyRequirements(x.id, x.doc)));
  }, 120000);
  it('v1 flags are unchanged by v2 for every non-hidden-text document (B02, B05, B08 all fixtures; B10 modulo the known missing text)', async () => {
    for (const x of all) { const a = await cell(x.id, x.doc, 0, 1), b = await cell(x.id, x.doc, 0, 2); const known = (e: string[]) => e.filter((m) => !(x.id === 'B10' && /^missing:(Save|Cancel)$/.test(m)));
      expect([b.firstTryPass === a.firstTryPass || x.id === 'B10', b.warnings, known(b.errors)]).toEqual([true, a.warnings, known(a.errors)]); expect(a.protocol).toBe(1); expect(a.verdict).toBeUndefined(); }
  }, 120000);
});
