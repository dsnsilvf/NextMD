/** Phase 2.7.6.3.5 — structured requirement verification in the AI harness. Offline: no model; stored generations and the scenario references only. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { REQUIREMENTS, verifyRequirements } from '../benchmarks/ai-harness/requirements';
import { checkNextMD, runCell, scenarios, warningsOf } from '../benchmarks/ai-harness/run';
import { fake } from '../benchmarks/ai-harness/providers';

const ref = (id: string) => readFileSync(`benchmarks/expressiveness/implementations/nextmd/${id}/main.mdx2`, 'utf8');
const run = JSON.parse(readFileSync('benchmarks/ai-harness/results/run-1796474812829.json', 'utf8')) as { cells: { tech: string; scenario: string; sample: number; outputs: string[] }[] };
const gen = (s: string, n: number) => run.cells.find((c) => c.tech === 'nextmd' && c.scenario === s && c.sample === n)!.outputs[0]!;
const SC = scenarios();

describe('requirement tables', () => {
  it('every scenario B01–B10 has requirements, each with a unique id and a human text', () => {
    for (const s of SC) { const rs = REQUIREMENTS[s.id]!; expect(rs?.length, s.id).toBeGreaterThan(0); expect(new Set(rs.map((r) => r.id)).size).toBe(rs.length); expect(rs.every((r) => r.text.length > 5)).toBe(true); }
  });
  it('an empty document meets nothing (every requirement is falsifiable)', () => {
    for (const s of SC) { const r = verifyRequirements(s.id, '@text("x")\n'); expect(r.met, s.id).toBe(0); expect(r.unmet).toHaveLength(r.total); }
  });
  it('an unknown scenario has no requirements and fails nothing', () => { expect(verifyRequirements('B99', '@text("x")')).toMatchObject({ total: 0, met: 0, unmet: [] }); });
});

describe('the scenario references (calibration)', () => {
  const FULL = ['B01', 'B02', 'B03', 'B04', 'B05', 'B08', 'B10'];
  it.each(FULL)('%s: the reference meets every requirement', (id) => { expect(verifyRequirements(id, ref(id)).unmet).toEqual([]); });
  it('B06, B07 and B09 historical references are themselves incomplete against their manifests (documented, pinned)', () => {
    expect(verifyRequirements('B06', ref('B06')).unmet).toEqual(['sold-out']);
    expect(verifyRequirements('B07', ref('B07')).unmet).toEqual(['reusable', 'navigation-switches']);
    expect(verifyRequirements('B09', ref('B09')).unmet).toEqual(['button-variants', 'input-error', 'badge', 'custom-component']);
  });
  it('adding the missing feature flips exactly that requirement', () => {
    const base = '@state a = ""\n@form(submit=a = "x") {\n  @input("A", bind=a)\n}\n';
    expect(verifyRequirements('B09', base).results.find((r) => r.id === 'input-error')!.ok).toBe(false);
    expect(verifyRequirements('B09', base.replace('bind=a)', 'bind=a, error=len(a) == 0 ? "Required" : "")')).results.find((r) => r.id === 'input-error')!.ok).toBe(true);
    const sso = (attr: string) => `@button("Continue with SSO"${attr})\n`; const d = (s: string) => verifyRequirements('B02', s).results.find((r) => r.id === 'disabled')!.ok;
    expect(d(sso(''))).toBe(false); expect(d(sso(', disabled=true'))).toBe(true);
  });
});

describe('recorded generations: silent failures the old harness could not see', () => {
  it('B01#0 is clean and has the required text, but has no icon', () => {
    const doc = gen('B01', 0), s = SC.find((x) => x.id === 'B01')!;
    expect(checkNextMD(doc, s.requiredText).ok && warningsOf(doc).length === 0).toBe(true); expect(verifyRequirements('B01', doc).unmet).toEqual(['icon']);
  });
  it('B02#0: the SSO button is not disabled and the password error only appears after submit', () => { const u = verifyRequirements('B02', gen('B02', 0)).unmet; expect(u).toContain('disabled'); expect(u).toContain('invalid'); });
  it('B07#0 uses switches only: no checkbox, no validation message', () => { const u = verifyRequirements('B07', gen('B07', 0)).unmet; expect(u).toContain('checkboxes'); expect(u).toContain('validation'); });
  it('over every stored B01–B10 generation: counts are pinned and deterministic', () => {
    const req = Object.fromEntries(SC.map((s) => [s.id, s.requiredText])); let docs = 0, clean = 0, silent = 0, all = 0;
    for (const c of run.cells.filter((x) => x.tech === 'nextmd')) { const d = c.outputs[0]!; const isClean = checkNextMD(d, req[c.scenario]!).ok && warningsOf(d).length === 0; const r = verifyRequirements(c.scenario, d); expect(verifyRequirements(c.scenario, d)).toEqual(r);
      docs++; if (isClean) clean++; if (!r.unmet.length) all++; if (isClean && r.unmet.length) silent++; }
    expect({ docs, clean, all, silent }).toEqual({ docs: 50, clean: 21, all: 20, silent: 13 });   // 2.7.6.8.1: B09#0 `: binding` (clean 20→21, silent 13→14); 2.7.6.9: B05#0 & B05#1 validly used @theme breakpoints (all 18→20, silent 14→13; clean unchanged)
  });
});

describe('runCell integration: reporting only, classification unchanged', () => {
  const sc = (id: string) => { const s = SC.find((x) => x.id === id)!; return { id, title: s.title, brief: 'b', requiredText: s.requiredText }; };
  it('a clean document with an omitted feature is a silent failure in the report, yet pass/firstTryPass/cleanPass are exactly what they were', async () => {
    const doc = gen('B01', 0); const c = await runCell(fake(() => '```mdx2\n' + doc + '```'), sc('B01'), 0, 0, 'REF');
    expect(c.pass).toBe(true); expect(c.firstTryPass).toBe(true); expect(c.cleanPass).toBe(true);                                     // unchanged: the old harness' verdict
    expect(c.requirements).toMatchObject({ total: 1, met: 0, unmet: ['icon'], firstTryMet: 0, silentFailure: true, firstTrySilentFailure: true });
  });
  it('the reference is not a silent failure', async () => {
    const c = await runCell(fake(() => '```mdx2\n' + ref('B02') + '```'), sc('B02'), 0, 0, 'REF'); expect(c.requirements).toMatchObject({ unmet: [], silentFailure: false, firstTrySilentFailure: false }); expect(c.firstTryPass).toBe(true);
  });
  it('first-pass metrics are kept apart from the final ones across a repair', async () => {
    let n = 0; const c = await runCell(fake(() => '```mdx2\n' + (n++ === 0 ? gen('B01', 0) : ref('B01')) + '```'), sc('B01'), 0, 1, 'REF');
    expect(c.rounds).toBe(1); expect(c.requirements!.firstTryUnmet).toEqual(['icon']);                                               // clean first try: no repair round was triggered
  });
  it('the html technology carries no requirements field', async () => {
    const c = await runCell(fake(() => '```html\n<body><p>Total revenue $48,250 +12.8% vs last month, with enough text</p></body>```'), sc('B01'), 0, 0, 'REF', 'html'); expect(c.requirements).toBeUndefined();
  });
});
