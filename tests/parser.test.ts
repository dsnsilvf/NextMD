import { describe, expect, it } from 'vitest';
import { parse, parseExpression } from '@nextmd/parser';
import type { ElementNode, IfNode } from '@nextmd/core';

describe('parser', () => {
  it('parses hierarchy by indentation', () => {
    const { document, diagnostics } = parse(`# Title

@grid(3) {
  @metric("A", 1, trend="+1")
  @metric("B", 2)
}
`);
    expect(diagnostics).toEqual([]);
    expect(document.children.map((n) => n.type)).toEqual(['Markdown', 'Element']);
    const grid = document.children[1] as ElementNode;
    expect(grid.name).toBe('grid');
    expect(grid.children).toHaveLength(2);
    expect((grid.children[0] as ElementNode).args[2]!.name).toBe('trend');
  });
  it('keeps plain text bodies (data) as markdown', () => {
    const { document } = parse(`@chart.bar {
  Jan: 1
  Fev: 2
}`);
    const el = document.children[0] as ElementNode;
    expect(el.name).toBe('chart.bar');
    expect(el.children[0]).toMatchObject({ type: 'Markdown', raw: 'Jan: 1\nFev: 2' });
  });
  it('chains if / else if / else', () => {
    const { document, diagnostics } = parse(`@if a > 1 {
  x
} @else if a > 0 {
  y
} @else {
  z
}`);
    expect(diagnostics).toEqual([]);
    expect((document.children[0] as IfNode).branches).toHaveLength(3);
  });
  it('reports orphan @else with position', () => {
    const { diagnostics } = parse(`text
@else {
  x
}`);
    expect(diagnostics[0]).toMatchObject({ code: 'orphan-else', span: { start: { line: 2 } } });
  });
  it('does not treat directives inside code fences as components', () => {
    const { document } = parse('```\n@card\n  {{ x }}\n```');
    expect(document.children).toHaveLength(1);
    expect(document.children[0]!.type).toBe('Markdown');
    expect((document.children[0] as { parts: unknown[] }).parts).toHaveLength(1);
  });
  it('parses interpolation inside markdown', () => {
    const { document } = parse('Hello {{ name }}!');
    expect((document.children[0] as { parts: unknown[] }).parts).toHaveLength(3);
  });
  it('reports line and column of syntax errors and keeps parsing', () => {
    const { document, diagnostics } = parse(`@metric("a" 1)
@card {
  ok
}`);
    expect(diagnostics[0]!.span.start.line).toBe(1);
    expect(diagnostics[0]!.span.start.col).toBeGreaterThan(1);
    expect(document.children.map((n) => n.type)).toEqual(['Element']);
  });
  it('streaming: incomplete last line becomes info', () => {
    const { document, diagnostics } = parse(`@card {
  @metric("Rec
}`, { streaming: true });
    expect(diagnostics.every((d) => d.severity !== 'error')).toBe(true);
    expect((document.children[0] as ElementNode).children).toHaveLength(0);
  });
  it('enforces depth and node limits', () => {
    const deep = Array.from({ length: 60 }, (_, i) => ' '.repeat(i) + '@card {').join('\n') + '\n' + '}\n'.repeat(60);
    expect(parse(deep).diagnostics.some((d) => d.code === 'limit-depth')).toBe(true);
    const many = Array.from({ length: 50 }, () => '@spacer').join('\n');
    expect(parse(many, { limits: { maxNodes: 10 } }).diagnostics.some((d) => d.code === 'limit-nodes')).toBe(true);
  });
  it('parses @state, @computed, @component, @for', () => {
    const { document, diagnostics } = parse(`@state q = 5
@computed t = q * 2
@component P(a, b=1) {
  @card
}
@for i, x in [1,2] {
  {{ x }}
}`);
    expect(diagnostics).toEqual([]);
    expect(document.children.map((n) => n.type)).toEqual(['State', 'Computed', 'Component', 'For']);
  });
});

describe('expressions', () => {
  it('respects precedence', () => {
    const e = parseExpression('1 + 2 * 3 ** 2');
    expect(e).toMatchObject({ type: 'Binary', op: '+', right: { op: '*', right: { op: '**' } } });
  });
  it('parses member/call/index/ternary/assign', () => {
    expect(parseExpression('format.currency(a[0].b, "BRL")').type).toBe('Call');
    expect(parseExpression('a ? b : c').type).toBe('Conditional');
    expect(parseExpression('n += 1').type).toBe('Assign');
  });
  it('rejects garbage', () => {
    expect(() => parseExpression('1 +')).toThrow();
    expect(() => parseExpression('"abc')).toThrow(/Unterminated/);
    expect(() => parseExpression('(((' .repeat(40) + '1')).toThrow();
  });
});
