/** Phase 2.7.6.3.4 — closure finding O3: the AI harness counted one defect twice (creation + render diagnostics). Offline: no model, recorded documents only. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHost } from '@nextmd/host';
import { collectDiagnostics, collectDiagnosticsRaw, mergeDiagnostics, type HarnessDiag } from '../benchmarks/ai-harness/diagnostics';
import { checkNextMD, runCell, warningsOf } from '../benchmarks/ai-harness/run';
import { fake } from '../benchmarks/ai-harness/providers';

const sp = (l: number, c: number, el = l, ec = c + 3) => ({ start: { line: l, col: c }, end: { line: el, col: ec } });
const D = (code: string, over: Partial<HarnessDiag> = {}): HarnessDiag => ({ severity: 'warning', code, message: code + ' msg', span: sp(1, 1), ...over });
const inst = (src: string) => { const i: any = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); i.runtime.setSurface({ width: 1200 }); return i; };
const nonInfo = (l: HarnessDiag[]) => l.filter((d) => d.severity !== 'info');

describe('mergeDiagnostics (unit)', () => {
  it('the same code at the same range is one diagnostic; the creation hint survives when the render copy has none', () => {
    const m = mergeDiagnostics([D('unknown-method', { phase: 'semantic', hint: 'use includes', message: 'Unknown method ".contains()"' })], [D('unknown-method', { phase: 'runtime', message: 'Unknown string method "contains"' })]);
    expect(m).toHaveLength(1); expect(m[0]!.hint).toBe('use includes'); expect(m[0]!.message).toBe('Unknown method ".contains()"');
  });
  it('the render copy wins when it is the one with the hint; a hint is never lost either way', () => {
    const m = mergeDiagnostics([D('x', { phase: 'semantic' })], [D('x', { phase: 'runtime', hint: 'fix it' })]); expect(m).toHaveLength(1); expect(m[0]!.hint).toBe('fix it');
  });
  it('severity is never downgraded when the copies disagree', () => {
    expect(mergeDiagnostics([D('x', { severity: 'error', hint: 'h' })], [D('x', { severity: 'warning' })])[0]!.severity).toBe('error');
    expect(mergeDiagnostics([D('x', { severity: 'warning', hint: 'h' })], [D('x', { severity: 'error' })])[0]!.severity).toBe('error');
  });
  it('distinct occurrences of the same code at different source ranges are all kept', () => {
    const m = mergeDiagnostics([D('undefined-variable', { span: sp(1, 14, 1, 19) }), D('undefined-variable', { span: sp(1, 20, 1, 27) })], [D('undefined-variable', { span: sp(1, 14, 1, 19) })]);
    expect(m.map((d) => d.span!.start.col)).toEqual([14, 20]);
  });
  it('pairing is one-to-one: two real findings at one range reported by both sides stay two; a lone extra copy stays', () => {
    expect(mergeDiagnostics([D('x'), D('x')], [D('x'), D('x')])).toHaveLength(2);
    expect(mergeDiagnostics([D('x')], [D('x'), D('x')])).toHaveLength(2);
  });
  it('diagnostics of different codes at one range are different problems and are kept', () => {
    expect(mergeDiagnostics([D('unknown-component')], [D('render-error')])).toHaveLength(2);
  });
  it('a diagnostic without a source range is never merged with another (no evidence they are the same)', () => {
    expect(mergeDiagnostics([D('x', { span: undefined })], [D('x', { span: undefined })])).toHaveLength(2);
  });
  it('inputs are not mutated', () => {
    const a = [D('x', { phase: 'semantic', hint: 'h' })], b = [D('x')]; const ja = JSON.stringify(a), jb = JSON.stringify(b); mergeDiagnostics(a, b); expect(JSON.stringify(a)).toBe(ja); expect(JSON.stringify(b)).toBe(jb);
  });
  it('order is deterministic: by source position, then code, independent of the input order', () => {
    const l = [D('b', { span: sp(3, 1) }), D('a', { span: sp(1, 9) }), D('z', { span: sp(1, 2) }), D('a', { span: sp(1, 2) })];
    const m1 = mergeDiagnostics(l, []).map((d) => `${d.span!.start.line}:${d.span!.start.col}${d.code}`); const m2 = mergeDiagnostics([...l].reverse(), []).map((d) => `${d.span!.start.line}:${d.span!.start.col}${d.code}`);
    expect(m1).toEqual(['1:2a', '1:2z', '1:9a', '3:1b']); expect(m2).toEqual(m1);
  });
});

describe('before / after on documented examples (live validator + runtime)', () => {
  it('`justify=space-between`: both undefined-variable occurrences are kept, each once', () => {
    const i = inst('@row(justify=space-between) {\n  @badge("a")\n}'); const raw = nonInfo(collectDiagnosticsRaw(i)), m = nonInfo(collectDiagnostics(i));
    expect(raw.length).toBe(3); expect(m.length).toBe(2); expect(m.map((d) => d.span!.start.col)).toEqual([14, 20]); expect(m.every((d) => d.hint)).toBe(true);   // the render copy had no hint
  });
  it('`e.contains("@")`: one unknown-method, with the actionable hint', () => {
    const m = nonInfo(collectDiagnostics(inst('@state e = "a@b"\n@text(e.contains("@") ? "y" : "n")'))); expect(m).toHaveLength(1); expect(m[0]!.hint).toBeTruthy();
  });
  it('`justify="space-between"` reported twice by creation + render is one bad-style-value', () => {
    const i = inst('@row(justify="space-between") {\n  @badge("a")\n}'); expect(nonInfo(collectDiagnosticsRaw(i)).length).toBe(2); expect(nonInfo(collectDiagnostics(i)).length).toBe(1);
  });
  it('a document with no duplicates is untouched (same diagnostics as the raw concatenation, ignoring order)', () => {
    const i = inst('@grid(cols=1, md.cols=2, lg.cols=4) {\n  @card("1")\n}'); const key = (d: HarnessDiag) => `${d.code}|${d.message}`;
    expect(nonInfo(collectDiagnostics(i)).map(key).sort()).toEqual(nonInfo(collectDiagnosticsRaw(i)).map(key).sort());
  });
});

// previously recorded problematic generations (2.7.3 first-pass documents, stored in the repository; never modified here)
const run = JSON.parse(readFileSync('benchmarks/ai-harness/results/run-1796474812829.json', 'utf8')) as { cells: { tech: string; scenario: string; sample: number; outputs: string[] }[] };
const cell = (s: string, n: number) => run.cells.find((c) => c.tech === 'nextmd' && c.scenario === s && c.sample === n)!.outputs[0]!;
describe('recorded documents (offline regression)', () => {
  const PINNED: Array<[string, number, number, number]> = [['B04', 3, 6, 4], ['B05', 0, 11, 6], ['B07', 1, 3, 2], ['B08', 0, 21, 13], ['B08', 1, 49, 46], ['B09', 1, 6, 3], ['B10', 0, 18, 14]];
  it.each(PINNED)('%s#%i: %i raw non-info diagnostics → %i', (s, n, before, after) => {
    const i = inst(cell(s, n)); expect(nonInfo(collectDiagnosticsRaw(i)).length).toBe(before); expect(nonInfo(collectDiagnostics(i)).length).toBe(after);
  });
  it('for every recorded nextmd document: no (code, range) is lost, no hint is lost, no severity is downgraded, the count never grows', () => {
    const key = (d: HarnessDiag) => `${d.code}|${d.span?.start.line}:${d.span?.start.col}-${d.span?.end.line}:${d.span?.end.col}`; let docs = 0;
    for (const c of run.cells.filter((x) => x.tech === 'nextmd')) { docs++; const i = inst(c.outputs[0]!); const raw = collectDiagnosticsRaw(i), m = collectDiagnostics(i);
      expect(m.length).toBeLessThanOrEqual(raw.length); expect(new Set(m.map(key))).toEqual(new Set(raw.map(key)));
      for (const k of new Set(raw.map(key))) { if (raw.some((d) => key(d) === k && d.hint)) expect(m.some((d) => key(d) === k && d.hint)).toBe(true);
        const top = Math.max(...raw.filter((d) => key(d) === k).map((d) => ({ error: 3, warning: 2, info: 1 } as Record<string, number>)[d.severity]!)); expect(Math.max(...m.filter((d) => key(d) === k).map((d) => ({ error: 3, warning: 2, info: 1 } as Record<string, number>)[d.severity]!))).toBe(top); } }
    expect(docs).toBe(50);
  });
  it('first-pass clean classification is unchanged for all 50 recorded documents (errors, warnings, clean)', () => {
    const req = ['x'];                                                                                                          // the required-text part is independent of diagnostics
    let changed = 0, compared = 0;
    for (const c of run.cells.filter((x) => x.tech === 'nextmd')) { const doc = c.outputs[0]!; const i = inst(doc); const raw = nonInfo(collectDiagnosticsRaw(i)), m = nonInfo(collectDiagnostics(i)); compared++;
      const flags = (l: HarnessDiag[]) => [l.some((d) => d.severity === 'error'), l.length > 0].join(); if (flags(raw) !== flags(m)) changed++;
      expect(checkNextMD(doc, req).errors.length > 0).toBe(raw.some((d) => d.severity === 'error')); }
    expect(compared).toBe(50); expect(changed).toBe(0);
  });
  it('warningsOf / checkNextMD / runCell report the deduplicated counts, deterministically', async () => {
    const doc = cell('B08', 1); const w1 = warningsOf(doc), w2 = warningsOf(doc); expect(w1).toEqual(w2); expect(w1.length).toBe(46);
    const c = await runCell(fake(() => '```mdx2\n' + doc + '```'), { id: 'B08', title: 't', brief: 'b', requiredText: [] }, 0, 0, 'REF'); expect(c.warnings).toBe(w1.length); expect(c.firstTryPass).toBe(false);
  });
});
