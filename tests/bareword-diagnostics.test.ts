/** Phase 2.7.6.3.3.2 — A5: the collision info `enum-collision` also covers `variant` and the closed-set universal style props, and each message says which side wins TODAY.
 *  Nothing about resolution changes: these tests pin the resolved values/renderings (the winner), the message accuracy, the fixes, dedup and the documentation. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHost } from '@nextmd/host';

const strip = (v: any): any => Array.isArray(v) ? v.map(strip) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'span').map(([k, x]) => [k, strip(x)])) : v;
const run = (src: string) => { const i = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); i.runtime.setSurface({ width: 1200 }); const r: any = i.runtime.render();
  const all = [...i.diagnostics, ...r.diagnostics]; return { nodes: r.nodes, json: JSON.stringify(strip(r.nodes)), col: all.filter((d: any) => d.code === 'enum-collision'), codes: all.filter((d: any) => d.severity !== 'info').map((d: any) => d.code) }; };
const first = (ns: any[]): any => ns[0];
const sx = (src: string) => first(run(src).nodes).sx?.self;

// closed-set universal style props: [prop, keyword, value the variable holds, expected CSS key]
const STYLE: Array<[string, string, string, string]> = [
  ['justify', 'between', 'center', 'justifyContent'], ['justify', 'center', 'end', 'justifyContent'], ['items', 'stretch', 'start', 'alignItems'], ['items', 'baseline', 'end', 'alignItems'],
  ['ta', 'right', 'left', 'textAlign'], ['tt', 'uppercase', 'lowercase', 'textTransform'], ['overflow', 'hidden', 'auto', 'overflow'], ['bstyle', 'dashed', 'dotted', 'borderStyle'],
  ['decor', 'underline', 'overline', 'textDecorationLine'], ['textwrap', 'balance', 'nowrap', 'textWrap'],
];
describe('closed-set universal style props: the VARIABLE wins (unchanged) and the info says so', () => {
  for (const [prop, kw, held, css] of STYLE) {
    const doc = (arg: string, decl = `@state ${kw} = "${held}"`) => `${decl}\n@box(${prop}=${arg}) {\n  A\n}`;
    it(`${prop}=${kw} with @state ${kw}="${held}"`, () => {
      const r = run(doc(kw)); expect(r.col).toHaveLength(1); const d = r.col[0];
      expect(d.severity).toBe('info'); expect(d.message).toContain('variable'); expect(d.message).toMatch(/the variable's value is used/); expect(d.message).not.toMatch(/read as the literal/);
      expect(d.hint).toContain(`${prop}="${kw}"`);
      // resolved value is the variable's value (pinned): identical to the same document with an unrelated variable name
      expect(JSON.stringify(strip(sx(doc(kw))))).toBe(JSON.stringify(strip(sx(doc('held', `@state held = "${held}"`)))));
    });
    it(`${prop}=${kw}: both suggested fixes work and differ`, () => {
      const lit = sx(doc(`"${kw}"`)); const bare = sx(doc(kw)); expect(JSON.stringify(lit)).not.toBe(JSON.stringify(bare));                   // quoted = the keyword, bare = the variable
      expect(lit).toMatchObject({ [css]: expect.anything() });
      expect(run(doc(`"${kw}"`)).col).toHaveLength(0);                                                                                  // the fix silences it
      expect(run(doc(`${kw} + ""`)).col).toHaveLength(0);
    });
  }
  it('diagnostic-free when there is no variable, when the word is not a keyword of that prop, and for open-valued props', () => {
    expect(run('@box(justify=between) {\n  A\n}').col).toHaveLength(0);
    expect(run('@state center = "x"\n@box(justify=between) {\n  A\n}').col).toHaveLength(0);                 // collision on a different word
    expect(run('@state indigo = "#f00"\n@box(bg=indigo) {\n  A\n}').col).toHaveLength(0);                    // bg is open-valued: no closed set to collide with
    expect(run('@state paper = "#fff"\n@box(bg=paper, fg=paper) {\n  A\n}').col).toHaveLength(0);
    expect(run('@state hello = "x"\n@badge(hello)').col).toHaveLength(0);                                    // text
  });
});

describe('variant: value-dependent precedence, described accurately', () => {
  const V = (decl: string, arg = 'primary') => `@variant(button.chip) {\n  bg: "#eeeeee"\n}\n${decl}\n@button("B", variant=${arg})`;
  it('variable holds a BUILT-IN name → the built-in literal is used (unchanged); info explains both cases', () => {
    const r = run(V('@state primary = "danger"')); expect(first(r.nodes).props.variant).toBe('primary'); expect(r.col).toHaveLength(1);
    const m = r.col[0].message; expect(m).toContain('built-in variant'); expect(m).toMatch(/holds a built-in variant name the built-in/); expect(m).toMatch(/custom @variant name the variable is used/);
    expect(r.col[0].hint).toContain('variant="primary"'); expect(r.col[0].hint).toContain('variant=primary + ""');
  });
  it('variable holds a CUSTOM name → the variable is used (unchanged): same rendering as an unrelated variable name', () => {
    const a = run(V('@state primary = "chip"')); const b = run(V('@state v = "chip"', 'v'));
    expect(a.col).toHaveLength(1); expect(b.col).toHaveLength(0);
    expect(JSON.stringify(strip(a.nodes))).toBe(JSON.stringify(strip(b.nodes)));                    // the variable's custom variant is applied in both
    expect(JSON.stringify(strip(a.nodes))).not.toBe(JSON.stringify(strip(run(V('@state primary = "chip"', '"primary"')).nodes)));   // quoting = the built-in
  });
  it('explicit fixes: variant="primary" → built-in and silent; variant=primary + "" → reads the variable and is silent', () => {
    const q = run(V('@state primary = "chip"', '"primary"')); expect(q.col).toHaveLength(0); expect(first(q.nodes).props.variant).toBe('primary');
    const e = run(V('@state primary = "chip"', 'primary + ""')); expect(e.col).toHaveLength(0); expect(JSON.stringify(strip(e.nodes))).toBe(JSON.stringify(strip(run(V('@state v = "chip"', 'v')).nodes)));
  });
  it('no collision, no info: built-in word without a variable, unrelated variable, quoted', () => {
    expect(run(V('@state n = 0')).col).toHaveLength(0); expect(run(V('@state v = "danger"', 'v')).col).toHaveLength(0); expect(run(V('@state n = 0', '"ghost"')).col).toHaveLength(0);
  });
});

describe('consistency with the registry-enum rule, and deduplication', () => {
  it('registry enum collision is unchanged (literal wins, same message)', () => {
    const r = run('@state email = "x"\n@input("L", type=email)'); expect(first(r.nodes).props.type).toBe('email'); expect(r.col).toHaveLength(1); expect(r.col[0].message).toContain('read as the literal');
  });
  it('one report per source occurrence: @for ×4 = 1; two occurrences = 2 at different spans; re-render adds none', () => {
    const loop = '@state between = "center"\n@state xs = [1, 2, 3, 4]\n@for x in xs {\n  @row(justify=between) {\n    A\n  }\n}';
    expect(run(loop).col).toHaveLength(1);
    const two = '@state between = "center"\n@row(justify=between) {\n  A\n}\n@row(justify=between) {\n  B\n}'; const t = run(two).col; expect(t).toHaveLength(2); expect(t[0].span.start.line).not.toBe(t[1].span.start.line);
    const i = createHost({ security: { profile: 'trusted' } } as never).create({ source: two } as never); const n0 = i.diagnostics.filter((d: any) => d.code === 'enum-collision').length;
    for (let k = 0; k < 3; k++) { i.runtime.setSurface({ width: 800 + k * 100 }); i.runtime.render(); } expect(i.diagnostics.filter((d: any) => d.code === 'enum-collision').length).toBe(n0);
  });
  it('severity is info only: a collision never adds a warning or an error', () => {
    for (const s of ['@state between = "center"\n@row(justify=between) {\n  A\n}', '@state primary = "danger"\n@button("B", variant=primary)']) expect(run(s).codes).toEqual([]);
  });
});

describe('documentation matches behavior', () => {
  const dec = readFileSync('docs/decisions.md', 'utf8'), spec = readFileSync('docs/spec.md', 'utf8');
  it('ADR: variant precedence is value-dependent (old claim corrected), table lists all four regimes', () => {
    expect(dec).toContain('Phase 2.7.6.3.3.2'); expect(dec).toMatch(/depends on the variable's VALUE/); expect(dec).toContain('the earlier wording "the variable wins" was inaccurate');
    expect(dec).not.toContain('(the variable wins because it may name a custom `@variant`), so no diagnostic is emitted for it');
  });
  it('A4 is labelled as a proposal, not current behavior; bare vs quoted id and node identity are documented', () => {
    expect(dec).toMatch(/Proposed, NOT current behavior \(model A4/); expect(dec).toMatch(/Not implemented/);
    expect(dec).toContain('id="client"'); expect(dec).toContain('r.1#client'); expect(dec).toContain('r.1.0'); expect(spec).toContain('a bare `id=client` keeps positional identity');
  });
  it('spec says the variable wins for closed-set style keywords and that a single rule is only a proposal', () => {
    expect(spec).toContain('justify=between'); expect(spec).toMatch(/there the VARIABLE wins today/); expect(spec).toMatch(/only a proposal/);
  });
  it('the documented key behavior is real: quoted id → #id key, bare id → positional', () => {
    const k = (id: string) => first(run(`@canvas {\n  @node("A", id=${id})\n}`).nodes).children?.[0]?.key;
    expect(k('"a1"')).toContain('#a1'); expect(k('a1')).not.toContain('#');
  });
});
