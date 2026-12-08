/** Phase 2.7.6.4 — benchmark protocol v2 (offline, fake provider; no model is ever called). v1 is frozen; v2 adds First-Pass Success, requirements in the repair prompt, explicit unverifiable list. */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { PROTOCOL_NAMES, briefFor, checkNextMD, runCell, scenarios, warningsOf } from '../benchmarks/ai-harness/run';
import { UNVERIFIABLE, REQUIREMENTS, verifyRequirements } from '../benchmarks/ai-harness/requirements';
import { fake } from '../benchmarks/ai-harness/providers';

const ref = (id: string) => {
  const hist = `benchmarks/expressiveness/implementations/nextmd/${id}/main.mdx2`;
  return readFileSync(existsSync(hist) ? hist : `benchmarks/ai-harness/calibration/heldout/${id}.mdx2`, 'utf8');
};
const run = JSON.parse(readFileSync('benchmarks/ai-harness/results/run-1796474812829.json', 'utf8')) as { cells: { tech: string; scenario: string; sample: number; outputs: string[] }[] };
const gen = (s: string, n: number) => run.cells.find((c) => c.tech === 'nextmd' && c.scenario === s && c.sample === n)!.outputs[0]!;
const SC = scenarios(); const sc = (id: string) => { const s = SC.find((x) => x.id === id)!; return { id, title: s.title, brief: 'BRIEF', requiredText: s.requiredText }; };
const fence = (d: string) => '```mdx2\n' + d + '```';
/** records every prompt sent and answers from a queue */
const seq = (docs: string[]) => { const prompts: string[] = []; let i = 0; return { prompts, p: fake((pr) => { prompts.push(pr); return fence(docs[Math.min(i++, docs.length - 1)]!); }) }; };

describe('versioning', () => {
  it('the two protocols are named and v1 is the default', async () => {
    expect(PROTOCOL_NAMES).toEqual({ 1: 'bench-protocol-1', 2: 'bench-protocol-2' });
    const c = await runCell(fake(() => fence(ref('B01'))), sc('B01'), 0, 0, 'REF'); expect(c.protocol).toBe(1); expect(c.firstPassSuccess).toBeUndefined(); expect(c.success).toBeUndefined();
  });
  it('html always runs v1', async () => { const c = await runCell(fake(() => '```html\n<body><p>Total revenue $48,250 +12.8% vs last month and plenty of text</p></body>```'), sc('B01'), 0, 0, 'REF', 'html', { protocol: 2 }); expect(c.protocol).toBe(1); });
});

describe('v1 is frozen: same repair prompt, same verdicts as before', () => {
  it('the v1 repair prompt is byte-identical to the historical template and carries no requirement text', async () => {
    const bad = '@card(widht=1) {\n  x\n}\n'; const s = seq([bad, ref('B01')]); await runCell(s.p, sc('B01'), 0, 1, 'REF');
    const chk = checkNextMD(bad, sc('B01').requiredText); const w = warningsOf(bad); const errs = [...new Set([...chk.errors.map((e) => e.replace(/^([\w-]+): /, 'error:$1: ')), ...w])];
    const expected = `${s.prompts[0]}\n\nYour previous answer:\n\`\`\`\n${bad}\`\`\`\nProblems found: ${[...errs.slice(0, 8), ...chk.missing.map((m) => `missing text "${m}"`)].join(' | ')}\nReturn the corrected complete document in ONE fenced block.`;
    expect(s.prompts[1]).toBe(expected); expect(s.prompts[1]).not.toContain('Requirements of the task');
  });
  it('a clean document with an omitted requirement ends the v1 round (no repair), exactly as before', async () => {
    const s = seq([gen('B01', 0)]); const c = await runCell(s.p, sc('B01'), 0, 2, 'REF'); expect(c.rounds).toBe(1); expect(s.prompts).toHaveLength(1); expect(c.firstTryPass).toBe(true);
  });
  it('First-Pass Clean / pass / cleanPass / warnings are identical in v1 and v2 for all 50 stored generations (repairs=0)', async () => {
    let n = 0;
    for (const c of run.cells.filter((x) => x.tech === 'nextmd')) { const a = await runCell(fake(() => fence(c.outputs[0]!)), sc(c.scenario), 0, 0, 'R'); const b = await runCell(fake(() => fence(c.outputs[0]!)), sc(c.scenario), 0, 0, 'R', 'nextmd', { protocol: 2 }); n++;
      if (c.scenario === 'B10') { const k = (e: string[]) => e.filter((m) => !/^missing:(Save|Cancel)$/.test(m)); expect([b.warnings, k(b.errors)]).toEqual([a.warnings, k(a.errors)]); }   // v2 checks B10's hidden Save/Cancel functionally (2.7.6.4.1)
      else expect([b.firstTryPass, b.pass, b.cleanPass, b.warnings, b.errors]).toEqual([a.firstTryPass, a.pass, a.cleanPass, a.warnings, a.errors]); }
    expect(n).toBe(50);
  }, 120000);
});

