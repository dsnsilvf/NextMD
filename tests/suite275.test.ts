import { describe, expect, it } from 'vitest';
import { SUITE } from '../benchmarks/ai-harness/lab/suite275';
import { envFor } from '../benchmarks/ai-harness/lab/scenarios';
import { gradeProfile } from '../benchmarks/ai-harness/lab/profile-grade';

describe('Phase 2.7.5 benchmark suite validates offline (no model)', () => {
  it('has six scenarios with unique ids', () => { expect(SUITE.length).toBe(6); expect(new Set(SUITE.map((s) => s.id)).size).toBe(6); });
  for (const s of SUITE) {
    it(`${s.id} (${s.realism}): the reference solution is clean and satisfies the task`, () => {
      const g: any = gradeProfile(s.reference, 'canonical', s);
      expect(g.syntaxValid, JSON.stringify(g.failure)).toBe(true); expect(g.semanticValid).toBe(true); expect(g.taskSatisfied, String(g.failure)).toBe(true); expect(g.warningFree).toBe(true);
    });
    for (const t of s.traps) it(`${s.id} trap "${t.class}" fails the task check`, () => { let r: string | null; try { r = s.check(envFor(t.src)); } catch { r = 'threw'; } expect(r, t.src).not.toBeNull(); });
    it(`${s.id}: the brief names no property`, () => { expect(s.brief).not.toMatch(/\b(cols|pad|justify|fg|bg|gap=)\b/); });
  }
});
