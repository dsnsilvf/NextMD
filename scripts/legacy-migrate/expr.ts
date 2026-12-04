import type { AssignOp, BinaryOp, Expr, Span } from '@nextmd/core';
import { Lexer, ParseError, type Token } from './lexer';

const MAX_DEPTH = 64;
const BIN_PREC: Record<string, number> = {
  '??': 1, '||': 2, '&&': 3, '==': 4, '!=': 4, '<': 5, '>': 5, '<=': 5, '>=': 5, '+': 6, '-': 6, '*': 7, '/': 7, '%': 7, '**': 8,
};
const ASSIGN_OPS = new Set(['=', '+=', '-=', '*=', '/=']);

export type SpanFn = (start: number, end: number) => Span;

export class ExprParser {
  private depth = 0;
  constructor(public lx: Lexer, private sp: SpanFn) {}

  parse(): Expr { return this.assign(); }
  expectEnd(): void {
    const t = this.lx.peek();
    if (t.kind !== 'eof') throw new ParseError(`Unexpected "${String(t.value)}"`, t.start, t.end, 'unexpected-token');
  }
  isOp(v: string): boolean { const t = this.lx.peek(); return t.kind === 'op' && t.value === v; }
  expectOp(v: string): Token {
    const t = this.lx.next();
    if (t.kind !== 'op' || t.value !== v) {
      throw new ParseError(t.kind === 'eof' ? `Expected "${v}" but reached end of line` : `Expected "${v}" but found "${String(t.value)}"`, t.start, Math.max(t.end, t.start + 1), 'expected-token');
    }
    return t;
  }
  private enter(at: Token) { if (++this.depth > MAX_DEPTH) throw new ParseError('Expression nested too deeply', at.start, at.end, 'too-deep'); }

  private assign(): Expr {
    const s0 = this.lx.peek().start;
    this.enter(this.lx.peek());
    const left = this.ternary();
    const t = this.lx.peek();
    if (t.kind === 'op' && ASSIGN_OPS.has(t.value as string)) {
      if (left.type !== 'Identifier' && left.type !== 'Member' && left.type !== 'Index')
        throw new ParseError('Invalid assignment target', s0, t.end, 'invalid-assign');
      this.lx.next();
      const value = this.assign();
      this.depth--;
      return { type: 'Assign', op: t.value as AssignOp, target: left, value, span: this.join(left, value) };
    }
    this.depth--;
    return left;
  }

  private ternary(): Expr {
    const test = this.binary(0);
    if (!this.isOp('?')) return test;
    this.lx.next();
    const then = this.assign();
    this.expectOp(':');
    const els = this.assign();
    return { type: 'Conditional', test, then, else: els, span: this.join(test, els) };
  }

  private binary(minPrec: number): Expr {
    let left = this.unary();
    for (;;) {
      const t = this.lx.peek();
      const prec = t.kind === 'op' ? BIN_PREC[t.value as string] : undefined;
      if (prec === undefined || prec <= minPrec - 1 || prec < minPrec) break;
      this.lx.next();
      const right = this.binary(t.value === '**' ? prec : prec + 1);
      left = { type: 'Binary', op: t.value as BinaryOp, left, right, span: this.join(left, right) };
    }
    return left;
  }

  private unary(): Expr {
    const t = this.lx.peek();
    if (t.kind === 'op' && (t.value === '!' || t.value === '-' || t.value === '+')) {
      this.enter(t);
      this.lx.next();
      const arg = this.unary();
      this.depth--;
      return { type: 'Unary', op: t.value as '!' | '-' | '+', arg, span: this.sp(t.start, this.lx.lastEnd) };
    }
    return this.postfix();
  }

