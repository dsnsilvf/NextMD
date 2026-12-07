import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createDefaultRegistry } from '@nextmd/components';
import { STYLE_PROP_LIST, UNIVERSAL_PROPS, propIndex, isStyleProp, findProp } from '@nextmd/core';
import { compile } from '@nextmd/runtime';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';

const reg = createDefaultRegistry();
const inv = JSON.parse(readFileSync(new URL('../docs/phase-2.7.5/data/component-inventory.json', import.meta.url), 'utf8'));

describe('registry inventory (Phase 2.7.5 audit data is in sync with the live registry)', () => {
  it('counts match', () => {
    expect(reg.all().length).toBe(154); expect(reg.names().length).toBe(153); expect(reg.categories().length).toBe(18); expect(UNIVERSAL_PROPS.length).toBe(84);
    expect(inv.components.length).toBe(reg.all().length);
    expect(inv.summary.ownPropertyDeclarations).toBe(reg.all().reduce((n, s) => n + propIndex(s).own.length, 0));
    expect(inv.summary.distinctOwnPropertyNames).toBe(new Set(reg.all().flatMap((s) => propIndex(s).own.map((p) => p.name))).size);
  });
  it('every enum default is one of its values and every component has documentation', () => {
    for (const s of reg.all()) { expect(s.doc?.trim(), s.name).toBeTruthy(); for (const p of s.props) if (p.type === 'enum' && p.default !== undefined) expect(p.values, `${s.name}.${p.name}`).toContain(String(p.default)); }
  });
});

describe('style aliases name the same property as the canonical short form in every layer (fixed in 2.7.5 B)', () => {
  const aliases = STYLE_PROP_LIST.flatMap((d) => (d.aliases ?? []).map((a) => [a, d.name] as const));
  const sample: Record<string, string> = { margin: '2', padding: '3', radius: '"lg"', textAlign: '"center"', textColor: '"#e11"', textSize: '20', alignSelf: '"center"', background: '"#0a0"', family: '"serif"' };
  const html = (src: string) => {
    const inst: any = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); inst.runtime.setSurface({ width: 800 });
    return renderToStaticMarkup(createElement(NextMDView, { runtime: inst.runtime }));
  };
  it('are exactly the 9 aliases of the audit', () => {
    expect(aliases.map(([a]) => a).sort()).toEqual(['alignSelf', 'background', 'family', 'margin', 'padding', 'radius', 'textAlign', 'textColor', 'textSize']);
  });
  it.each(aliases)('%s = %s: accepted by the validator and rendered identically', (a, canon) => {
    expect(isStyleProp(a)).toBe(true);
    const mk = (n: string) => `@box(${n}=${sample[a]}) {\n@badge("x")\n}`;
    const d = compile(mk(a), reg).diagnostics;
    expect(d.filter((x) => x.severity === 'error' || x.code === 'unknown-prop'), a).toEqual([]);
    expect(html(mk(a))).toBe(html(mk(canon)));
    expect(html(mk(a))).not.toBe(html('@box() {\n@badge("x")\n}'));
  });
  it('writing a property and its alias together is reported as a duplicate', () => {
    const d = compile('@box(bg="#e11", background="#0a0") {\n@badge("x")\n}', reg).diagnostics;
    expect(d.some((x) => x.code === 'duplicate-prop')).toBe(true);
  });
  it('a component own property of the alias name still wins over the style alias', () => {
    for (const s of reg.all()) for (const [a] of aliases) { const own = propIndex(s).own.find((p) => p.name === a); if (own) expect(findProp(s, a)).toBe(own); }
  });
});

