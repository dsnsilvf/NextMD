import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Node } from '@nextmd/core';
import { formatSource, IncrementalParser, parse, printDocument } from '@nextmd/parser';

/** Structure of an AST without positions. */
const shape = (nodes: Node[]): unknown[] => nodes.map((n) => {
  switch (n.type) {
    case 'Markdown': return ['md', n.raw];
    case 'Element': return [n.name, n.args.length, shape(n.children)];
    case 'If': return ['if', n.branches.map((b) => [b.test ? 'test' : 'else', shape(b.children)])];
    case 'For': case 'Component': return [n.type, shape(n.children)];
    default: return [n.type];
  }
});
const errs = (s: string) => parse(s).diagnostics.filter((d) => d.severity === 'error').map((d) => d.code);
const ast = (s: string) => shape(parse(s).document.children);

describe('explicit blocks: hierarchy comes from braces, never from indentation', () => {
  const nested = '@card {\n  @row {\n    @caption("Total revenue")\n    @spacer()\n    @glyph("wallet")\n  }\n\n  # $12,450\n\n  @badge("+12.5%", color=green)\n}';
  const flat = '@card {\n@row {\n@caption("Total revenue")\n@spacer()\n@glyph("wallet")\n}\n# $12,450\n@badge("+12.5%", color=green)\n}';
  const oneLine = '@card { @row { @caption("Total revenue") @spacer() @glyph("wallet") }\n# $12,450\n@badge("+12.5%", color=green) }';
  it('the specification example is equivalent with and without indentation (and in compact form)', () => {
    expect(errs(nested)).toEqual([]); expect(errs(flat)).toEqual([]); expect(errs(oneLine)).toEqual([]);
    expect(ast(flat)).toEqual(ast(nested));
    expect(ast(oneLine)).toEqual(ast(nested));
    expect(ast(nested)).toEqual([['card', 0, [['row', 0, [['caption', 1, []], ['spacer', 0, []], ['glyph', 1, []]]], ['md', '# $12,450'], ['badge', 2, []]]]]);
  });
  it('misleading indentation does not change the hierarchy (negative control for the old behaviour)', () => {
    // under the old grammar the second @badge would have been a child of the first
    const r = ast('@badge("a")\n    @badge("b")\n@badge("c")');
    expect(r).toEqual([['badge', 1, []], ['badge', 1, []], ['badge', 1, []]]);
  });
  it('indentation after an opening brace does not matter either', () => {
    expect(ast('@row {\n@badge("a")\n      @badge("b")\n}')).toEqual([['row', 0, [['badge', 1, []], ['badge', 1, []]]]]);
  });
  it('leaf components need no block; an empty block is allowed; text after a leaf on the same line is an error', () => {
    expect(errs('@badge("Paid", color=green)\n@spacer()\n@glyph("wallet")')).toEqual([]);
    expect(errs('@card {\n}')).toEqual([]);
    expect(errs('@badge("x") trailing words')).toContain('unexpected-text');
  });
  it('compact blocks hold components only; Markdown inside one is a clear error', () => {
    expect(errs('@row { @glyph("check") @caption("Done") }')).toEqual([]);
    expect(errs('@row { some words }')).toContain('unexpected-text');
  });
  it('structural directives use the same block syntax: @if / @else if / @else, @for, @component', () => {
    const src = '@state a = 1\n@if a == 1 {\n  one\n} @else if a == 2 {\n  two\n} @else {\n  other\n}\n@for i in [1, 2] key=i {\n  @badge("x")\n}\n@component Box(t) {\n  @card(t)\n}';
    expect(errs(src)).toEqual([]);
    expect(ast(src)).toEqual([['State'], ['if', [['test', [['md', 'one']]], ['test', [['md', 'two']]], ['else', [['md', 'other']]]]], ['For', [['badge', 1, []]]], ['Component', [['card', 1, []]]]]);
    // `@else` may also start the next line
    expect(ast('@if x {\n  a\n}\n@else {\n  b\n}')).toEqual(ast('@if x {\n  a\n} @else {\n  b\n}'));
  });
  it('@if / @for / @component / @else require a block', () => {
    expect(errs('@if x\n  a')).toContain('expected-block');
    expect(errs('@for i in [1]\n  a')).toContain('expected-block');
    expect(errs('@component C()\n  a')).toContain('expected-block');
  });
});