  private postfix(): Expr {
    const s0 = this.lx.peek().start;
    let e = this.primary();
    for (;;) {
      const t = this.lx.peek();
      if (t.kind !== 'op') break;
      if (t.value === '.' || t.value === '?.') {
        this.lx.next();
        const id = this.lx.next();
        if (id.kind !== 'id') throw new ParseError('Expected property name after "."', id.start, Math.max(id.end, id.start + 1), 'expected-property');
        e = { type: 'Member', object: e, property: id.value as string, optional: t.value === '?.', span: this.sp(s0, id.end) };
      } else if (t.value === '[') {
        this.lx.next();
        const index = this.assign();
        const close = this.expectOp(']');
        e = { type: 'Index', object: e, index, span: this.sp(s0, close.end) };
      } else if (t.value === '++' || t.value === '--') {
        if (e.type !== 'Identifier' && e.type !== 'Member' && e.type !== 'Index') throw new ParseError(`Invalid target for "${t.value}"`, s0, t.end, 'invalid-assign');
        this.lx.next();
        e = { type: 'Assign', op: t.value === '++' ? '+=' : '-=', target: e, value: { type: 'Literal', value: 1, span: this.sp(t.start, t.end) }, span: this.sp(s0, t.end) };
      } else if (t.value === '(') {
        this.lx.next();
        const args: Expr[] = [];
        if (!this.isOp(')')) for (;;) { args.push(this.assign()); if (this.isOp(',')) this.lx.next(); else break; }
        const close = this.expectOp(')');
        e = { type: 'Call', callee: e, args, span: this.sp(s0, close.end) };
      } else break;
    }
    return e;
  }

  private primary(): Expr {
    const t = this.lx.next();
    const s = this.sp(t.start, t.end);
    switch (t.kind) {
      case 'num': return { type: 'Literal', value: t.value as number, span: s };
      case 'str': return { type: 'Literal', value: t.value as string, span: s };
      case 'id':
        if (t.value === 'true') return { type: 'Literal', value: true, span: s };
        if (t.value === 'false') return { type: 'Literal', value: false, span: s };
        if (t.value === 'null') return { type: 'Literal', value: null, span: s };
        return { type: 'Identifier', name: t.value as string, span: s };
      case 'op':
        if (t.value === '(') { this.enter(t); const e = this.assign(); this.expectOp(')'); this.depth--; return e; }
        if (t.value === '[') {
          this.enter(t);
          const items: Expr[] = [];
          while (!this.isOp(']')) { items.push(this.assign()); if (this.isOp(',')) this.lx.next(); else break; }
          const close = this.expectOp(']');
          this.depth--;
          return { type: 'Array', items, span: this.sp(t.start, close.end) };
        }
        if (t.value === '{') {
          this.enter(t);
          const entries: { key: string; value: Expr }[] = [];
          while (!this.isOp('}')) {
            const k = this.lx.next();
            if (k.kind !== 'id' && k.kind !== 'str') throw new ParseError('Expected object key', k.start, Math.max(k.end, k.start + 1), 'expected-key');
            this.expectOp(':');
            entries.push({ key: String(k.value), value: this.assign() });
            if (this.isOp(',')) this.lx.next(); else break;
          }
          const close = this.expectOp('}');
          this.depth--;
          return { type: 'Object', entries, span: this.sp(t.start, close.end) };
        }
        break;
      case 'eof':
        throw new ParseError('Expected an expression but reached end of line', t.start, t.start + 1, 'unexpected-eof');
    }
    throw new ParseError(`Unexpected "${String(t.value)}"`, t.start, Math.max(t.end, t.start + 1), 'unexpected-token');
  }

  private join(a: Expr, b: Expr): Span { return { start: a.span.start, end: b.span.end }; }
}

/** Convenience: parse a standalone expression string (used by tests and tools). */
export function parseExpression(src: string, line = 1): Expr {
  const lx = new Lexer(src);
  const p = new ExprParser(lx, (a, b) => ({ start: { line, col: a + 1 }, end: { line, col: b + 1 } }));
  const e = p.parse();
  p.expectEnd();
  return e;
}
