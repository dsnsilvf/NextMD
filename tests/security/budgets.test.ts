import { describe, expect, it } from 'vitest';
import { createNextMD } from '@nextmd/host';

const codes = (inst: any) => [...new Set(inst.diagnostics.map((d: any) => d.code))];
const time = <T>(f: () => T): [T, number] => { const t = performance.now(); const r = f(); return [r, performance.now() - t]; };

describe('execution budgets (enforced by runtime and host, never by the document)', () => {
  const HEAVY = '@state big = range(10000)\n@state go = true\n@if go {\n  @for i in range(2000) {\n    @metric("m", list.sum(list.sortBy(big, "x", "desc")))\n  }\n}';
  it('built-in work is charged: an O(n) function inside a loop cannot monopolise the thread', () => {
    const nm = createNextMD();
    const [inst, ms] = time(() => { const i = nm.create({ source: HEAVY }); i.render(); return i; });
    expect(codes(inst)).toContain('limit-operations');
    expect(ms).toBeLessThan(1500);
    expect(inst.runtime.render().stats.operations).toBeLessThanOrEqual(1_000_000 + 25_000);
  });
  it('the host sets the budget; a smaller one stops sooner, a larger one allows more', () => {
    const nm = createNextMD();
    const small = nm.create({ source: HEAVY, limits: { maxOperations: 50_000 } }); small.render();
    const big = nm.create({ source: HEAVY, limits: { maxOperations: 50_000_000, maxSteps: 10_000_000 } });
    expect(small.runtime.render().stats.operations).toBeLessThan(big.runtime.render().stats.operations);
  });
  it('the document cannot raise its own limits (no syntax reaches them)', () => {
    const nm = createNextMD();
    const i = nm.create({ source: '@state maxOperations = 999999999\n@state limits = { maxNodes: 1e9 }\n' + HEAVY });
    i.render();
    expect(codes(i)).toContain('limit-operations');
  });
  it('recovers: results produced after the budget ran out are not cached', () => {
    const nm = createNextMD();
    const i = nm.create({ source: '@state n = 3000\n@for i in range(40) {\n  @metric("m", list.sum(range(n)))\n}', limits: { maxOperations: 60_000 } });
    i.render();
    expect(codes(i)).toContain('limit-operations');
    i.setState({ n: 100 });
    const r = i.runtime.render();
    expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(r.stats.operations).toBeGreaterThan(0);
  });
  it('a flood of per-node errors is summarised instead of growing without bound', () => {
    const nm = createNextMD();
    const i = nm.create({ source: '@for i in range(2000) {\n  @metric("m", nope.x)\n}' });
    expect(i.runtime.render().diagnostics.length).toBeLessThanOrEqual(1100);
  });
  it('source size, line length, nesting and node count are host limits', () => {
    const nm = createNextMD();
    expect(codes(nm.create({ source: 'x'.repeat(2000), limits: { maxSourceLength: 1000 } }))).toContain('limit-source');
    expect(codes(nm.create({ source: '@metric("m", "' + 'a'.repeat(500) + '")', limits: { maxLineLength: 100 } }))).toContain('line-too-long');
    const deep = Array.from({ length: 30 }, (_, i) => '  '.repeat(i) + '@card("c") {').join('\n') + '\n' + '}\n'.repeat(30);
    expect(codes(nm.create({ source: deep, limits: { maxDepth: 10 } })).length).toBeGreaterThan(0);
    const many = nm.create({ source: '@for i in range(500) {\n  @badge("x")\n}', limits: { maxNodes: 100 } });
    expect(many.diagnostics.some((d: any) => /Node limit/.test(d.message))).toBe(true);
  });
  it('iteration and recursion limits produce controlled diagnostics', () => {
    const nm = createNextMD();
    expect(codes(nm.create({ source: '@for a in range(5000) {\n  @badge("x")\n}' }))).toContain('limit-iterations');
    expect(codes(nm.create({ source: '@component R() {\n  @R()\n}\n@R()' }))).toContain('render-error');
  });
  it('patches are bounded in size, operations and frequency', () => {
    const nm = createNextMD();
    const i = nm.create({ source: '@metric("m", 1, id="m")', limits: { maxPatchBytes: 100, maxPatchOps: 2, maxPatchesPerSecond: 3 } });
    expect(i.applyPatch('@patch("m", label="' + 'x'.repeat(200) + '")').diagnostics[0]!.code).toBe('limit-patch-size');
    expect(i.applyPatch('@patch {\n  @set("m", label="a")\n  @set("m", label="b")\n  @set("m", label="c")\n}').diagnostics.map((d) => d.code)).toContain('limit-ops');
    let rejected = 0; for (let k = 0; k < 8; k++) if (i.applyPatch('@patch("m", label="' + k + '")').diagnostics.some((d) => d.code === 'limit-patch-rate')) rejected++;
    expect(rejected).toBeGreaterThan(0);
    expect(i.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);   // the document itself is intact
  });
  it('undo history is bounded', () => {
    const nm = createNextMD();
    const i = nm.create({ source: '@metric("m", 1, id="m")', limits: { maxHistory: 3, maxPatchesPerSecond: 1000 } });
    for (let k = 0; k < 10; k++) i.applyPatch(`@patch("m", label="v${k}")`);
    let n = 0; while (i.undo()) n++;
    expect(n).toBe(3);
  });
});
