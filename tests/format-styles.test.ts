import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { createDefaultRegistry } from '@nextmd/components';
import { exampleOf } from '@nextmd/components/examples';
import { formatSource, parse } from '@nextmd/parser';
import { compile } from '@nextmd/runtime';
import { countTokens } from '@nextmd/tokens';

const reg = createDefaultRegistry();
const dir = new URL('../experiments/authoring-profiles/fixtures/', import.meta.url);
const corpus: [string, string][] = [
  ...readdirSync(dir).filter((f) => f.endsWith('.mdx2')).map((f) => [f, readFileSync(new URL(f, dir), 'utf8')] as [string, string]),
  ...reg.all().flatMap((s) => { const e = exampleOf(s); return e ? [[`example:${s.name}`, e] as [string, string]] : []; }),
];
const strip = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (k, x) => (k === 'span' || k === 'nameSpan' ? undefined : x)));
const ast = (src: string) => strip(parse(src).document);

describe('formatter styles (Phase 2.7.5 F)', () => {
  it('corpus is non-trivial', () => expect(corpus.length).toBeGreaterThan(100));
  it('both styles keep the document structurally identical, are idempotent, and compact is never longer', () => {
    let readable = 0, compact = 0, ran = 0;
    for (const [name, src] of corpus) {
      const r = formatSource(src, { style: 'readable' }), c = formatSource(src, { style: 'compact' });
      if (!r.ok || !c.ok) continue; ran++;
      expect(ast(r.text), name).toEqual(ast(src)); expect(ast(c.text), name).toEqual(ast(src));
      expect(formatSource(r.text, { style: 'readable' }).text, `${name} readable idempotent`).toBe(r.text);
      expect(formatSource(c.text, { style: 'compact' }).text, `${name} compact idempotent`).toBe(c.text);
      expect(c.text.length, name).toBeLessThanOrEqual(r.text.length);
      expect(compile(c.text, reg).diagnostics.map((d) => d.code).sort(), `${name} same diagnostics`).toEqual(compile(r.text, reg).diagnostics.map((d) => d.code).sort());
      readable += countTokens(r.text).o200k; compact += countTokens(c.text).o200k;
    }
    expect(ran).toBeGreaterThan(100); expect(compact).toBeLessThan(readable);
    console.log(`tokens o200k over ${ran} documents: readable ${readable}, compact ${compact} (${(((readable - compact) / readable) * 100).toFixed(1)}%)`);
  });
  it('comments survive in both styles; compact drops blank lines only', () => {
    const src = '// top\n@state n = 0\n\n// before box\n@box(gap=2) {\n  // inside\n  @badge("x")\n\n  @badge("y") // trailing\n}\n';
    for (const style of ['readable', 'compact'] as const) { const t = formatSource(src, { style }).text; for (const c of ['// top', '// before box', '// inside']) expect(t, `${style} ${c}`).toContain(c); }
    expect(formatSource(src, { style: 'compact' }).text).not.toMatch(/\n\n/);
    expect(formatSource(src, { style: 'readable' }).text).toMatch(/\n\n/);
  });
  it('syntax errors are never rewritten in either style', () => {
    const bad = '@box(gap=2 {\n@badge("x")\n'; for (const style of ['readable', 'compact'] as const) { const r = formatSource(bad, { style }); expect(r.ok).toBe(false); expect(r.text).toBe(bad); }
  });
});
