/** Phase 2.7.6.11 — first live run on the held-out set (B11–B14): regression guard for the verifier fixes made AFTER seeing real outputs.
 *  Stored generations (results/run-1796767177889 Neon high, run-1796767555495 Neon medium, run-1796767636477 Sonnet 5.5 via agy) are graded offline; no model is called. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { extractDoc } from '../benchmarks/ai-harness/run';
import { verifyRequirements } from '../benchmarks/ai-harness/requirements';

const load = (id: string) => (JSON.parse(readFileSync(`benchmarks/ai-harness/results/run-${id}.json`, 'utf8')) as { cells: { scenario: string; outputs: string[]; requirements?: { unmet: string[] } }[] }).cells;
const unmet = (cells: ReturnType<typeof load>, s: string) => verifyRequirements(s, extractDoc(cells.find((c) => c.scenario === s)!.outputs[0]!)).unmet;

describe('held-out run 1: verifier fixes keep valid outputs valid (and real defects real)', () => {
  const high = load('1796767177889'), medium = load('1796767555495'), sonnet = load('1796767636477');
  it('Neon high B11–B14: every requirement met after the fixes (before: 5 false failures on locale, heading text and @counter)', () => {
    for (const s of ['B11', 'B12', 'B13', 'B14']) expect(unmet(high, s), s).toEqual([]);
    expect(high.find((c) => c.scenario === 'B11')!.requirements!.unmet).toEqual(['add-task', 'column-counts']);   // the stored strict grading, unchanged
  });
  it('Neon medium B11/B12 (content) and B14 are fully met; B13 keeps real failures (list.search called with reversed arguments)', () => {
    for (const s of ['B11', 'B12', 'B14']) expect(unmet(medium, s), s).toEqual([]);
    expect(unmet(medium, 'B13')).toEqual(['dynamic-total', 'empty-filter-state']);
  });
  it('Sonnet: B11/B12 met; B13/B14 keep real failures (runtime errors in the documents)', () => {
    expect(unmet(sonnet, 'B11')).toEqual([]);
    expect(unmet(sonnet, 'B12')).toEqual([]);
    expect(unmet(sonnet, 'B13').length).toBeGreaterThan(0);
    expect(unmet(sonnet, 'B14').length).toBeGreaterThan(0);
  });
});
