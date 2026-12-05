/** Phase 2.7.4.2 — offline requirements for the EXPERIMENTAL authoring profiles (no model calls). */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createDefaultRegistry } from '@nextmd/components';
import { createRuntime } from '@nextmd/runtime';
import type { RNode, RElement } from '@nextmd/core';
import { check, convert, format, normalForm, compile, toCanonicalSource, type ProfileName, type PDiag } from '../experiments/authoring-profiles/index.ts';
import { _internal, suggest } from '../experiments/authoring-profiles/adapter.ts';
import { COMPACT_FROZEN, PROP_SYMBOLS, COMPONENT_SYMBOLS } from '../experiments/authoring-profiles/vocabulary.ts';

const FX = join(import.meta.dirname, '../experiments/authoring-profiles/fixtures');
const fixtures = readdirSync(FX).filter((f) => f.endsWith('.mdx2')).sort().map((f) => ({ name: f, src: readFileSync(join(FX, f), 'utf8') }));
const PROFILES: ProfileName[] = ['human', 'compact', 'lean', 'quoted'];
const REG = createDefaultRegistry();
const strip = (nodes: RNode[]) => JSON.stringify(nodes, (k, v) => (k === 'span' || typeof v === 'function' ? undefined : v));
const els = (nodes: RNode[]): RElement[] => nodes.filter((n): n is RElement => n.type === 'element');
const walk = (nodes: RNode[], out: RElement[] = []): RElement[] => { for (const n of nodes) if (n.type === 'element') { out.push(n); walk(n.children ?? [], out); } return out; };
const codes = (d: PDiag[]) => d.map((x) => x.code);
const errs = <T extends { severity: string }>(ds: T[]) => ds.filter((d) => d.severity === 'error');

describe('subset fixtures: every profile parses, validates and is semantically equal to the canonical document', () => {
  for (const f of fixtures) for (const p of PROFILES) it(`${f.name} → ${p}`, () => {
    const r = convert(f.src, 'canonical', p);
    expect(r.ok, JSON.stringify(r.diagnostics)).toBe(true);
    const c = check(r.text, p);
    expect(c.profile.map((d) => `${d.code}:${d.message}`)).toEqual([]);
    expect(errs(c.production).map((d) => d.message)).toEqual([]);
    expect(c.production.filter((d) => d.severity === 'warning').map((d) => d.message)).toEqual([]);
    expect(normalForm(r.text, p)).toBe(normalForm(f.src, 'canonical'));
    // rendering equivalence through the EXISTING runtime
    const a = createRuntime(check(f.src, 'canonical').document, REG), b = compile(r.text, p).runtime;
    a.setSurface({ width: 1200 }); b.setSurface({ width: 1200 });
    expect(strip(b.render().nodes)).toBe(strip(a.render().nodes));
  });
});

describe('bidirectional conversion', () => {
  for (const f of fixtures) {
    it(`${f.name}: H→C→H, C→H→C, idempotence, cross-profile consistency`, () => {
      const H = convert(f.src, 'canonical', 'human').text, C = convert(f.src, 'canonical', 'compact').text;
      expect(convert(convert(H, 'human', 'compact').text, 'compact', 'human').text).toBe(H);
      expect(convert(convert(C, 'compact', 'human').text, 'human', 'compact').text).toBe(C);
      expect(convert(H, 'human', 'compact').text).toBe(C);                       // direct == via canonical
      expect(format(H, { syntax: 'human' }).text).toBe(H); expect(format(C, { syntax: 'compact' }).text).toBe(C);   // idempotent
      expect(convert(H, 'human', 'canonical').ok).toBe(true);
      expect(normalForm(convert(H, 'human', 'canonical').text, 'canonical')).toBe(normalForm(f.src, 'canonical'));
    });
  }
  it('preserves comments, Markdown, code fences and string contents byte-for-byte (no text replacement)', () => {
    const src = fixtures.find((f) => f.name.startsWith('f10'))!.src;
    for (const p of PROFILES) {
      const t = convert(src, 'canonical', p).text;
      for (const must of ['// background=red between "w=300" in a comment must survive untouched', '"literal: background=red, justify=between, w=300, @column(pad=6)"', '@badge("bg=blue")', 'Markdown line mentioning @button and bg=green and justify=between, {{ 2 + 2 }}.', '```text\n@box(bg="red", justify=between)\n```']) expect(t, `${p}: ${must}`).toContain(must);
    }
  });
  it('legacy canonical documents are never rewritten by canonical→canonical', () => { for (const f of fixtures) expect(normalForm(convert(f.src, 'canonical', 'canonical').text, 'canonical')).toBe(normalForm(f.src, 'canonical')); });
});

