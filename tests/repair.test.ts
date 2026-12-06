import { describe, expect, it } from 'vitest';
import { applyFixes, buildReport, StaleReportError, main } from '@nextmd/cli';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const B = ' {\n@badge("x")\n}';
describe('structured diagnostics and localized repair (Phase 2.7.5 D)', () => {
  it('report is machine readable: range, component/property, suggestion, content hash', () => {
    const r = buildReport(`@box(gapp=2)${B}\n`);
    const d = r.diagnostics.find((x) => x.code === 'unknown-prop')!;
    expect(r.version).toBe(1); expect(r.contentHash).toMatch(/^[0-9a-f]{16}$/); expect(r.ok).toBe(true);
    expect(d.component).toBe('box'); expect(d.property).toBe('gapp'); expect(d.suggestion).toBe('gap'); expect(d.range.start).toEqual({ line: 1, col: 6 });
    expect(d.fixes[0]!.safe).toBe(true);
  });
  it('safe fixes: typo rename, quoted scalar, enum suggestion; result is cleaner and idempotent', () => {
    const src = `@grid(colz=3, gap="4")${B}\n@box(justify=betwen)${B}\n`;
    const r1 = applyFixes(src, buildReport(src));
    expect(r1.text).toBe(`@grid(cols=3, gap=4)${B}\n@box(justify=between)${B}\n`);
    expect(r1.applied.length).toBe(3); expect(r1.reverted).toBe(false);
    const rep2 = buildReport(r1.text); expect(rep2.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
    expect(applyFixes(r1.text, rep2).text).toBe(r1.text);
  });
  it('style diagnostics carry the position of the offending value (they used to point at 1:1) and a did-you-mean', () => {
    const rep = buildReport(`@badge("x")\n@box(justify=betwen)${B}\n`);
    const d = rep.diagnostics.find((x) => x.code === 'bad-style-value')!;
    expect(d.range.start.line).toBe(2); expect(d.range.start.col).toBe(14); expect(d.suggestion).toBe('between'); expect(d.property).toBe('justify');
  });
  it('a stale report is refused (content-hash check)', () => {
    const src = `@box(gapp=2)${B}\n`; const rep = buildReport(src);
    expect(() => applyFixes(src + '\n// edited', rep)).toThrow(StaleReportError);
  });
  it('unsafe fixes are never applied by --safe (mobile-first ladder is reported, not rewritten)', () => {
    const src = `@grid(cols=1, md.cols=2, lg.cols=4)${B}\n`; const rep = buildReport(src);
    const r = applyFixes(src, rep); expect(r.text).toBe(src); expect(r.skipped.some((s) => s.reason === 'not safe' || s.reason === 'no mechanical edit')).toBe(true);
  });
  it('cascade reduction: after a syntax error later-phase diagnostics are marked and not counted', () => {
    const rep = buildReport('@box(gap=2 {\n@badge("x")\n');
    expect(rep.ok).toBe(false); expect(rep.diagnostics.some((d) => d.phase === 'syntax')).toBe(true);
    for (const d of rep.diagnostics.filter((x) => x.phase !== 'syntax')) expect(d.cascade).toBe(true);
    expect(rep.counts.cascaded).toBe(rep.diagnostics.filter((x) => x.cascade).length);
  });
  it('CLI: check --json and fix --safe --write', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nmd-')); const f = join(dir, 'a.mdx2'); writeFileSync(f, `@box(gapp=2)${B}\n`);
    const lines: string[] = []; const out = (s: string) => lines.push(s);
    expect(main(['check', f, '--json'], out)).toBe(0); expect(JSON.parse(lines.join('\n')).diagnostics[0].code).toBe('unknown-prop');
    lines.length = 0; expect(main(['fix', f, '--safe', '--write'], out)).toBe(0);
    expect(readFileSync(f, 'utf8')).toContain('@box(gap=2)');
    lines.length = 0; expect(main(['fix', f], out)).toBe(2);
  });
});