describe('lexical rules: braces that are not structure', () => {
  it('braces inside strings, expressions and URLs are not delimiters', () => {
    expect(errs('@card(title="a } b { c") {\n  x\n}')).toEqual([]);
    expect(errs('@button("Go", click=emit("e", { a: 1, b: { c: 2 } }))')).toEqual([]);
    expect(errs('@image("https://example.com/{id}/a.png", alt="{x}")')).toEqual([]);
    expect(ast('@card(title="}") {\n  y\n}')).toEqual([['card', 1, [['md', 'y']]]]);
  });
  it('braces in Markdown text are plain text, except a line that STARTS with "}" (which closes a block; escape it as \\})', () => {
    expect(ast('@card {\n  use {braces} freely, even } mid-line and {{ 1 + 1 }}\n}')).toEqual([['card', 0, [['md', 'use {braces} freely, even } mid-line and {{ 1 + 1 }}']]]]);
    expect(ast('@card {\n  \\} literal brace\n}')).toEqual([['card', 0, [['md', '\\} literal brace']]]]);
  });
  it('fenced code blocks are opaque: braces, @ and // inside do not count', () => {
    const src = '@card {\n```mdx2\n@card {\n  @badge("x")\n}\n// not a comment\n```\n}';
    expect(errs(src)).toEqual([]);
    const card = parse(src).document.children[0]!;
    expect(card.type === 'Element' && card.children.length).toBe(1);
    expect(card.type === 'Element' && card.children[0]!.type === 'Markdown' && (card.children[0] as { raw: string }).raw).toContain('@badge("x")');
  });
  it('comments (//) end at the line and may follow a component', () => {
    expect(ast('// top\n@card { // open\n  // inside\n  x\n} // close')).toEqual([['card', 0, [['md', 'x']]]]);
  });
  it('Markdown nested lists and indented content survive (indentation is only removed as a block-level margin)', () => {
    const r = parse('@card {\n  - a\n    - nested\n  - b\n}').document.children[0] as { children: { raw: string }[] };
    expect(r.children[0]!.raw).toBe('- a\n  - nested\n- b');
  });
});

describe('diagnostics are precise', () => {
  it('unclosed block names the opener and points at it', () => {
    const d = parse('@card {\n  @row {\n    x\n  }\n').diagnostics.find((x) => x.code === 'unclosed-block')!;
    expect(d.message).toMatch(/@card/); expect(d.span.start.line).toBe(1);
  });
  it('unmatched closing brace is reported with a hint to escape it', () => {
    const d = parse('x\n}\n').diagnostics.find((x) => x.code === 'unmatched-brace')!;
    expect(d.span.start.line).toBe(2); expect(d.hint).toMatch(/\\}/);
  });
  it('orphan @else, malformed arguments and bad headers are errors but never stop the rest of the document', () => {
    expect(errs('@else {\n  x\n}')).toContain('orphan-else');
    const r = parse('@card(title=) {\n  x\n}\n@badge("ok")');
    expect(r.diagnostics.some((d) => d.severity === 'error')).toBe(true);
    expect(shape(r.document.children).at(-1)).toEqual(['badge', 1, []]);   // recovery: braces stay balanced, later items survive
  });
  it('limits: depth, nodes and line length are enforced', () => {
    const deep = '@card {\n'.repeat(50) + '}\n'.repeat(50);
    expect(parse(deep).diagnostics.map((d) => d.code)).toContain('limit-depth');
    expect(parse('@badge("x")\n'.repeat(30), { limits: { maxNodes: 10 } }).diagnostics.map((d) => d.code)).toContain('limit-nodes');
    expect(parse('@badge("' + 'a'.repeat(300) + '")', { limits: { maxLineLength: 100 } }).diagnostics.map((d) => d.code)).toContain('line-too-long');
  });
});

describe('formatter: canonical, idempotent, keeps comments, strings and Markdown', () => {
  const messy = '@card(title="a } b")   {  // keep me\n@row{@glyph("x")   @caption( "y" )}\n\n\n# T\n\n```\n  { raw }\n```\n// before badge\n@badge("z")\n}';
  it('re-indents, expands blocks, keeps comments and one blank line, and is idempotent', () => {
    const a = formatSource(messy); expect(a.ok).toBe(true);
    expect(a.text).toBe('@card(title="a } b") {\n  // keep me\n  @row {\n    @glyph("x")\n    @caption("y")\n  }\n\n  # T\n\n  ```\n    { raw }\n  ```\n  // before badge\n  @badge("z")\n}\n');
    const b = formatSource(a.text); expect(b.text).toBe(a.text);
  });
  it('round trip: source → AST → formatted source → AST are equivalent', () => {
    const f = formatSource(messy);
    expect(ast(f.text)).toEqual(ast(messy));
  });
  it('sources with syntax errors are returned unchanged, never rewritten', () => {
    const r = formatSource('@card {\n  x\n'); expect(r.ok).toBe(false); expect(r.text).toBe('@card {\n  x\n');
  });
  it('every official example formats to a fixed point that parses to the same structure', () => {
    const dir = join(import.meta.dirname, '../examples');
    const files = readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.mdx2'));
    expect(files.length).toBeGreaterThan(30);
    for (const f of files) {
      const src = readFileSync(join(dir, f), 'utf8');
      if (parse(src).diagnostics.some((d) => d.severity === 'error')) continue;   // the intentionally broken examples
      const a = formatSource(src); expect(a.ok, f).toBe(true);
      expect(formatSource(a.text).text, f).toBe(a.text);
      expect(ast(a.text), f).toEqual(ast(src));
      expect(printDocument(parse(a.text).document), f).toBe(printDocument(parse(src).document));
    }
  });
});

describe('streaming with explicit blocks', () => {
  it('an unclosed block while streaming is "incomplete" info, not an error; the final document equals a full parse', () => {
    const src = '@card {\n  @row {\n    @badge("a")\n  }\n  text\n}\n@badge("z")\n';
    const ip = new IncrementalParser();
    let mid = 0;
    for (const ch of src) { const r = ip.write(ch); if (r.diagnostics.some((d) => d.severity === 'error')) mid++; }
    expect(mid).toBe(0);
    expect(shape(ip.finish().document.children)).toEqual(ast(src));
  });
});
