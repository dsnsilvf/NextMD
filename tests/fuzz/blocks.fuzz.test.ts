import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Node } from '@nextmd/core';
import { formatSource, IncrementalParser, parse } from '@nextmd/parser';
import { params } from './gen';

/** Random trees rendered in three layouts (indented, flat, compact): the AST must not depend on the layout. */
type T = { k: 'el'; name: string; args: string; kids: T[] } | { k: 'md'; text: string } | { k: 'if'; cond: string; a: T[]; b: T[] | null } | { k: 'for'; kids: T[] };
const tree: fc.Arbitrary<T> = fc.letrec<{ t: T }>((tie) => ({
  t: fc.oneof({ maxDepth: 4 },
    fc.constantFrom('badge("x")', 'spacer()', 'glyph("check")', 'caption("a } b { c")', 'button("Go", click=emit("e", { a: { b: 1 } }))').map((a): T => ({ k: 'el', name: a.slice(0, a.indexOf('(')), args: a.slice(a.indexOf('(')), kids: [] })),
    fc.array(tie('t'), { maxLength: 3 }).map((kids): T => ({ k: 'el', name: 'card', args: '', kids })),
    fc.array(tie('t'), { maxLength: 3 }).map((kids): T => ({ k: 'el', name: 'row', args: '(gap=2)', kids })),
    fc.constantFrom('plain text', '# Title', '- item', 'braces { } inside and {{ 1 + 1 }}', '**bold**').map((text): T => ({ k: 'md', text })),
    fc.tuple(fc.array(tie('t'), { maxLength: 2 }), fc.option(fc.array(tie('t'), { maxLength: 2 }), { nil: null })).map(([a, b]): T => ({ k: 'if', cond: 'n > 1', a, b })),
    fc.array(tie('t'), { maxLength: 2 }).map((kids): T => ({ k: 'for', kids })),
  ),
})).t;
type Style = 'indented' | 'flat' | 'compact';
const render = (nodes: T[], style: Style, d = 0): string => {
  const ind = style === 'indented' ? '  '.repeat(d) : '';
  const nl = (xs: T[]) => (xs.length ? '\n' + render(xs, style, d + 1) + '\n' + ind : '\n' + ind);
  return nodes.map((n) => {
    if (n.k === 'md') return ind + n.text;
    if (n.k === 'el') {
      if (!n.kids.length && n.name !== 'card' && n.name !== 'row') return ind + `@${n.name}${n.args}`;
      if (style === 'compact' && n.kids.every((x) => x.k === 'el' && !x.kids.length)) return ind + `@${n.name}${n.args} { ${n.kids.map((x) => render([x], 'flat')).join(' ')} }`;
      return ind + `@${n.name}${n.args} {${nl(n.kids)}}`;
    }
    if (n.k === 'if') return ind + `@if ${n.cond} {${nl(n.a)}}${n.b ? ` @else {${nl(n.b)}}` : ''}`;
    return ind + `@for i in [1, 2] {${nl(n.kids)}}`;
  }).join('\n');
};
const strip = (x: unknown): unknown => Array.isArray(x) ? x.map(strip) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'span' && k !== 'nameSpan').map(([k, v]) => [k, strip(v)])) : x;
const doc = (nodes: T[], style: Style) => '@state n = 2\n' + render(nodes, style) + '\n';

describe('block grammar fuzz', () => {
  it('layout independence: indented, flat and compact renderings of the same tree parse to the same AST, with no errors', () => {
    fc.assert(fc.property(fc.array(tree, { minLength: 1, maxLength: 4 }), (nodes) => {
      const a = parse(doc(nodes, 'indented')), b = parse(doc(nodes, 'flat')), c = parse(doc(nodes, 'compact'));
      for (const r of [a, b, c]) expect(r.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message)).toEqual([]);
      expect(strip(b.document.children)).toEqual(strip(a.document.children));
      expect(strip(c.document.children)).toEqual(strip(a.document.children));
    }), params(200));
  });
  it('formatter: any layout formats to the same fixed point, and the formatted text parses to the same AST', () => {
    fc.assert(fc.property(fc.array(tree, { minLength: 1, maxLength: 4 }), (nodes) => {
      const base = parse(doc(nodes, 'indented')).document.children;
      const outs = (['indented', 'flat', 'compact'] as const).map((s) => formatSource(doc(nodes, s)));
      for (const o of outs) { expect(o.ok).toBe(true); expect(formatSource(o.text).text).toBe(o.text); expect(strip(parse(o.text).document.children)).toEqual(strip(base)); }
      expect(outs[1]!.text).toBe(outs[0]!.text); expect(outs[2]!.text).toBe(outs[0]!.text);
    }), params(150));
  });
  it('incremental parser: any chunking of a layout equals the full parse', () => {
    fc.assert(fc.property(fc.array(tree, { minLength: 1, maxLength: 4 }), fc.constantFrom('indented', 'flat', 'compact'), fc.array(fc.integer({ min: 1, max: 25 }), { minLength: 1, maxLength: 30 }), (nodes, style, sizes) => {
      const src = doc(nodes, style as Style);
      const ip = new IncrementalParser();
      let i = 0, k = 0;
      while (i < src.length) { const n = sizes[k++ % sizes.length]!; ip.write(src.slice(i, i + n)); i += n; }
      expect(strip(ip.finish().document.children)).toEqual(strip(parse(src).document.children));
    }), params(150));
  });
  it('brace soup: any mix of braces, quotes, fences, comments and directives parses in bounded time and never throws', () => {
    const tok = fc.constantFrom('{', '}', '@card', '@row {', '} @else {', '@if x {', '"', "'", '```', '~~~', '//', '{{', '}}', '\n', ' ', '\\', '@', '(', ')', 'text', '#', '@for i in l {', '@badge("b")');
    fc.assert(fc.property(fc.array(tok, { maxLength: 150 }), (xs) => {
      const src = xs.join(' ');
      const t0 = performance.now();
      const r = parse(src); parse(src, { streaming: true }); formatSource(src);
      expect(r.document.type).toBe('Document'); expect(performance.now() - t0).toBeLessThan(1500);
    }), params(400));
  });
  it('quadratic-input control: 20k nested openers and 20k stray closers stay within limits and time', () => {
    const t0 = performance.now();
    const a = parse('@card {\n'.repeat(20000)), b = parse('}\n'.repeat(20000)), c = parse('@row { '.repeat(5000));
    expect(performance.now() - t0).toBeLessThan(3000);
    expect(a.diagnostics.map((d) => d.code)).toContain('limit-depth');
    expect(b.diagnostics.length).toBeGreaterThan(0); expect(c.diagnostics.length).toBeGreaterThan(0);
  });
});
void ({} as Node);