describe('v2: First-Pass Success, requirements in the repair prompt', () => {
  it('a clean document that omits a requirement is First-Pass Clean but NOT First-Pass Success, and triggers a repair', async () => {
    const s = seq([gen('B01', 0), ref('B01')]); const c = await runCell(s.p, sc('B01'), 0, 1, 'REF', 'nextmd', { protocol: 2 });
    expect(c.firstTryPass).toBe(true); expect(c.firstPassSuccess).toBe(false); expect(c.rounds).toBe(2); expect(c.success).toBe(true); expect(c.successRound).toBe(2); expect(s.prompts).toHaveLength(2);
  });
  it('the repair prompt lists the unmet requirement in task words, says no diagnostics were reported, and never contains the reference solution', async () => {
    const s = seq([gen('B01', 0), ref('B01')]); await runCell(s.p, sc('B01'), 0, 1, 'REF', 'nextmd', { protocol: 2 }); const p2 = s.prompts[1]!;
    expect(p2).toContain('Requirements of the task that the document does not meet yet:'); expect(p2).toContain('- at least one icon (SVG) in the card (manifest minSvgs=1)'); expect(p2).toContain('Problems found: none reported by the validator');
    for (const line of ref('B01').split('\n').filter((l) => l.trim().length > 25)) expect(p2.includes(line)).toBe(false);                 // no line of the reference leaks (the model's own previous answer is the only document in the prompt)
  });
  it('functional failures are described too (an unbound control)', async () => {
    const doc = ref('B02').replace(/bind=\w+, ?/g, '').replace(/, ?bind=\w+/g, ''); const s = seq([doc, ref('B02')]); const c = await runCell(s.p, sc('B02'), 0, 1, 'REF', 'nextmd', { protocol: 2 });
    expect(c.firstPassSuccess).toBe(false); expect(s.prompts[1]).toContain('accepts input'); expect(c.requirements!.functional.total).toBeGreaterThan(0);
  });
  it('the reference is a First-Pass Success in round 1 (no repair call)', async () => {
    const s = seq([ref('B02')]); const c = await runCell(s.p, sc('B02'), 0, 2, 'REF', 'nextmd', { protocol: 2 }); expect(c).toMatchObject({ firstPassSuccess: true, success: true, successRound: 1, rounds: 1 }); expect(s.prompts).toHaveLength(1);
  });
  it('a document that never meets the requirements ends unsuccessful after the repair budget', async () => {
    const s = seq([gen('B01', 0)]); const c = await runCell(s.p, sc('B01'), 0, 2, 'REF', 'nextmd', { protocol: 2 }); expect(c).toMatchObject({ firstPassSuccess: false, success: false, successRound: 0, rounds: 3 });
  });
});

