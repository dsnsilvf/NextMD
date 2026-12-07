/** Hand-written tokenizer for the NextMD expression language (no regex-driven parsing). */
export type TokKind = 'num' | 'str' | 'id' | 'op' | 'eof';
export interface Token { kind: TokKind; value: string | number; start: number; end: number }

export class ParseError extends Error {
  constructor(message: string, public start: number, public end: number, public code = 'syntax-error') { super(message); }
}

const OPS = ['**', '++', '--', '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '+=', '-=', '*=', '/=',
  '+', '-', '*', '/', '%', '<', '>', '!', '=', '?', ':', '.', ',', '(', ')', '[', ']', '{', '}'];

const isDigit = (c: string | undefined) => c !== undefined && c >= '0' && c <= '9';
const isIdStart = (c: string | undefined) => c !== undefined && (c === '_' || /\p{L}/u.test(c));
const isIdPart = (c: string | undefined) => c !== undefined && (c === '_' || /[\p{L}\p{N}]/u.test(c));
export { isIdStart, isIdPart, isDigit };

export class Lexer {
  private buf: Token | null = null;
  /** Bracket depth of the tokens consumed so far ( ( [ { ). */
  depth = 0;
  /** Header mode: a newline outside brackets ends the token stream (so a header never swallows the next line). */
  constructor(public text: string, public pos = 0, private limit = text.length, private lineBound = false) {}

  peek(): Token { return (this.buf ??= this.read()); }
  lastEnd = 0;
  next(): Token {
    const t = this.peek(); this.buf = null; this.lastEnd = t.end;
    if (t.kind === 'op') { const v = t.value; if (v === '(' || v === '[' || v === '{') this.depth++; else if (v === ')' || v === ']' || v === '}') this.depth--; }
    return t;
  }
  /** Raw position of the next unread character (after any peeked token is discarded). */
  get cursor(): number { return this.buf ? this.buf.start : this.pos; }
  restIsBlank(): boolean { return this.peek().kind === 'eof'; }

  private read(): Token {
    const t = this.text;
    while (this.pos < this.limit && (t[this.pos] === ' ' || t[this.pos] === '\t' || t[this.pos] === '\r' || (t[this.pos] === '\n' && !(this.lineBound && this.depth <= 0)))) this.pos++;
    const start = this.pos;
    if (start >= this.limit) return { kind: 'eof', value: '', start, end: start };
    const c = t[start]!;
    if (this.lineBound && (c === '\n' || (c === '/' && t[start + 1] === '/'))) return { kind: 'eof', value: '', start, end: start };
    if (isDigit(c) || (c === '.' && isDigit(t[start + 1]))) return this.number(start);
    if (c === '"' || c === "'") return this.string(start, c);
    if (isIdStart(c)) {
      let p = start + 1;
      while (p < this.limit && isIdPart(t[p])) p++;
      this.pos = p;
      return { kind: 'id', value: t.slice(start, p), start, end: p };
    }
    for (const op of OPS) {
      if (t.startsWith(op, start) && start + op.length <= this.limit) {
        // "?." only when not followed by a digit (so `a ?.5 : 1` still works as ternary)
        if (op === '?.' && isDigit(t[start + 2])) continue;
        this.pos = start + op.length;
        return { kind: 'op', value: op, start, end: this.pos };
      }
    }
    if (c === ';') throw new ParseError(`Unexpected character ";". ';' is not a statement separator. Several actions go in a list: [a++, b = false]`, start, start + 1, 'unexpected-char');
    throw new ParseError(`Unexpected character "${c}"`, start, start + 1, 'unexpected-char');
  }

  private number(start: number): Token {
    const t = this.text;
    let p = start;
    while (p < this.limit && isDigit(t[p])) p++;
    if (t[p] === '.' && isDigit(t[p + 1])) { p++; while (p < this.limit && isDigit(t[p])) p++; }
    if ((t[p] === 'e' || t[p] === 'E') && (isDigit(t[p + 1]) || ((t[p + 1] === '+' || t[p + 1] === '-') && isDigit(t[p + 2])))) {
      p += 2; while (p < this.limit && isDigit(t[p])) p++;
    }
    const value = Number(t.slice(start, p));
    // `50%` as a keyframe offset: a percent sign directly followed (after spaces) by `,` `)` `]` or the end of the line belongs to the number
    if (t[p] === '%') {
      let q = p + 1; while (q < this.limit && (t[q] === ' ' || t[q] === '\t')) q++;
      if (q >= this.limit || t[q] === ',' || t[q] === ')' || t[q] === ']' || t[q] === '\n') {
        // 2.7.2: outside `offset=` a trailing `%` is a percentage LENGTH, kept as the string "70%" (it used to be silently read as 70 → 70px).
        if (!/(offset\s*=|@keyframe\()\s*$/.test(t.slice(Math.max(0, start - 24), start))) { this.pos = p + 1; return { kind: 'str', value: t.slice(start, p + 1), start, end: p + 1 }; }
        p++;
      }
    }
    this.pos = p;
    return { kind: 'num', value, start, end: p };
  }

  private string(start: number, q: string): Token {
    const t = this.text;
    let p = start + 1, out = '';
    while (p < this.limit) {
      const c = t[p]!;
      if (c === q) { this.pos = p + 1; return { kind: 'str', value: out, start, end: p + 1 }; }
      if (c === '\\') {
        const n = t[p + 1];
        if (n === undefined || p + 1 >= this.limit) break;
        if (n === 'u' && /^[0-9a-fA-F]{4}$/.test(t.slice(p + 2, p + 6))) { out += String.fromCharCode(parseInt(t.slice(p + 2, p + 6), 16)); p += 6; continue; }
        out += n === 'n' ? '\n' : n === 't' ? '\t' : n; p += 2; continue;
      }
      out += c; p++;
    }
    throw new ParseError('Unterminated string', start, this.limit, 'unterminated-string');
  }
}
