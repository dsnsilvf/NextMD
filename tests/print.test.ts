import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, printDocument } from '@nextmd/parser';

/** Structural form of an AST without positions. */
const strip = (v: unknown): unknown => Array.isArray(v) ? v.map(strip) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !/span|^raw$/i.test(k) || k === 'raw').map(([k, x]) => [k, strip(x)])) : v;
const rt = (src: string) => { const a = parse(src).document, text = printDocument(a), b = parse(text).document; return { a, b, text }; };

describe('canonical printer', () => {
  it('round-trips every official example', () => {
    const dir = join(process.cwd(), 'examples');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.mdx2'))) {
      const { a, b, text } = rt(readFileSync(join(dir, f), 'utf8'));
      expect(strip(b), f).toEqual(strip(a));
      expect(printDocument(b), f).toBe(text);            // idempotent
      expect(parse(text).diagnostics.filter((d) => d.severity === 'error'), f).toEqual([]);
    }
  });
  it('keeps operator precedence and associativity without redundant meaning changes', () => {
    for (const e of ['(1 + 2) * 3', '1 + 2 * 3', '2 ** 3 ** 2', '(2 ** 3) ** 2', 'a - (b - c)', '(a - b) - c', '!(a && b)', '- -x', 'a ?? (b || c)', '(a ? b : c) ? d : e', 'x = y = 1', 'f(a, [1, 2], { k: 1, "my key": 2 }).z?.w[0]', '(1).x', '"a\\nb\\"c\\\\"']) {
      const { a, b } = rt(`@state s = ${e}`);
      expect(strip(b), e).toEqual(strip(a));
    }
  });
  it('preserves markdown, interpolation, fences, @if/@else, @for keys, components, shorthand and long arguments', () => {
    const src = '@state items = [1, 2]\n@component Row(a: string, b = 2) {\n  **{{ a }}** {{ b }}\n}\n@for i, v in items key=v {\n  @Row(v, b=i)\n}\n@if len(items) > 1 {\n  yes\n} @else if false {\n  maybe\n} @else {\n  no\n}\n```\n@not-a-directive\n```\n@theme dark\n@chart(data=[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], title="long long long long long long long long", color="red", type="bar", height=200, width=300, legend=true)';
    const { a, b, text } = rt(src);
    expect(strip(b)).toEqual(strip(a));
    expect(text).toContain('@not-a-directive');
  });
  it('comments are the documented loss: they never survive a print', () => {
    expect(printDocument(parse('// note\n@state a = 1\n').document)).not.toContain('note');
  });
});