describe('behaviour equivalence (scripted interaction through the existing runtime)', () => {
  const clickAll = (src: string, syntax: ProfileName | 'canonical') => { const rt = compile(src, syntax).runtime; rt.setSurface({ width: 1200 }); const log: string[] = [strip(rt.render().nodes)]; for (let i = 0; i < 3; i++) for (const b of walk(rt.render().nodes).filter((n) => n.name === 'button')) { (b.props.click as (() => void) | undefined)?.(); log.push(strip(rt.render().nodes)); } return { log, state: JSON.stringify(rt.snapshot().state) }; };
  for (const name of ['f03-buttons', 'f04-form', 'f05-conditional', 'f11-expressions', 'f13-dashboard']) for (const p of PROFILES) it(`${name} (${p})`, () => {
    const src = fixtures.find((f) => f.name.startsWith(name))!.src; const a = clickAll(src, 'canonical'), b = clickAll(convert(src, 'canonical', p).text, p);
    expect(b.state).toBe(a.state); expect(b.log).toEqual(a.log);
  });
  it('input binding sets typed state', () => {
    const src = '@state qty = 1\n@input("Q", bind=qty, type="number")\n@button("Buy", disabled=qty < 1, click=qty = 0)\n';
    const rt = compile(src, 'human').runtime; const inp = walk(rt.render().nodes).find((n) => n.name === 'input')!; (inp.props.bind as { set(v: unknown): void }).set(5);
    expect((rt.snapshot().state as Record<string, unknown>).qty).toBe(5);
    expect(walk(rt.render().nodes).find((n) => n.name === 'button')!.props.disabled).toBe(false);
  });
});

