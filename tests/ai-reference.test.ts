import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createDefaultRegistry } from '@nextmd/components';
import { exampleOf } from '@nextmd/components/examples';
import { compile } from '@nextmd/runtime';
import { readdirSync } from 'node:fs';
import { createHost } from '@nextmd/host';
import { renderAiReference, exampleList, coverage } from '../scripts/gen-ai-reference';
import { CTX, FRAG, NEG } from './ai-reference-snippets';

const reg = createDefaultRegistry();
describe('generated AI reference (Phase 2.7.5 E)', () => {
  it('the committed file is exactly what the generator produces (docs cannot drift from the registry)', () => {
    expect(readFileSync(new URL('../docs/phase-2.7.5/generated/ai-reference.txt', import.meta.url), 'utf8')).toBe(renderAiReference());
    expect(JSON.parse(readFileSync(new URL('../docs/phase-2.7.5/generated/coverage.json', import.meta.url), 'utf8')).components).toBe(coverage().components);
  });
  it('every embedded example compiles without errors or warnings', () => {
    for (const e of exampleList()) expect(compile(e.source, reg).diagnostics.filter((d) => d.severity !== 'info'), e.label).toEqual([]);
  });
  it('every registry example (docs) compiles without errors', () => {
    for (const s of reg.all()) { const ex = exampleOf(s); if (ex) expect(compile(ex, reg).diagnostics.filter((d) => d.severity === 'error'), s.name).toEqual([]); }
  });
  it('lists every component and every method of the allowlist; coverage metrics are consistent', () => {
    const t = renderAiReference();
    for (const s of reg.all()) expect(t, s.name).toContain(`@${s.name}`);
    for (const m of ['includes', 'startsWith', 'toUpperCase', 'replaceAll', 'join']) expect(t).toContain(m);
    const c = coverage(); expect(c.ownPropertiesWithDoc).toBe(c.ownPropertyDeclarations); expect(c.withExample + c.withoutExample).toBe(c.components);
  });
});

// ---------- Phase 2.7.6.2.2: executable documentation (every example in the MAINTAINED references) ----------
const MAINTAINED = ['docs/ai/llms.txt', 'docs/ai/guide.txt', 'docs/ai/catalog.generated.txt', 'docs/ai/v2/core.txt', 'docs/ai/v2/complete.txt', ...readdirSync(new URL('../docs/ai/v2/modules', import.meta.url)).map((f) => `docs/ai/v2/modules/${f}`), ...readdirSync(new URL('../docs/ai/modules', import.meta.url)).map((f) => `docs/ai/modules/${f}`), 'docs/phase-2.7.5/generated/ai-reference.txt'];
const text = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const judge = (src: string) => { const i = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); i.runtime.setSurface({ width: 1200 }); const d = [...i.diagnostics, ...i.runtime.render().diagnostics].filter((x: any) => x.severity !== 'info') as Array<{ severity: string; code: string }>; i.runtime.destroy?.(); return d; };
const spans = (t: string) => [...t.replace(/```[\s\S]*?```/g, '').matchAll(/`(@[A-Za-z][^`\n]{4,})`/g)].map((m) => ({ src: m[1]!, line: t.replace(/```[\s\S]*?```/g, '').slice(0, m.index).split('\n').length }));
const balanced = (s: string) => s.split('{').length === s.split('}').length && s.split('(').length === s.split(')').length;
const declared = new Map<string, string>([...CTX.map((c) => [c.src, 'ctx'] as const), ...FRAG.map((c) => [c.src, 'frag'] as const), ...NEG.map((c) => [c.src, 'neg'] as const)]);
describe('executable AI documentation (Phase 2.7.6.2.2)', () => {
  it('every fenced block of every maintained reference compiles and renders with zero errors and zero warnings (no exemptions)', () => {
    let n = 0;
    for (const f of MAINTAINED) for (const m of text(f).matchAll(/```([\w.-]*)\n([\s\S]*?)```/g)) { n++; expect(judge(m[2]!), `${f}: ${m[2]!.slice(0, 70)}`).toEqual([]); }
    expect(n).toBeGreaterThan(45);
  });
  it('every inline @-span is either accepted as written, or declared once as context-valid / illustrative fragment / intentional negative', () => {
    for (const f of MAINTAINED) for (const { src, line } of spans(text(f))) {
      if (!balanced(src)) continue;
      const bad = judge(src).filter((d) => d.severity !== 'info');
      if (!bad.length) { expect(declared.has(src), `stale declaration: "${src}" (${f}:${line}) is accepted as written — remove it from tests/ai-reference-snippets.ts`).toBe(false); continue; }
      expect(declared.has(src), `${f}:${line} presents a rejected example: ${src}   [${bad.map((d) => d.code).join(',')}] — fix the source or classify it explicitly`).toBe(true);
    }
  });
  it('declarations are exact, unique and still present in the references (no dead or duplicate exemptions)', () => {
    const all = MAINTAINED.flatMap((f) => spans(text(f)).map((s) => s.src));
    const keys = [...CTX, ...FRAG, ...NEG].map((c) => c.src);
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of keys) expect(all, `dead declaration: ${k}`).toContain(k);
  });
  it('context-valid snippets compile clean once their presupposed context is supplied', () => {
    for (const c of CTX) expect(judge(`${c.ctx.pre ?? ''}${c.src}${c.ctx.post ?? ''}`), c.src).toEqual([]);
  });
  it('illustrative fragments are really not documents (they are not accepted clean as written; if one becomes valid, move it out)', () => {
    for (const f of FRAG) expect(judge(f.src).length, f.src).toBeGreaterThan(0);
  });
  it('intentional negatives are rejected with the stated code and the prose that shows them says they are wrong', () => {
    for (const n of NEG) {
      expect(judge(n.src).map((d) => d.code), n.src).toContain(n.code);
      const lines = MAINTAINED.flatMap((f) => text(f).split('\n').filter((l) => l.includes(`\`${n.src}\``)));
      expect(lines.length, n.src).toBeGreaterThan(0);
      for (const l of lines) expect(l, n.src).toMatch(/never|✗|error|not |wrong|rejected|fails/i);
    }
  });
  it('no maintained reference teaches interpolation inside a string argument', () => {
    for (const f of MAINTAINED) for (const m of text(f).matchAll(/@\w[\w.]*\([^)\n]*"[^"\n]*\{\{[^"\n]*"/g)) expect(m[0], `${f}`).toBe('(never matches)');
    expect(text('docs/ai/catalog.generated.txt')).not.toMatch(/\{\{expr\}\} interpolates;/);
  });
});