describe('unverifiable requirements are explicit and never approved automatically', () => {
  it('every scenario lists at least one, each with a reason, and none shares an id with a verifiable requirement', () => {
    for (const s of SC) { const u = UNVERIFIABLE[s.id] ?? []; expect(u.length, s.id).toBeGreaterThan(0); expect(u.every((x) => x.reason.length > 10 && x.text.length > 5)).toBe(true); const ids = new Set((REQUIREMENTS[s.id] ?? []).map((r) => r.id)); expect(u.some((x) => ids.has(x.id))).toBe(false); }
  });
  it('they are carried in every cell and never counted as met', async () => {
    const c = await runCell(fake(() => fence(ref('B02'))), sc('B02'), 0, 0, 'REF', 'nextmd', { protocol: 2 }); const r = c.requirements!;
    expect(r.unverifiable.map((x) => x.id)).toEqual(UNVERIFIABLE.B02!.map((x) => x.id)); expect(r.total).toBe(REQUIREMENTS.B02!.length); expect(r.met).toBe(r.total);       // met/total are over verifiable items only
    expect(verifyRequirements('B02', ref('B02')).results.map((x) => x.id)).not.toContain('visual-fidelity');
  });
});

describe('functional checks (calibration and falsifiability)', () => {
  it('historical references B01–B05, B08, B10 meet every structural and functional requirement', () => { for (const id of ['B01', 'B02', 'B03', 'B04', 'B05', 'B08', 'B10']) expect(verifyRequirements(id, ref(id)).unmet, id).toEqual([]); });
  it('B06 / B07 / B09 historical reference gaps are pinned (the references implement only part of their manifests)', () => {
    expect(verifyRequirements('B06', ref('B06')).unmet).toEqual(['sold-out']);
    expect(verifyRequirements('B07', ref('B07')).unmet).toEqual(['reusable', 'navigation-switches']);
    expect(verifyRequirements('B09', ref('B09')).unmet).toEqual(['button-variants', 'input-error', 'badge', 'custom-component']);
  });
  it('the checks fail on the omission they describe', () => {
    const doc = (s: string) => verifyRequirements('B10', s).results.find((r) => r.id === 'hidden-content')!.ok;
    expect(doc(ref('B10'))).toBe(true); expect(doc(ref('B10').replace(/click=newOpen = true/, ''))).toBe(false);                               // the button does nothing
    expect(verifyRequirements('B06', ref('B06').replace(/@toggle\("In stock only", bind=onlyStock\)/, '@toggle("In stock only")')).unmet).toContain('in-stock-toggles');   // unbound toggle
  });
});

describe('the task statement (brief)', () => {
  it('v1 is the historical template, including its defect: B01–B06 manifests have no design.theme/layout', () => {
    expect(briefFor('B07', 1)).toMatch(/^Settings application\. Theme: neutral light application, accent #2563eb\. Layout: sidebar with sections/); expect(briefFor('B01', 1)).toBe('Financial card. Theme: undefined. Layout: undefined.');
  });
  it('v2 renders the whole scenario spec, never "undefined", and no reference solution', () => {
    for (const s of SC) { const b = briefFor(s.id, 2); expect(b, s.id).not.toContain('undefined'); expect(b).toContain('Design:'); expect(b.length).toBeGreaterThan(120); for (const line of ref(s.id).split('\n').filter((l) => l.trim().length > 30)) expect(b.includes(line)).toBe(false); }
    expect(briefFor('B01', 2)).toContain('iconChip: 40px circle'); expect(briefFor('B02', 2)).toContain('Incorrect email or password'); expect(briefFor('B02', 2)).toContain('Interactive elements: at least 6.');
    expect(briefFor('B07', 2)).toContain('The result must demonstrate: side navigation; sections; text inputs'); expect(briefFor('B08', 2)).toContain('clipping');
  });
  it('v2 asks for what the verifiable requirements check (traceability: the facts they rely on are in the brief)', () => {
    expect(briefFor('B01', 2)).toMatch(/icon/i); expect(briefFor('B02', 2)).toMatch(/disabled/i); expect(briefFor('B02', 2)).toMatch(/invalid/i); expect(briefFor('B03', 2)).toMatch(/area chart/i); expect(briefFor('B06', 2)).toMatch(/sold out/i);
    expect(briefFor('B07', 2)).toMatch(/disabled states/); expect(briefFor('B07', 2)).toMatch(/checkboxes/); expect(briefFor('B08', 2)).toMatch(/masks/); expect(briefFor('B09', 2)).toMatch(/variants/); expect(briefFor('B10', 2)).toMatch(/modal/i);
  });
});