describe('scalar literals (interpreted by the property schema, never coerced blindly)', () => {
  const one = (src: string, p: ProfileName = 'human') => { const r = toCanonicalSource(src, p); return { text: r.text.trim(), codes: codes(r.diagnostics), d: r.diagnostics }; };
  it('numbers, decimals, negatives, percentages, keywords', () => {
    expect(one('@box(width="300")').text).toBe('@box(w=300)'); expect(one('@box(width="0.5")').text).toBe('@box(w=0.5)'); expect(one('@box(marginTop="-2")').text).toBe('@box(mt=-2)');
    expect(one('@box(width="50%")').text).toBe('@box(w="50%")'); expect(one('@box(width="full")').text).toBe('@box(w="full")'); expect(one('@box(opacity="0.5")').text).toBe('@box(opacity=0.5)');
    expect(one('@box(padding="24px")').text).toBe('@box(pad="24px")');           // px marker preserved: NOT coerced to the spacing scale
  });
  it('booleans', () => { expect(one('@box(visible="true")').text).toBe('@box(visible=true)'); expect(one('@box(visible="false")').text).toBe('@box(visible=false)'); expect(one('@box(visible="yes")').codes).toEqual(['INVALID_LITERAL']); expect(one('@box(visible="TRUE")').codes).toEqual(['INVALID_LITERAL']); });
  it('invalid numeric literals are rejected, not coerced', () => { for (const bad of ['', ' 5', '5 ', '+5', '0x10', '1e3', 'Infinity', 'NaN', '1,5', 'abc']) expect(one(`@box(opacity="${bad}")`).codes, JSON.stringify(bad)).toEqual(['INVALID_LITERAL']); });
  it('strings that LOOK like numbers/booleans stay strings in string-typed props', () => {
    expect(one('@input("Label", placeholder="300")').text).toBe('@input("Label", placeholder="300")'); expect(one('@input("Label", placeholder="true")').text).toBe('@input("Label", placeholder="true")');
    expect(one('@input("Label", placeholder="")').text).toBe('@input("Label", placeholder="")');
  });
  it('escaped quotes, backslashes and unicode survive conversion', () => {
    const s = '@input("Say \\"hi\\" \\\\ ünï ✓ 日本", placeholder="a\\"b\\\\c é")';
    for (const p of PROFILES) { const t = convert(s, 'canonical', p).text; expect(convert(t, p, 'canonical').text.trim()).toBe(s); }
  });
  it('responsive-prefixed properties follow the same rules', () => { expect(one('@grid(cols="4", md.cols="2", sm.gap="1")').text).toBe('@grid(cols=4, md.cols=2, sm.gap=1)'); });
  it('expressions, bindings, actions, arrays, objects are NOT quoted and not rewritten', () => {
    const src = '@state n = 1\n@state xs = [1, 2]\n@box(width=n * 50, padding=n + 1, visible=n > 0, opacity=n > 1 ? 1 : 0.5, tracks=[1, 2])\n@input("Q", bind=n, type="number")\n@button("Go", click=n = n + 1, disabled=n < 1)\n';
    expect(convert(src, 'human', 'human').ok).toBe(true);
    const c = convert(src, 'human', 'canonical').text;
    for (const keep of ['w=n * 50', 'pad=n + 1', 'visible=n > 0', 'opacity=n > 1 ? 1 : 0.5', 'tracks=[1, 2]', 'bind=n', 'click=n = n + 1', 'disabled=n < 1', 'type="number"']) expect(c, keep).toContain(keep);
    expect(one('@state n = 1\n@box(width=n * 50)').codes).toEqual([]);
  });
  it('bare scalar literals are profile violations with a verified quoted fix', () => {
    const r = one('@box(gap=4, visible=true, justify=between, background=red)'); expect(r.codes).toEqual(['MISSING_QUOTES', 'MISSING_QUOTES', 'LEGACY_VALUE', 'MISSING_QUOTES']);
    expect(r.d[0]!.replacement!.text).toBe('"4"');
  });
  it('a declared identifier is an expression, an undeclared bare word is a violation', () => {
    expect(one('@state red = "#f00"\n@box(background=red)').codes).toEqual([]); expect(one('@box(background=red)').codes).toEqual(['MISSING_QUOTES']);
  });
  it('custom component parameters: only typed number/boolean take the convention; names are never renamed', () => {
    const decl = '@component Tag(label, n: number = 1, hot: boolean = false, size) {\n  @badge(label)\n}\n';
    expect(one(decl + '@Tag("a", n="3", hot="true", size=5)').text).toBe(decl.trim() + '\n@Tag("a", n=3, hot=true, size=5)');
    expect(one(decl + '@Tag("a", n="x")').codes).toEqual(['INVALID_LITERAL']);
    const r = convert(decl + '@Tag("a", n=3, hot=true, size=5)', 'canonical', 'compact').text; expect(r).toContain('@Tag("a", n="3", hot="true", size=5)'); expect(r).toContain('@component Tag(label, n: number = 1');
  });
  it('shared values: identical in every profile', () => { for (const p of PROFILES) { expect(convert('@row(justify=between)', 'canonical', p).text.trim()).toBe('@row(justify="space-between")'); expect(convert('@row(justify=evenly)', 'canonical', p).text).toContain('"space-evenly"'); } });
  it('enum values inside conditional expressions follow the shared vocabulary', () => {
    const t = convert('@state a = true\n@row(justify=a ? "between" : "center")', 'canonical', 'human').text; expect(t).toContain('justify=a ? "space-between" : "center"');
    expect(normalForm(t, 'human')).toBe(normalForm('@state a = true\n@row(justify=a ? "between" : "center")', 'canonical'));
  });
});

