/** Phase 2.7.6.2.4 — every diagnostic/hint finding of 2.7.6.1 that was still open: reproduced, corrected, pinned. A hint may only recommend something valid in the context it is given. */
import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHost } from '@nextmd/host';
import { main } from '@nextmd/cli';
import { validate as validateGuest, PROTOCOL_VERSION } from '../packages/isolated/src/protocol';

type D = { severity: string; code: string; message: string; hint?: string; span: { start: { line: number; col: number }; end: { line: number; col: number } } };
const run = (source: string, width = 1200) => { const i: any = createHost({ security: { profile: 'trusted' } } as never).create({ source }); i.runtime.setSurface({ width }); i.runtime.render(); const d = i.diagnostics as D[]; return { d, i }; };
const diags = (s: string) => run(s).d;
const one = (s: string, code: string) => { const f = diags(s).filter((d) => d.code === code); expect(f.length, `${code} in ${JSON.stringify(s)}: ${diags(s).map((d) => d.code).join(',')}`).toBeGreaterThan(0); return f[0]!; };
const text = (source: string, d: D) => source.split('\n')[d.span.start.line - 1]!.slice(d.span.start.col - 1, d.span.end.line === d.span.start.line ? d.span.end.col - 1 : undefined);
const poly = (pts: string) => `@canvas(100, 100) {\n  @polygon(${pts}, fill="#e11")\n}`;

describe('@polygon: every invalid point structure is said, with the accepted form', () => {
  it('SVG string form: a hint with the exact list to write, positioned on the string', () => {
    const s = poly('"10,10 50,10 30,40"'); const d = one(s, 'bad-prop');
    expect(d.message).toContain('list of [x, y] pairs'); expect(d.hint).toContain('[[10, 10], [50, 10], [30, 40]]'); expect(d.hint).toContain('@path'); expect(text(s, d)).toBe('"10,10 50,10 30,40"');
    expect(one(poly('points="1,2 3,4 5,6"'), 'bad-prop').hint).toContain('[[1, 2], [3, 4], [5, 6]]');
    expect(one(poly('"abc"'), 'bad-prop').hint).toContain('[[x1, y1]');   // unparseable: the shape, not a fabricated conversion
  });
  it('flat numbers, short pairs, objects and too few points no longer vanish in silence', () => {
    expect(one(poly('[10, 10, 50, 10, 30, 40]'), 'bad-prop').message).toMatch(/flat list.*none is drawn/);
    expect(one(poly('[10, 10, 50, 10, 30, 40]'), 'bad-prop').hint).toContain('[[10, 10], [50, 10]');
    expect(one(poly('[[10, 10], [50], [30, 40]]'), 'bad-prop').message).toContain('points[1] is not an [x, y] pair');
    expect(one(poly('[{x: 10, y: 10}, {x: 50, y: 10}, {x: 30, y: 40}]'), 'bad-prop').hint).toContain('not {x, y} objects');
    expect(one(poly('[[10, 10], [50, 10]]'), 'bad-prop').message).toContain('needs at least 3');
  });
  it('valid polygons stay clean (compatibility)', () => { expect(diags(poly('[[10, 10], [50, 10], [30, 40]]'))).toEqual([]); expect(diags(poly('[[0, 0], [10, 0], [10, 10], [0, 10]]'))).toEqual([]); });
});

describe('every diagnostic the investigation found without a fix now carries one', () => {
  const HINTED: Array<[string, string, string, RegExp]> = [
    ['invalid-child', '@shell {\n  @row {\n    x\n  }\n}', 'invalid-child', /allowed parents.*@sidebar/],
    ['invalid-child (style in style)', '@style(a) {\n  @style(b) {\n    bg: "#fff"\n  }\n}', 'invalid-child', /top-level declaration/],
    ['bind-not-state', '@input("A", bind=draft)', 'bind-not-state', /@state draft = ""/],
    ['bind-not-state runtime twin', '@input("A", bind=draft)', 'not-state', /@state draft = ""/],
    ['bind on a parameter', '@component P(email) {\n  @input("E", bind=email)\n}\n@P("a")', 'bind-not-state', /email: binding/],
    ['bind on a parameter runtime twin', '@component P(email) {\n  @input("E", bind=email)\n}\n@P("a")', 'readonly', /email: binding/],
    ['font stack', '@text("hi", font="Georgia, serif")', 'bad-style-value', /ONE name.*font=serif/],
    ['flex=none', '@box(flex=none) {\n  x\n}', 'bad-style-value', /row, column or true/],
    ['state in a block', '@box {\n  @state x = 1\n}', 'decl-not-top-level', /top of the document/],
    ['theme font', '@theme(a) {\n  font: "Georgia, serif"\n}', 'bad-token', /ONE family name/],
    ['@use of a local component', '@component T(l) {\n  @badge(l)\n}\n@use T("a")', 'bad-use', /without @use/],
    ['unknown component (runtime twin)', '@bagde("x")', 'render-error', /@badge/],
    ['bad @for key', '@state l = [1]\n@for x in l key=x.id {\n  @badge(x)\n}', 'bad-key', /key=x when the items are/],
    ['unknown variant', '@button("a", variant=primry)', 'unknown-variant', /primary/],
    ['unknown theme', '@useTheme("nope")', 'unknown-theme', /Declare it with @theme/],
  ];
  for (const [name, src, code, re] of HINTED) it(name, () => { const d = one(src, code); expect(d.hint, `${code} has no hint`).toMatch(re); });
  it('no unhinted diagnostic is left among the probes of docs/phase-2.7.6.2.4/repro.mts', async () => {
    const { PROBES, judge } = await import('../docs/phase-2.7.6.2.4/repro.mts' as string) as { PROBES: Array<[string, string]>; judge: (s: string) => Array<{ sev: string; code: string; hint?: string }> };
    for (const [id, src] of PROBES) for (const d of judge(src)) if (d.sev !== 'info') expect(d.hint, `${id}: ${d.code} lacks a hint`).toBeTruthy();
  });
});