describe('Phase 2.7.5.1: the 77 findings left open by 2.7.5, individually classified', () => {
  const read = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const pend = JSON.parse(read('../docs/phase-2.7.5.1/data/pending-findings.json'));
  const before = JSON.parse(read('../docs/phase-2.7.5.1/data/pending-before.json'));
  const CLASSES = ['Actual implementation defect', 'Insufficient test coverage', 'Intentional behavior', 'Context-dependent behavior', 'Dead or unsupported property'];
  it('the baseline is the 77 findings of 2.7.5 (76 without observable effect + 1 named-only required)', () => {
    expect(before.findings.length).toBe(77); expect(before.findings.filter((f: any) => f.kind === 'no-observable-effect').length).toBe(76); expect(before.findings.filter((f: any) => f.kind === 'named-only-required').length).toBe(1);
  });
  it('every one has exactly one of the five classes, a reason and an action; none is left unclassified', () => {
    expect(pend.findings.length).toBe(77);
    for (const f of pend.findings) { expect(CLASSES, f.id).toContain(f.after.cls); expect(f.after.reason.length, f.id).toBeGreaterThan(10); expect(f.after.action.length, f.id).toBeGreaterThan(3); expect(f.after.reason, f.id).not.toMatch(/UNEXPECTED/); }
    expect(Object.values(pend.summary).reduce((a: number, b: any) => a + b, 0)).toBe(77);
    expect(pend.summary['Actual implementation defect']).toBe(5); expect(pend.summary['Dead or unsupported property']).toBe(1);
  });
  it('the identities match the baseline one to one', () => {
    const key = (f: any) => `${f.id}#${f.kind}`;
    expect(pend.findings.map(key).sort()).toEqual(before.findings.map((f: any) => `${f.id}.${f.prop}#${f.kind}`).sort());
  });
  it('probe accounting reconciles: 2.7.5 reported 2,310 probes (2,332 before style-aware sampling) — the 22 are the style/variant props that need a declaration', () => {
    const s = JSON.parse(read('../docs/phase-2.7.5/data/audit-findings.json')).summary;
    expect(s.skippedNoSample).toBe(22); expect(s.probesAccountedFor).toBe(s.probes + s.skippedNoSample); expect(2310 + s.skippedNoSample).toBe(2332);
  });
  it('the generated matrix has one row per component and records the final implementation', () => {
    const md = read('../docs/phase-2.7.5/consistency-matrix.md'); const rows = md.split('\n').filter((l) => l.startsWith('| `'));
    expect(rows.length).toBe(reg.all().length); expect(md).toMatch(/Fase 2\.7\.5 → 2\.7\.5\.1\.1/); expect(md).not.toMatch(/\| não \| (?:\d+\/\d+) \|.*Dead property or alias/);
  });
});

describe('Phase 2.7.5.1.1 — the 264 residual findings', () => {
  const read = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const before = JSON.parse(read('../docs/phase-2.7.5.1.1/data/residual-before.json')).ids as string[];
  const res = JSON.parse(read('../docs/phase-2.7.5.1.1/data/residual-findings.json'));
  const evidence = JSON.parse(read('../docs/phase-2.7.5.1.1/data/residual-evidence.json')).evidence as { id: string; pass: boolean; cls: string }[];
  const CLASSES = ['Working as intended', 'Context-dependent behavior', 'Intentional limitation', 'Confirmed defect', 'Dead or unsupported property'];
  it('the baseline is the 264 (68 chart + 196 others)', () => {
    expect(before.length).toBe(264); expect(new Set(before).size).toBe(264);
    expect(before.filter((i) => i.startsWith('chart.')).length).toBe(68);
  });
  it('every one is classified with evidence, none left open', () => {
    expect(res.unclassified).toEqual([]); expect(res.findings.map((f: any) => f.id).sort()).toEqual([...before].sort());
    for (const f of res.findings) { expect(CLASSES, f.id).toContain(f.cls); expect(f.evidence.length, f.id).toBeGreaterThan(10); }
    expect(Object.values(res.summary).reduce((a: number, b: any) => a + b, 0)).toBe(264);
  });
  it('every evidence entry the audit relies on passed (no weakened test)', () => { expect(evidence.filter((e) => !e.pass)).toEqual([]); });
  it('the ids exist in the live registry (nothing invented)', () => {
    for (const id of before) { const k = id.lastIndexOf('.'), s = reg.all().find((c) => (c.scope ? `${c.scope}:${c.name}` : c.name) === id.slice(0, k)); expect(s, id).toBeDefined(); expect(s!.props.some((p) => p.name === id.slice(k + 1)), id).toBe(true); }
  });
});