describe('context-specific resolution, collisions and duplicates', () => {
  it('width/height: universal w/h on boxes, own width/height on @canvas/@rect — ONE semantic id', () => {
    expect(toCanonicalSource('@box(width="1", height="2")', 'human').text.trim()).toBe('@box(w=1, h=2)');
    expect(toCanonicalSource('@canvas(width="320", height="180") {\n  @rect(x="0", y="0", width="10", height="10", fill="#f00")\n}', 'human').text).toContain('@rect(x=0, y=0, width=10, height=10, fill="#f00")');
    expect(toCanonicalSource('@canvas(w="320", h="180") {\n}', 'compact').text.trim()).toContain('@canvas(width=320, height=180)');   // Compact w/h on a canvas: the T02 trap, resolved by the overlay
  });
  it('colour concepts are NOT merged: bg/background ≠ fill ≠ stroke; text colour is context-resolved', () => {
    expect(codes(toCanonicalSource('@canvas(10, 10) {\n  @circle(5, 5, 2, background="red")\n}', 'human').diagnostics)).toEqual(['UNKNOWN_PROPERTY']);    // no silent bg→fill
    expect(toCanonicalSource('@text("x", color="red")', 'human').text.trim()).toBe('@text("x", fg="red")');
    expect(toCanonicalSource('@canvas(10, 10) {\n  @text(1, 1, "x", color="red")\n}', 'human').text).toContain('color="red"');   // canvas text: own `color`
    expect(toCanonicalSource('@button("x", color="green", textColor="white")', 'human').text.trim()).toBe('@button("x", color="green", fg="white")');
    expect(toCanonicalSource('@canvas(10, 10, background="#000") {\n}', 'human').text).toContain('bg="#000"');
    expect(toCanonicalSource('@canvas(10, 10, padding="4") {\n}', 'human').text).toContain('padding=4');   // canvas padding (px) is NOT the spacing-scale `padding`
  });
  it('duplicate semantic properties are rejected, never silently resolved', () => {
    for (const [p, s] of [['human', '@box(bg="red", background="blue")'], ['compact', '@box(bg="red", background="blue")'], ['human', '@box(width="1", w="2")'], ['compact', '@col(p="1", padding="2")']] as const) expect(codes(toCanonicalSource(s, p).diagnostics), `${p} ${s}`).toContain('DUPLICATE_PROPERTY');
  });
  it('profile names are injective per component (no two props share a profile name) across ALL registry specs', () => {
    for (const p of PROFILES) for (const spec of REG.all()) { const names = spec.props.filter((x) => _internal.expressible(spec, p, x.name)).map((x) => _internal.profileNameOf(spec, p, x.name)); const dup = names.filter((n, i) => names.indexOf(n) !== i); expect(dup, `${p} @${spec.name}`).toEqual([]); }
  });
  it('profile → canonical → profile is the identity on every prop of every spec', () => {
    for (const p of PROFILES) for (const spec of REG.all()) for (const x of spec.props.filter((y) => _internal.expressible(spec, p, y.name))) { const pn = _internal.profileNameOf(spec, p, x.name); const back = _internal.resolveSym(spec, p, pn)?.canon ?? (spec.props.some((y) => y.name === pn) ? pn : undefined); expect(back, `${p} @${spec.name}.${x.name}→${pn}`).toBe(x.name); }
  });
  it('non-expressible canonical props are exactly the shadowed duplicates and are REPORTED, never silently mapped (metric: count per profile)', () => {
    const out: Record<string, string[]> = {}; for (const p of PROFILES) out[p] = REG.all().flatMap((sp) => sp.props.filter((x) => !_internal.expressible(sp, p, x.name)).map((x) => `${sp.name}.${x.name}`));
    expect(out.human).toEqual([]); expect(out.lean).toEqual([]); expect(out.compact.every((x) => /\.(w|h|width|height)$/.test(x))).toBe(true); expect(out.compact.length).toBeGreaterThan(0);
    const r = convert('@chart.bar(h=200)\nA: 1', 'canonical', 'compact'); expect(codes(r.diagnostics)).toContain('NON_ROUNDTRIPPABLE');
  });
  it('symbol tables have no duplicate names within a profile', () => {
    for (const p of ['human', 'compact'] as const) { const n = PROP_SYMBOLS.map((s) => (p === 'human' ? s.human : s.compact)); expect(new Set(n).size).toBe(n.length); }
    expect(new Set(COMPONENT_SYMBOLS.map((s) => s.compact)).size).toBe(COMPONENT_SYMBOLS.length);
    for (const s of COMPONENT_SYMBOLS) expect(REG.has(s.compact) && s.compact !== s.canonical, s.compact).toBe(false);   // compact component name does not collide with a registry component
  });
  it('a user component may not collide with a profile symbol', () => { expect(codes(toCanonicalSource('@component col(a) {\n  @badge(a)\n}\n@col("x")', 'compact').diagnostics)).toContain('COMPONENT_NAME_COLLISION'); });
  it('user component names are never renamed even when they resemble symbols', () => { const t = convert('@component Column(a) {\n  @badge(a)\n}\n@Column("x")', 'canonical', 'compact').text; expect(t).toContain('@Column("x")'); expect(t).toContain('@component Column(a)'); });
});