describe('positions point at what caused the finding', () => {
  it('unknown variant / theme / alias conflicts are located on the argument, not on the component or at 1:1', () => {
    const v = '@button("a", variant=primry)'; expect(text(v, one(v, 'unknown-variant'))).toBe('primry');
    const t = '@useTheme("nope")'; const dt = one(t, 'unknown-theme'); expect(dt.span.start.col).toBeGreaterThan(1); expect(text(t, dt)).toBe('"nope"');
    const c = '@canvas(width=640, height=400, w="full") {\n  @rect(0, 0, 10, 10)\n}'; expect(text(c, one(c, 'duplicate-prop'))).toBe('w="full"'); expect(text(c, one(c, 'type-mismatch'))).toBe('"full"');
  });
  it('canvas w="full": the message names what was written (w, an alias of width) and the fix', () => {
    const d = one('@canvas(width=640, height=400, w="full") {\n  @rect(0, 0, 10, 10)\n}', 'type-mismatch');
    expect(d.message).toBe('"w" (alias of "width") expects a number'); expect(d.hint).toMatch(/cannot be "full"/);
    expect(one('@canvas(width=640, height=400, w="full") {\n  @rect(0, 0, 10, 10)\n}', 'duplicate-prop').message).toContain('"w" is an alias of "width"');
  });
});

describe('suggestions are valid in the context where they are given', () => {
  it('cross-vocabulary habits beat edit-distance accidents (bold → weight, never "bl" = the left border)', () => {
    const d = one('@text("hi", bold=true)', 'unknown-prop'); expect(d.hint).toContain('"weight"'); expect(d.hint).not.toContain('"bl"');
    expect(one('@text("hi", colour="red")', 'unknown-prop').hint).toContain('"fg"');
    expect(one('@box(bgcolor="red") {\n  x\n}', 'unknown-prop').hint).toContain('"bg"');
    expect(one('@canvas(50, 50) {\n  @circle(5, 5, 3, bg="#e11")\n}', 'unknown-prop').hint).toContain('"fill"');
  });
  it('a one-or-two-letter property is never suggested for a longer unrelated word', () => { for (const w of ['bold', 'colour', 'weigth']) expect(String(one(`@text("x", ${w}=1)`, 'unknown-prop').hint)).not.toMatch(/Did you mean "(bl|br|bt|bb|ls|lh|fs|ta|tt|ml|mr|mt|mb|pl|pr|pt|pb)"/); });
  it('component suggestions: shapes only inside @canvas, flow components only outside', () => {
    expect(one('@bagde("x")', 'unknown-component').hint).toBe('Did you mean "@badge"?');
    expect(String(one('@circl(1, 1, 1)', 'unknown-component').hint)).not.toContain('@circle');
    expect(one('@canvas(50, 50) {\n  @circl(5, 5, 3)\n}', 'unknown-component').hint).toContain('@circle');
    expect(String(one('@canvas(50, 50) {\n  @bagde("x")\n}', 'unknown-component').hint)).not.toContain('@badge');
  });
  it('chart options: an unknown option never suggests an ignored one (2.7.6.2.3, kept)', () => { const l = String(one('@chart.bar(zzz=1) {\n  A: 1\n}', 'unknown-prop').hint); expect(l).not.toMatch(/\bcurve\b/); expect(l).toContain('grid'); });
  it('expressions: an unknown function is ONE diagnostic with its suggestion (not also "undefined variable")', () => {
    const f = diags('@text(lenght("a"))'); expect(f.filter((d) => d.code === 'undefined-variable')).toEqual([]); expect(f.filter((d) => d.code === 'unknown-function').length).toBe(1); expect(f.find((d) => d.code === 'unknown-function')!.hint).toBe('Did you mean "len"?');
  });
  it('expressions: the validator and runtime wordings of an unknown method are told once, with the hint', () => {
    const m = diags('@state e = "a"\n@text(e.contains("a") ? "y" : "n")').filter((d) => d.code === 'unknown-method'); expect(m.length).toBe(1); expect(m[0]!.hint).toContain('includes');
  });
  it('a bare word one typo away from a state is flagged, far words and quoted text are not', () => {
    const d = one('@state count = 0\n@text(cuont)', 'bare-word-text'); expect(d.severity).toBe('warning'); expect(d.hint).toContain('state "count"'); expect(d.hint).toContain('text="cuont"');
    expect(diags('@state count = 0\n@text(Hello)').filter((x) => x.code === 'bare-word-text')).toEqual([]);
    expect(diags('@state count = 0\n@text("cuont")')).toEqual([]);
    expect(diags('@state count = 0\n@text(count)')).toEqual([]);
  });
});

