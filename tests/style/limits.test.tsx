// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { createHost } from '@nextmd/host';
import { resolveTokenRefs, MAX_TOKEN_CHAIN } from '@nextmd/core';

const h = createHost({ security: { profile: 'trusted' } } as never);
const codes = (src: string) => { const i = h.create({ source: src }); const r = i.runtime.render(); return { codes: r.diagnostics.map((d) => d.code), ms: 0, inst: i }; };

describe('style limits (deterministic)', () => {
  it('token chains longer than the limit are refused with a diagnostic; chains within it resolve (positive control)', () => {
    const ok = resolveTokenRefs(Object.fromEntries([['t0', '#112233'], ...Array.from({ length: 10 }, (_, i) => [`t${i + 1}`, `t${i}`])]));
    expect(ok.values.t10).toBe('#112233'); expect(ok.errors).toEqual([]);
    const raw = Object.fromEntries([['t0', '#112233'], ...Array.from({ length: 60 }, (_, i) => [`t${i + 1}`, `t${i}`])]);
    const bad = resolveTokenRefs(raw); expect(bad.errors.some((e) => /chain longer than/.test(e.message))).toBe(true); expect(MAX_TOKEN_CHAIN).toBe(16);
    expect(bad.values.t60).toBeUndefined();
  });
  it('an extends diamond/fan-out cannot multiply work: layers per element are capped and visited once', () => {
    // 12 levels × 4 parents each = 4^6 pushes with the old walk
    const defs = Array.from({ length: 12 }, (_, i) => `@style(s${i}, extends="${[1, 2, 3, 4].map((k) => `s${Math.min(11, i + k)}`).join(' ')}") {\n  bg: "#${(100 + i).toString(16).padEnd(6, '0')}"\n}`).join('\n');
    const t = performance.now(); const r = codes(`${defs}\n@card(style=s0) {\n  x\n}`); const dt = performance.now() - t;
    expect(dt).toBeLessThan(500); expect(r.codes).not.toContain('bad-style-value');
    expect(JSON.stringify(createHost({ security: { profile: 'trusted' } } as never).create({ source: `${defs}\n@card(id=c, style=s0) {\n  x\n}` }).inspectStyle('c').style)).toContain('#');   // the style did apply
  });
  it('definition budget: more than 600 styles/variants in one document are diagnosed and ignored', () => {
    const many = Array.from({ length: 700 }, (_, i) => `@style(a${i}) {\n  bg: "#abcdef"\n}`).join('\n');
    expect(codes(`${many}\n@card {\n  x\n}`).codes).toContain('limit-style-defs');
  });
  it('theme/tokens budgets: >20 themes and >500 tokens per theme are diagnosed', () => {
    expect(codes(Array.from({ length: 25 }, (_, i) => `@theme(t${i}) {\n  primary: "#111111"\n}`).join('\n') + '\n@card {\n  x\n}').codes).toContain('limit-themes');
    expect(codes('@theme {\n' + Array.from({ length: 600 }, (_, i) => `  color.c${i}: "#111111"`).join('\n') + '\n}\n@card {\n  x\n}').codes).toContain('limit-tokens');
  });
  it('positive control: a normal document with extends works and applies the parent style', () => {
    const i = h.create({ source: '@style(base) {\n  bg: "#112233"\n}\n@style(child, extends="base") {\n  rounded: 4\n}\n@card(id=c, style=child) {\n  x\n}' });
    expect(JSON.stringify(i.inspectStyle('c').style)).toContain('#112233');
  });
});