describe('experimental diagnostics (deterministic, schema- and profile-aware)', () => {
  const d1 = (s: string, p: ProfileName) => toCanonicalSource(s, p).diagnostics;
  it('typos suggest the profile-registered name', () => {
    expect(d1('@box(backgroud="red")', 'human')[0]).toMatchObject({ code: 'UNKNOWN_PROPERTY', suggestion: 'background' });
    expect(d1('@box(backgroud="red")', 'compact')[0]).toMatchObject({ code: 'UNKNOWN_PROPERTY', suggestion: 'bg' });   // nearest alias is the human name; the REGISTERED compact name is suggested
    expect(d1('@box(bgg="red")', 'compact')[0]).toMatchObject({ suggestion: 'bg' });
    expect(d1('@colum(gap="4")', 'human')[0]).toMatchObject({ code: 'UNKNOWN_COMPONENT', suggestion: 'column' });
    expect(d1('@btnn("x")', 'compact')[0]).toMatchObject({ code: 'UNKNOWN_COMPONENT', suggestion: 'btn' });
  });
  it('wrong-profile and legacy names are named violations with the registered replacement', () => {
    expect(d1('@box(bg="red")', 'human')[0]).toMatchObject({ code: 'PROFILE_NAME', suggestion: 'background' });
    expect(d1('@col(gap="4")', 'human')[0]).toMatchObject({ code: 'PROFILE_NAME', suggestion: 'column' });
    expect(d1('@column(gap="4")', 'compact')[0]).toMatchObject({ code: 'PROFILE_NAME', suggestion: 'col' });
    expect(d1('@box(pad="4")', 'human')[0]).toMatchObject({ code: 'PROFILE_NAME', suggestion: 'padding' });
  });
  it('invalid enum values and invalid literal types', () => {
    const e = d1('@row(justify="betwen")', 'human')[0]!; expect(e).toMatchObject({ code: 'INVALID_ENUM', suggestion: 'space-between' }); expect(e.message).toContain('space-between');
    expect(d1('@box(visible="maybe")', 'human')[0]!.code).toBe('INVALID_LITERAL');
    expect(d1('@row(justify="between")', 'compact')[0]).toMatchObject({ code: 'LEGACY_VALUE', suggestion: '"space-between"' });
  });
  it('ambiguous corrections are reported as candidates and never applied', () => {
    const r = suggest('maxx', ['maxw', 'maxh']); expect(r.best).toBeUndefined(); expect(r.tie).toEqual(['maxh', 'maxw']);
    const d = d1('@box(maxx="1")', 'compact')[0]!; expect(d.replacement).toBeUndefined();
  });
  it('machine-readable range and replacement point at the original source; applying them fixes the document (verified)', () => {
    for (const [src, p] of [['@box(backgroud="red", width="3")', 'human'], ['@col(gap=4, p="6")', 'compact'], ['@box(bg="red")', 'human'], ['@row(justify=between)', 'human']] as const) {
      let cur: string = src;
      for (let i = 0; i < 4; i++) { const ds = toCanonicalSource(cur, p).diagnostics.filter((d) => d.replacement); if (!ds.length) break; const e = ds[0]!.replacement!; expect(cur.slice(e.start, e.end).length).toBeGreaterThan(0); cur = cur.slice(0, e.start) + e.text + cur.slice(e.end); }
      expect(toCanonicalSource(cur, p).diagnostics.map((d) => `${d.code}`), `${src} → ${cur}`).toEqual([]);
    }
  });
  it('diagnostics keep ORIGINAL source positions (line/col of the profile document)', () => {
    const d = toCanonicalSource('@column(gap="4") {\n  @box(backgroud="red")\n}\n', 'human').diagnostics[0]!; expect(d.span.start.line).toBe(2); expect(d.range.start).toBe('@column(gap="4") {\n  @box('.length);
  });
  it('production validator diagnostics (run on the canonicalised AST) also point at profile-source positions', () => {
    const r = check('@column(gap="4") {\n  @box(width="300", opacity="9", unknownThing="1")\n}\n', 'human'); const w = r.production.find((d) => d.code === 'unknown-prop')!; expect(w.span.start.line).toBe(2);
  });
});