describe('context-free declarations', () => {
  const sheetOf = (s: string) => run(s).i.runtime.render().sheet;
  it('standalone @variant(button.danger) is meaningful (a document-level variant) and stays clean', () => {
    const s = '@variant(button.danger) {\n  bg: "#e11"\n}\n@button("x", variant=danger)'; expect(diags(s)).toEqual([]); expect(Object.keys(sheetOf(s).base.variants)).toContain('button.danger');
  });
  it('standalone @hover has no effect (the sheet is unchanged), so it is now said, with the nesting that works', () => {
    const lone = '@hover {\n  bg: "#eee"\n}'; expect(JSON.stringify(sheetOf(lone))).toBe(JSON.stringify(sheetOf('')));
    const d = one(lone, 'style-misplaced'); expect(d.severity).toBe('info'); expect(d.message).toContain('state block'); expect(d.hint).toContain('@style(name) { @hover');
    expect(one('@box {\n  @hover {\n    bg: "#eee"\n  }\n}', 'style-misplaced').message).not.toContain('top level');
  });
  it('the supported placement stays clean', () => { expect(diags('@style(p) {\n  @hover {\n    bg: "#eee"\n  }\n}\n@box(style=p) {\n  x\n}')).toEqual([]); });
  it('shapes outside @canvas and flow components inside it are no longer silent', () => {
    expect(one('@circle(1, 1, 1)', 'outside-canvas').hint).toContain('@canvas');
    expect(diags('@component Dot() {\n  @circle(1, 1, 1)\n}\n@canvas(10, 10) {\n  @Dot()\n}').filter((d) => d.code === 'outside-canvas')).toEqual([]);
    expect(one('@canvas(50, 50) {\n  @badge("x")\n}', 'not-drawable-in-canvas').message).toContain('not drawn');
    expect(diags('@canvas(50, 50) {\n  @rect(0, 0, 5, 5)\n  @text(1, 1, "a")\n  @group(0, 0) {\n    @circle(2, 2, 1)\n  }\n}')).toEqual([]);
  });
});

describe('informational diagnostics reach every machine-readable interface', () => {
  const doc = '@chart.bar(curve=true) {\n  A: 1\n}\n@box {\n  @hover {\n    bg: "#eee"\n  }\n}\n';
  it('host: the instance lists them with code, hint and exact range', () => {
    const d = diags(doc).find((x) => x.code === 'inapplicable-prop')!; expect(d.severity).toBe('info'); expect(d.hint).toContain('@chart.line'); expect(text(doc, d)).toBe('curve=true');
  });
  it('CLI: text, --agent and --json all deliver them (hint and range included), without failing the check', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nmd-')); const f = join(dir, 'a.mdx2'); writeFileSync(f, doc);
    const go = (...a: string[]) => { const o: string[] = []; const code = main(['check', f, ...a], (x) => o.push(String(x))); return { code, out: o.join('\n') }; };
    const t = go(); expect(t.code).toBe(0); expect(t.out).toContain('inapplicable-prop'); expect(t.out).toContain('hint:');
    const a = go('--agent'); expect(a.out).toMatch(/1:12 i inapplicable-prop .*→ /);
    const j = JSON.parse(go('--json').out); expect(j.ok).toBe(true); expect(j.counts.info).toBe(2);
    const x = j.diagnostics.find((q: any) => q.code === 'inapplicable-prop'); expect(x.hint).toContain('@chart.line'); expect(x.range.start).toEqual({ line: 1, col: 12 }); expect(x.severity).toBe('info');
  });
  it('isolated guest → host channel: code, hint and position cross the boundary, validated and bounded', () => {
    const ok = (items: unknown) => validateGuest({ v: PROTOCOL_VERSION, inst: 'i', seq: 1, t: 'diagnostics', items }, 'g2h', { inst: 'i', lastSeq: 0 }).ok;
    expect(ok([{ severity: 'info', message: 'm', code: 'inapplicable-prop', hint: 'h', line: 3, col: 4 }])).toBe(true);
    expect(ok([{ severity: 'info', message: 'm' }])).toBe(true);   // the previous shape stays valid
    expect(ok([{ severity: 'info', message: 'm', hint: 'x'.repeat(301) }])).toBe(false);
    expect(ok([{ severity: 'info', message: 'm', code: 5 }])).toBe(false);
    expect(ok([{ severity: 'info', message: 'm', line: -1 }])).toBe(false);
  });
});