describe('fragments are distinguishable inside the documentation itself (Phase 2.7.6.2.2.1)', () => {
  const NOTATION = ['docs/ai/v2/core.txt', 'docs/ai/v2/complete.txt', 'docs/ai/llms.txt', 'docs/ai/guide.txt', 'docs/ai/modules/syntax.txt', 'docs/phase-2.7.5/generated/ai-reference.txt'];
  it('every reference that a model can receive states the notation: real syntax vs SHAPE', () => {
    for (const f of NOTATION) { const t = text(f); expect(t, f).toMatch(/real syntax/); expect(t, f).toContain('SHAPE'); expect(t, f).toMatch(/never copy/); }
  });
  it('no snippet presents a one-line block with elided content, alternatives or the ⏎ notation (those induced invalid syntax)', () => {
    for (const f of MAINTAINED) for (const { src, line } of spans(text(f))) {
      if (!NEG.some((n) => n.src === src)) expect(src, `${f}:${line}`).not.toMatch(/\{[^}]*(…|\.\.\.)/);   // only the declared negative may show an elided one-liner (and its line says it is wrong)
      expect(src, `${f}:${line}`).not.toMatch(/⏎/);
      expect(src, `${f}:${line}`).not.toMatch(/=\w+\|\w+/);
      expect(src, `${f}:${line}`).not.toMatch(/^@[a-z.]+\|/);
    }
  });
  it('the only remaining shapes are names, placeholders, signatures and block-less headers — each of those kinds is typed, none carries a block of children', () => {
    const kinds = new Set(FRAG.map((f) => f.why)); expect([...kinds].sort()).toEqual(['header-only', 'name-only', 'placeholder', 'signature']);
    for (const f of FRAG) if (f.src !== '@name(args) { children }' && f.why !== 'signature') expect(f.src, f.src).not.toMatch(/\{/);
    expect(FRAG.length).toBeLessThanOrEqual(24);
  });
  it('the Core stays within 4 000 o200k tokens (this test is the guard)', async () => {
    const { countTokens } = await import('@nextmd/tokens');
    expect(countTokens(text('docs/ai/v2/core.txt')).o200k).toBeLessThanOrEqual(4000);
  });
});