describe('security: aliasing cannot bypass production validation', () => {
  const prod = (src: string, p: ProfileName | 'canonical') => { const c = check(src, p); return c.production.map((d) => `${d.severity}:${d.code}`).sort(); };
  const hostile: [string, string][] = [
    ['@image(src="javascript:alert(1)", alt="x")', '@image(src="javascript:alert(1)", alt="x")'],
    ['@link("x", href="javascript:alert(1)")', '@link("x", href="javascript:alert(1)")'],
    ['@box(bg="url(javascript:alert(1))")', '@box(background="url(javascript:alert(1))")'],
    ['@box(w="1e999")', '@box(width="1e999")'], ['@box(w="Infinity")', '@box(width="Infinity")'], ['@box(w=-99999)', '@box(width="-99999")'],
    ['@box(bg="red;position:fixed")', '@box(background="red;position:fixed")'], ['@box(font="x;y")', '@box(font="x;y")'],
  ];
  for (const [canon, prof] of hostile) it(prof, () => { expect(prod(prof, 'human')).toEqual(prod(canon, 'canonical')); expect(prod(convert(prof, 'human', 'compact').text, 'compact')).toEqual(prod(canon, 'canonical')); });
  it('no eval / Function / dynamic code in the experimental module', () => { for (const f of ['adapter.ts', 'index.ts', 'vocabulary.ts']) { const s = readFileSync(join(FX, '..', f), 'utf8'); expect(/\beval\s*\(|new Function|\bimport\s*\(/.test(s), f).toBe(false); } });
  it('nothing in production packages imports the experimental module', () => {
    const scan = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); if (n === 'node_modules') return []; return statSync(p).isDirectory() ? scan(p) : /\.(ts|tsx)$/.test(n) ? [p] : []; });
    const hits = scan(join(import.meta.dirname, '../packages')).filter((f) => /authoring-profiles/.test(readFileSync(f, 'utf8'))); expect(hits).toEqual([]);
  });
});

describe('frozen vocabulary matches the tokenizer study (rule fixed before any model call)', () => {
  it('COMPACT_FROZEN is exactly the set of symbols whose short form saves ≥1 token in an exact tokenizer and is never worse in another', () => {
    const j = JSON.parse(readFileSync(join(import.meta.dirname, '../docs/phase-2.7.4.2/data/vocabulary-verdicts.json'), 'utf8')) as { id: string; keep: boolean }[];
    expect(new Set(j.filter((x) => x.keep).map((x) => x.id))).toEqual(COMPACT_FROZEN);
  });
});

import { render as renderRef, type RefId } from '../experiments/authoring-profiles/gen-references.ts';
describe('three comparable references: every example is mechanically valid in its own syntax and the references do not teach the other profile', () => {
  const sy = { A: 'canonical', B: 'human', C: 'compact', Q: 'quoted' } as const;
  for (const id of ['A', 'B', 'C', 'Q'] as RefId[]) it(`reference ${id}`, () => {
    const t = renderRef(id); const blocks = [...t.matchAll(/```mdx2\n([\s\S]*?)```/g)].map((m) => m[1]!); expect(blocks.length).toBe(4);
    for (const b of blocks) { const r = check(b, sy[id]); expect(r.profile.map((d) => d.code + d.message), id).toEqual([]); expect(r.production.map((d) => d.message), id).toEqual([]); expect(r.syntax).toEqual([]); }
    if (id === 'B') { expect(t).not.toMatch(/@col\b|@btn\b|\bbg=|\bfg=|\bpad=/); }
    if (id === 'C') { expect(t).not.toMatch(/background=|borderWidth|fontSize|textColor|\bcolumn\b.*\bbutton\b.*Human/); }
    if (id !== 'A') expect(t).not.toMatch(/justify=between|(?<!space-)\bbetween\b/);                       // shared value vocabulary: only space-*
    expect(t.length).toBeGreaterThan(4000);
  });
  it('same capabilities: the three references list the same components and examples', () => {
    const names = (t: string) => [...t.matchAll(/^- @(\w+)/gm)].map((m) => m[1]!.replace(/^(col|btn)$/, (x) => ({ col: 'column', btn: 'button' })[x]!)); expect(names(renderRef('B'))).toEqual(names(renderRef('A'))); expect(names(renderRef('C'))).toEqual(names(renderRef('A')));
  });
});

import { tight } from '../experiments/authoring-profiles/index.ts';
describe('formatting convention (tight whitespace) is a lexical choice, orthogonal to the vocabulary', () => {
  for (const f of fixtures) for (const p of [...PROFILES, 'canonical'] as const) it(`${f.name} (${p}): tight form parses and is semantically identical; tight is idempotent`, () => {
    const t0 = p === 'canonical' ? f.src : convert(f.src, 'canonical', p).text; const t1 = tight(t0);
    expect(normalForm(t1, p)).toBe(normalForm(t0, p)); expect(tight(t1)).toBe(t1); expect(t1.length).toBeLessThanOrEqual(t0.length);
  });
});
