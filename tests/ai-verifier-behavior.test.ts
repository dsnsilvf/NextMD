/** Phase 2.7.6.9 (Task A.4) — behavioral verifier fixtures for B03 responsive, B04 cards, B09 card, and B07 navigation. Offline only. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { cardLike, contextOf, verifyRequirements } from '../benchmarks/ai-harness/requirements';

const readRun = (file: string) =>
  JSON.parse(readFileSync(`benchmarks/ai-harness/results/${file}`, 'utf8')) as {
    cells: { scenario: string; sample: number; outputs: string[] }[];
  };
const out0 = (file: string, scenario: string, sample = 0) =>
  readRun(file).cells.find((c) => c.scenario === scenario && c.sample === sample)!.outputs[0]!;

describe('Task A.4 — behavioral verifier calibration (B03 responsive, B04 cards, B09 card, B07 nav)', () => {
  it('(i) historical and calibrated references for B03, B04, B09 keep expected results', () => {
    const histB03 = readFileSync('benchmarks/expressiveness/implementations/nextmd/B03/main.mdx2', 'utf8');
    const histB04 = readFileSync('benchmarks/expressiveness/implementations/nextmd/B04/main.mdx2', 'utf8');
    const histB09 = readFileSync('benchmarks/expressiveness/implementations/nextmd/B09/main.mdx2', 'utf8');
    const calB09 = readFileSync('benchmarks/ai-harness/calibration/B09.mdx2', 'utf8');

    expect(verifyRequirements('B03', histB03).unmet).toEqual([]);
    expect(verifyRequirements('B04', histB04).unmet).toEqual([]);
    expect(verifyRequirements('B09', calB09).unmet).toEqual([]);
    // Historical B09 still passes `card` while retaining its documented missing requirements
    expect(verifyRequirements('B09', histB09).results.find((r) => r.id === 'card')!.ok).toBe(true);
    expect(verifyRequirements('B09', histB09).unmet).toEqual(['button-variants', 'input-error', 'badge', 'custom-component']);
  });

  it('(ii) Neon high and Carbon round-1 outputs on B03 and B04 now pass responsive and cards (unmet = [])', () => {
    for (const file of ['run-1796742217460.json', 'run-1796743372618.json']) {
      expect(verifyRequirements('B03', out0(file, 'B03', 0)).unmet, `${file} B03`).toEqual([]);
      expect(verifyRequirements('B04', out0(file, 'B04', 0)).unmet, `${file} B04`).toEqual([]);
    }
    // Also verify Neon medium B03#1 and B04#0/#1, and Sonnet-agy B03#0
    expect(verifyRequirements('B03', out0('run-1796740551332.json', 'B03', 1)).unmet).toEqual([]);
    expect(verifyRequirements('B04', out0('run-1796740551332.json', 'B04', 0)).unmet).toEqual([]);
    expect(verifyRequirements('B04', out0('run-1796740551332.json', 'B04', 1)).unmet).toEqual([]);
    expect(verifyRequirements('B03', out0('run-1796743659939.json', 'B03', 0)).unmet).toEqual([]);
  });

  it('(iii) Neon medium B09#1 (and Neon low B09#0) pass card via shared cardLike; Sonnet B07#0 passes navigation via component-forwarded buttons', () => {
    const neonMedB09 = out0('run-1796740551332.json', 'B09', 1);
    expect(cardLike(contextOf(neonMedB09))).toBeGreaterThanOrEqual(1);
    expect(verifyRequirements('B09', neonMedB09).unmet).toEqual([]);

    const neonLowB09 = out0('run-1796741391174.json', 'B09', 0);
    expect(cardLike(contextOf(neonLowB09))).toBeGreaterThanOrEqual(1);
    expect(verifyRequirements('B09', neonLowB09).unmet).toEqual([]);

    // Sonnet-agy B07#0 uses `@component NavItem(label, target) { @button(..., click=section = target) }`
    const sonnetB07 = out0('run-1796743659939.json', 'B07', 0);
    expect(verifyRequirements('B07', sonnetB07).results.find((r) => r.id === 'navigation')!.ok).toBe(true);
    // Hydrogen B07#0 has malformed `section = "Profile"` named arg (no valid click action) and still fails navigation
    const hydroB07 = out0('run-1796743568797.json', 'B07', 0);
    expect(verifyRequirements('B07', hydroB07).results.find((r) => r.id === 'navigation')!.ok).toBe(false);
  });

  it('(iv) negatives stay falsifiable: B03 without breakpoint fails responsive, B04 plain prose fails cards, B09 without card fails card', () => {
    const b03NoBp = [
      '@theme(t) {',
      '  breakpoint.tablet: 1099',
      '}',
      '@useTheme("t")',
      '@grid(cols=4, gap=4) {',
      '  @metric("Revenue", "$48k")',
      '  @metric("Users", "1,200")',
      '  @metric("Orders", "320")',
      '  @metric("Churn", "1.2%")',
      '}',
    ].join('\n');
    // Declared theme breakpoint that is NEVER used on any element still fails responsive
    expect(verifyRequirements('B03', b03NoBp).unmet).toContain('responsive');
    expect(verifyRequirements('B03', b03NoBp).unmet).toContain('grid-reflows');

    const b03Plain = '@grid(cols=4) {\n  @metric("A", "1")\n}\n';
    expect(verifyRequirements('B03', b03Plain).unmet).toContain('responsive');

    const b04PlainProse = [
      '# Orbit',
      '',
      'Feature one, feature two, feature three.',
      'Starter $0 · Pro $29 · Team $79.',
      '',
      '@box(bg="#f8fafc", py=16, bw=0, bt=1, bb=1, border="#e2e8f0") {',
      '  Just a full-width section band, not a card.',
      '}',
      '@box(w=40, h=40, bg="#eef2ff", rounded=10, pad=2) {',
      '  @glyph("bolt")',
      '}',
    ].join('\n');
    expect(cardLike(contextOf(b04PlainProse))).toBe(0);
    expect(verifyRequirements('B04', b04PlainProse).unmet).toContain('cards');

    const b09NoCard = [
      '@theme(custom) {',
      '  primary: "#b54d28"',
      '  background: "#f5efe4"',
      '}',
      '@useTheme("custom")',
      '@column(gap=4) {',
      '  @button("Solid", variant=primary)',
      '  @button("Ghost", variant=ghost)',
      '  @button("Danger", variant=danger)',
      '  @badge("Draft")',
      '}',
    ].join('\n');
    expect(cardLike(contextOf(b09NoCard))).toBe(0);
    expect(verifyRequirements('B09', b09NoCard).unmet).toContain('card');
  });

  it('(v) determinism: forward and reversed evaluation order produce identical reports', () => {
    const items: { scenario: string; src: string }[] = [
      { scenario: 'B03', src: out0('run-1796742217460.json', 'B03', 0) },
      { scenario: 'B04', src: out0('run-1796742217460.json', 'B04', 0) },
      { scenario: 'B03', src: out0('run-1796743372618.json', 'B03', 0) },
      { scenario: 'B04', src: out0('run-1796743372618.json', 'B04', 0) },
      { scenario: 'B09', src: out0('run-1796740551332.json', 'B09', 1) },
      { scenario: 'B09', src: out0('run-1796741391174.json', 'B09', 0) },
      { scenario: 'B07', src: out0('run-1796743659939.json', 'B07', 0) },
      { scenario: 'B04', src: '# Plain text only\n' },
    ];
    const fwd = items.map((x) => verifyRequirements(x.scenario, x.src));
    const rev = [...items].reverse().map((x) => verifyRequirements(x.scenario, x.src)).reverse();
    expect(fwd).toEqual(rev);
  });
});
