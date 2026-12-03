import { PARAM_TYPES, SPEC_VERSION } from '@nextmd/core';
import type { Arg, Diagnostic, Document, Expr, IfNode, MdPart, Node, Param, Severity, Span } from '@nextmd/core';
import { ExprParser } from './expr';
import { isIdPart, isIdStart, Lexer, ParseError } from './lexer';

export interface ParseLimits { maxSourceLength: number; maxDepth: number; maxNodes: number; maxLineLength: number }
export const DEFAULT_PARSE_LIMITS: ParseLimits = { maxSourceLength: 500_000, maxDepth: 40, maxNodes: 20_000, maxLineLength: 4_000 };
export interface ParseOptions {
  /** Source may be cut mid-way (LLM streaming): errors on the last line become "incomplete" info and the line is dropped. */
  streaming?: boolean;
  limits?: Partial<ParseLimits>;
  /** Added to every reported line number (used by the incremental parser). */
  lineOffset?: number;
  /** @internal Incremental parsing: reuse of already-closed blocks (see BlockMemo). */
  memo?: BlockMemo;
  /** @internal Pre-split lines (absolute `no`); used instead of the source text. */
  lines?: Line[];
  /** @internal Number of leading `lines` that are complete (a closing line must be complete for a block to be memoized). */
  completeLines?: number;
  /** @internal Length of the text `lines` stands for (for the source-size limit). */
  sourceLength?: number;
}
interface DirEntry { text: string; count: number; node: Node; diags: Diagnostic[]; nodes: number; depth: number; blockIndent: number }
interface MdEntry { text: string; count: number; node: Node; diags: Diagnostic[]; blockIndent: number }
/**
 * Memo of blocks that can no longer change, keyed by the absolute number of their first line. A block is *closed* when a complete line
 * that cannot belong to it (same or lower indent) follows it; closed blocks are immutable, so a later parse of the same lines at the same
 * context (depth, block indent) reuses the node (same object identity) and its diagnostics instead of parsing again.
 * @internal
 */
export class BlockMemo {
  dir = new Map<number, DirEntry>();
  md = new Map<number, MdEntry>();
  /** Forget everything before an absolute line number (it has been committed elsewhere). */
  prune(before: number) { for (const k of this.dir.keys()) if (k < before) this.dir.delete(k); for (const k of this.md.keys()) if (k < before) this.md.delete(k); }
  get size() { return this.dir.size + this.md.size; }
}
export interface ParseResult { document: Document; diagnostics: Diagnostic[] }

export interface Line {
  no: number; text: string; indent: number; indentChars: number; blank: boolean; trimmed: string;
  /** Offsets of each physical line inside `text` (multi-line directives) and their line numbers. */
  starts: number[]; nos: number[];
}
const MAX_CONTINUATION = 40;

export function toLine(text: string, no: number): Line {
  let indent = 0, i = 0;
  while (i < text.length && (text[i] === ' ' || text[i] === '\t')) { indent += text[i] === '\t' ? 2 : 1; i++; }
  const trimmed = text.slice(i).trimEnd();
  return { no, text, indent, indentChars: i, blank: trimmed === '', trimmed, starts: [0], nos: [no] };
}
export const isDirective = (l: Line) => l.trimmed[0] === '@' && isIdStart(l.trimmed[1]);
export function fenceOpen(t: string): string | null {
  const c = t[0];
  if (c !== '`' && c !== '~') return null;
  let n = 0; while (t[n] === c) n++;
  return n >= 3 ? c!.repeat(n) : null;
}
export const fenceCloses = (t: string, f: string) => t.startsWith(f) && t.slice(f.length).trim() === '' && t[0] === f[0];

/** Bracket depth left open at the end of `s` (string-aware). */
export function openDepth(s: string): number {
  let d = 0, q = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; }
    if (c === '"' || c === "'") q = c;
    else if (c === '(' || c === '[' || c === '{') d++;
    else if (c === ')' || c === ']' || c === '}') d--;
  }
  return q ? 0 : d; // an unterminated string is a plain error, not a continuation
}
/** How many following lines belong to a directive whose brackets are still open (0 if none / never balanced). */
export function continuationLength(first: string, next: (k: number) => string | undefined): number {
  let depth = openDepth(first);
  if (depth <= 0) return 0;
  for (let k = 0; k < MAX_CONTINUATION; k++) {
    const l = next(k);
    if (l === undefined || l.trim() === '') return 0;
    depth += openDepth(l);
    if (depth <= 0) return k + 1;
  }
  return 0;
}

class Parser {
  lines: Line[];
  idx = 0;
  diags: Diagnostic[] = [];
  nodeCount = 0;
  aborted = false;
  version = SPEC_VERSION;
  lastLine: number;
  lim: ParseLimits;

  memo?: BlockMemo;
  completeLines: number;
  /** A markdown run that was reused from the memo just before the current directive (it still counts as "text above" for indent warnings). */
  private mdPrev = false;

  constructor(source: string, private opts: ParseOptions) {
    this.lim = { ...DEFAULT_PARSE_LIMITS, ...opts.limits };
    const off = opts.lineOffset ?? 0;
    this.lines = opts.lines ?? source.split('\n').map((t, i) => toLine(t.endsWith('\r') ? t.slice(0, -1) : t, i + 1 + off));
    this.memo = opts.memo;
    this.completeLines = opts.completeLines ?? 0;
    let last = 0;
    for (let i = this.lines.length - 1; i >= 0; i--) if (!this.lines[i]!.blank) { last = this.lines[i]!.no; break; }
    this.lastLine = last;
  }

  diag(severity: Severity, code: string, message: string, span: Span, hint?: string) {
    if (this.opts.streaming && severity === 'error' && span.end.line >= this.lastLine) {
      this.diags.push({ severity: 'info', code: 'incomplete', message: `Incomplete input: ${message}`, span, phase: 'syntax' });
      return;
    }
    this.diags.push({ severity, code, message, span, hint, phase: 'syntax' });
  }

  private pos(L: Line, i: number) {
    let k = L.starts.length - 1;
    while (k > 0 && L.starts[k]! > i) k--;
    return { line: L.nos[k]!, col: i - L.starts[k]! + 1 };
  }
  private sp(L: Line, a: number, b: number): Span { return { start: this.pos(L, a), end: this.pos(L, Math.max(b, a)) }; }
  private errSpan(L: Line, e: ParseError): Span { return this.sp(L, e.start, Math.max(e.end, e.start + 1)); }
  private spanFn(L: Line) { return (a: number, b: number) => this.sp(L, a, b); }

  parseDocument(): Document {
    const children = this.parseBlock(-1, 0);
    const end = this.lines.at(-1);
    const first = this.lines[0]?.no ?? 1;
    return { type: 'Document', version: this.version, children, span: { start: { line: first, col: 1 }, end: { line: end?.no ?? first, col: (end?.text.length ?? 0) + 1 } } };
  }

  /** Joins following lines when a directive leaves brackets open (multi-line arguments). */
  private joinContinuation(L: Line): Line {
    const n = continuationLength(L.trimmed, (k) => this.lines[this.idx + 1 + k]?.text.trim() === '' ? '' : this.lines[this.idx + 1 + k]?.text);
    if (!n) return L;
    const parts = [L, ...this.lines.slice(this.idx + 1, this.idx + 1 + n)];
    const starts: number[] = [], nos: number[] = [];
    let text = '', off = 0;
    for (const p of parts) { starts.push(off); nos.push(p.no); text += p.text + '\n'; off += p.text.length + 1; }
    text = text.slice(0, -1);
    this.idx += n;
    return { ...L, text, trimmed: text.slice(L.indentChars).trimEnd(), starts, nos };
  }

  parseBlock(parentIndent: number, depth: number): Node[] {
    const nodes: Node[] = [];
    let md: Line[] = [];
    let blockIndent = -1;
    let fence: string | null = null;
    let mdFirstIdx = -1;              // index of the first line of the current markdown run (memo bookkeeping)
    const flush = () => {
      this.mdPrev = false;
      while (md.length && md[md.length - 1]!.blank) md.pop();
      while (md.length && md[0]!.blank) md.shift();
      if (md.length) {
        const d0 = this.diags.length, first = md[0]!;
        const node = this.markdown(md, Math.max(blockIndent, 0));
        nodes.push(node); this.nodeCount++;
        // closed when the line that ends the run is a complete line (it is `this.idx` for a directive, which is not consumed yet)
        if (this.memo && mdFirstIdx >= 0 && this.idx < this.completeLines) {
          this.memo.md.set(first.no, { text: first.text, count: this.idx - mdFirstIdx, node, diags: this.diags.slice(d0), blockIndent });
        }
      }
      md = []; mdFirstIdx = -1;
    };
    const pushMd = (L: Line) => { if (!md.length) mdFirstIdx = this.idx; md.push(L); };

    while (this.idx < this.lines.length && !this.aborted) {
      let L = this.lines[this.idx]!;
      if (L.blank) { if (md.length) md.push(L); this.idx++; continue; }
      if (L.indent <= parentIndent) break;
      if (blockIndent < 0) blockIndent = L.indent;
      if (L.text.length > this.lim.maxLineLength) {
        this.diag('error', 'line-too-long', `Line exceeds ${this.lim.maxLineLength} characters`, this.sp(L, 0, 1));
        this.idx++; continue;
      }
      if (fence) { md.push(L); if (fenceCloses(L.trimmed, fence)) fence = null; this.idx++; continue; }
      if (!md.length && this.memo && !isDirective(L) && !L.trimmed.startsWith('//')) {
        // a markdown run that already ended (closed by a complete line) is reused as-is
        const e = this.memo.md.get(L.no);
        if (e && e.text === L.text && e.blockIndent === blockIndent && this.idx + e.count <= this.lines.length) {
          this.idx += e.count; nodes.push(e.node); this.nodeCount++; this.diags.push(...e.diags); this.mdPrev = true;
          continue;
        }
      }
      const f = fenceOpen(L.trimmed);
      if (f && !isDirective(L)) { fence = f; pushMd(L); this.idx++; continue; }
      if (L.trimmed.startsWith('//')) { this.idx++; continue; }
      if (!isDirective(L)) { pushMd(L); this.idx++; continue; }
      if (L.indent < blockIndent) this.diag('warning', 'inconsistent-indent', 'Inconsistent indentation', this.sp(L, 0, L.indentChars), 'Use consistent indentation (2 spaces) inside a block.');
      else if (L.indent > blockIndent && (md.length || this.mdPrev)) this.diag('warning', 'unexpected-indent', 'Component is indented deeper than the surrounding text', this.sp(L, 0, L.indentChars), 'Place it at the same level as the text above, or under a parent component.');

      flush();
      if (this.nodeCount >= this.lim.maxNodes) {
        this.diag('error', 'limit-nodes', `Document exceeds ${this.lim.maxNodes} nodes`, this.sp(L, 0, 1));
        this.aborted = true; break;
      }
      const startIdx = this.idx, d0 = this.diags.length, n0 = this.nodeCount;
      if (this.memo) {
        const e = this.memo.dir.get(L.no);
        if (e && e.text === L.text && e.depth === depth && e.blockIndent === blockIndent && this.nodeCount + e.nodes <= this.lim.maxNodes && startIdx + e.count <= this.lines.length) {
          this.idx += e.count; this.nodeCount += e.nodes; this.diags.push(...e.diags); nodes.push(e.node);
          continue;
        }
      }
      const L0 = L;
      L = this.joinContinuation(L);
      this.idx++;
      let node: Node | { else: true; test: Expr | null; span: Span } | null = null;
      let ok = true;
      try { node = this.directive(L); } catch (e) {
        if (!(e instanceof ParseError)) throw e;
        this.diag('error', e.code, e.message, this.errSpan(L, e)); ok = false;
      }
      const ownerIndent = L.indent;
      let body: Node[] = [];
      if (depth + 1 > this.lim.maxDepth) {
        this.diag('error', 'limit-depth', `Nesting deeper than ${this.lim.maxDepth} levels`, this.sp(L, 0, 1));
        while (this.idx < this.lines.length && (this.lines[this.idx]!.blank || this.lines[this.idx]!.indent > ownerIndent)) this.idx++;
      } else body = this.parseBlock(ownerIndent, depth + 1);
      if (!ok || !node) continue;

      if ('else' in node) {
        const prev = nodes.at(-1);
        if (prev?.type !== 'If' || prev.branches.at(-1)!.test === null) {
          this.diag('error', 'orphan-else', '@else without a matching @if', node.span, 'An @else must directly follow an @if (or @else if) at the same indentation.');
        } else prev.branches.push({ test: node.test, children: body, span: node.span });
        continue;
      }
      this.nodeCount++;
      switch (node.type) {
        case 'If': node.branches[0]!.children = body; break;
        case 'Element': case 'For': case 'Component': node.children = body; break;
        case 'State': case 'Computed': case 'Markdown':
          if (body.length) this.diag('warning', 'unexpected-body', `@${node.type.toLowerCase()} does not take an indented body`, node.span);
          break;
      }
      nodes.push(node);
      // Closed (a complete line that cannot belong to it follows) and not an @if (a later @else mutates it): immutable from now on.
      if (this.memo && node.type !== 'If' && !this.aborted && this.idx < this.completeLines && !this.diags.slice(d0).some((x) => x.code.startsWith('limit-'))) {
        this.memo.dir.set(L0.no, { text: L0.text, count: this.idx - startIdx, node, diags: this.diags.slice(d0), nodes: this.nodeCount - n0, depth, blockIndent });
      }
    }
    flush();
    return nodes;
  }

  // ---------- directives ----------
  private directive(L: Line): Node | { else: true; test: Expr | null; span: Span } | null {
    const start = L.indentChars;
    const t = L.text.trimEnd();
    let p = start + 1;
    while (p < t.length && (isIdPart(t[p]) || t[p] === '.')) p++;
    const name = t.slice(start + 1, p);
    if (name.endsWith('.')) throw new ParseError('Component name cannot end with "."', p - 1, p);
    const nameSpan = this.sp(L, start, p);
    const fullSpan = this.sp(L, start, t.length);
    const lx = new Lexer(t, p);
    const ep = new ExprParser(lx, this.spanFn(L));

    switch (name) {
      case 'nextmd': {
        const v = t.slice(p).trim();
        if (!/^\d+\.\d+(\.\d+)?$/.test(v)) throw new ParseError('Expected a version like "@nextmd 0.1"', p, t.length);
        if (v.split('.')[0] !== SPEC_VERSION.split('.')[0]) this.diag('warning', 'spec-version', `Document targets NextMD ${v}, parser implements ${SPEC_VERSION}`, fullSpan);
        this.version = v;
        return null;
      }
      case 'state': case 'computed': {
        const id = lx.next();
        if (id.kind !== 'id') throw new ParseError(`Expected a name after @${name}`, id.start, Math.max(id.end, id.start + 1));
        ep.expectOp('=');
        const e = ep.parse(); ep.expectEnd();
        return name === 'state'
          ? { type: 'State', name: id.value as string, init: e, span: fullSpan }
          : { type: 'Computed', name: id.value as string, expr: e, span: fullSpan };
      }
      case 'component': {
        const id = lx.next();
        if (id.kind !== 'id') throw new ParseError('Expected a component name after @component', id.start, Math.max(id.end, id.start + 1));
        const params: Param[] = [];
        if (ep.isOp('(')) {
          lx.next();
          while (!ep.isOp(')')) {
            const pn = lx.next();
            if (pn.kind !== 'id') throw new ParseError('Expected a parameter name', pn.start, Math.max(pn.end, pn.start + 1));
            let def: Expr | undefined;
            let type: Param['type'];
            if (ep.isOp(':')) {
              lx.next();
              const tn = lx.next();
              if (tn.kind !== 'id' || !(PARAM_TYPES as readonly string[]).includes(tn.value as string)) throw new ParseError(`Unknown parameter type "${String(tn.value)}" (use ${PARAM_TYPES.join(', ')})`, tn.start, Math.max(tn.end, tn.start + 1));
              type = tn.value as Param['type'];
            }
            if (ep.isOp('=')) { lx.next(); def = ep.parse(); }
            params.push({ name: pn.value as string, type, default: def });
            if (ep.isOp(',')) lx.next(); else break;
          }
          ep.expectOp(')');
        }
        ep.expectEnd();
        return { type: 'Component', name: id.value as string, params, children: [], span: fullSpan };
      }
      case 'if': { const e = ep.parse(); ep.expectEnd(); return { type: 'If', branches: [{ test: e, children: [], span: fullSpan }], span: fullSpan } satisfies IfNode; }
      case 'else': {
        let test: Expr | null = null;
        if (!lx.restIsBlank()) {
          const k = lx.next();
          if (k.kind !== 'id' || k.value !== 'if') throw new ParseError('Expected "if" or end of line after @else', k.start, Math.max(k.end, k.start + 1));
          test = ep.parse(); ep.expectEnd();
        }
        return { else: true, test, span: fullSpan };
      }
      case 'for': {
        const a = lx.next();
        if (a.kind !== 'id') throw new ParseError('Expected a loop variable after @for', a.start, Math.max(a.end, a.start + 1));
        let item = a.value as string, index: string | undefined;
        if (ep.isOp(',')) { lx.next(); const b = lx.next(); if (b.kind !== 'id') throw new ParseError('Expected a second loop variable', b.start, Math.max(b.end, b.start + 1)); index = item; item = b.value as string; }
        const kw = lx.next();
        if (kw.kind !== 'id' || kw.value !== 'in') throw new ParseError('Expected "in" (e.g. @for item in items)', kw.start, Math.max(kw.end, kw.start + 1));
        const it = ep.parse();
        let key: Expr | undefined;
        const kt = lx.peek();
        if (kt.kind === 'id' && kt.value === 'key') {
          lx.next();
          if (!ep.isOp('=')) throw new ParseError('Expected "=" after key (e.g. @for p in products key=p.id)', kt.start, Math.max(kt.end, kt.start + 1));
          lx.next(); key = ep.parse();
        }
        ep.expectEnd();
        return { type: 'For', item, index, iterable: it, key, children: [], span: fullSpan };
      }
    }
    // generic element / component call
    const args: Arg[] = [];
    const mkArg = (v: Expr, nameAt?: number): Arg => ({ name: undefined, value: v, span: { start: nameAt === undefined ? v.span.start : this.pos(L, nameAt), end: v.span.end } });
    if (t[lx.cursor] === '(') {
      lx.next();
      while (!ep.isOp(')')) {
        const first = lx.peek();
        let argName: string | undefined;
        if (first.kind === 'id') {
          let q = first.end; while (t[q] === ' ') q++;
          if (t[q] === '=' && t[q + 1] !== '=') { lx.next(); lx.next(); argName = first.value as string; }
        }
        const a = mkArg(ep.parse(), argName ? first.start : undefined);
        a.name = argName;
        args.push(a);
        if (ep.isOp(',')) lx.next(); else break;
      }
      ep.expectOp(')');
    } else if (!lx.restIsBlank()) {
      // shorthand without parentheses: `@theme dark`, `@use components.Metric`, `@export A, B`
      for (;;) { args.push(mkArg(ep.parse())); if (ep.isOp(',')) lx.next(); else break; }
    }
    ep.expectEnd();
    return { type: 'Element', name, nameSpan, args, children: [], span: fullSpan };
  }

  // ---------- markdown ----------
  private markdown(lines: Line[], blockIndent: number): Node {
    const parts: MdPart[] = [];
    const rawLines: string[] = [];
    let fence: string | null = null;
    let buf = '';
    lines.forEach((L, i) => {
      let strip = 0, cols = 0;
      while (strip < L.indentChars && cols < blockIndent) { cols += L.text[strip] === '\t' ? 2 : 1; strip++; }
      const text = L.text.slice(strip);
      rawLines.push(text);
      const suffix = i < lines.length - 1 ? '\n' : '';
      const inFenceLine = fence !== null;
      const opens = !fence ? fenceOpen(L.trimmed) : null;
      if (fence && fenceCloses(L.trimmed, fence)) fence = null;
      else if (opens) fence = opens;
      if (inFenceLine || opens || !text.includes('{{')) { buf += text + suffix; return; }
      let pos = 0;
      for (;;) {
        const open = text.indexOf('{{', pos);
        if (open < 0) { buf += text.slice(pos) + suffix; break; }
        if (open > 0 && text[open - 1] === '\\') { buf += text.slice(pos, open - 1) + '{{'; pos = open + 2; continue; }
        const close = text.indexOf('}}', open + 2);
        if (close < 0) { buf += text.slice(pos) + suffix; break; }
        buf += text.slice(pos, open);
        const lx = new Lexer(L.text, strip + open + 2, strip + close);
        const ep = new ExprParser(lx, this.spanFn(L));
        try {
          const e = ep.parse(); ep.expectEnd();
          if (buf) parts.push(buf); buf = '';
          parts.push({ expr: e });
        } catch (err) {
          if (!(err instanceof ParseError)) throw err;
          this.diag('error', err.code, err.message, this.errSpan(L, err));
          buf += text.slice(open, close + 2);
        }
        pos = close + 2;
      }
    });
    if (buf) parts.push(buf);
    const first = lines[0]!, last = lines.at(-1)!;
    return { type: 'Markdown', raw: rawLines.join('\n'), parts, span: { start: { line: first.no, col: 1 }, end: { line: last.no, col: last.text.length + 1 } } };
  }
}

export function parse(source: string, options: ParseOptions = {}): ParseResult {
  const lim = { ...DEFAULT_PARSE_LIMITS, ...options.limits };
  const off = options.lineOffset ?? 0;
  if ((options.lines ? options.sourceLength ?? 0 : source.length) > lim.maxSourceLength) {
    const sp = { start: { line: 1 + off, col: 1 }, end: { line: 1 + off, col: 2 } };
    return { document: { type: 'Document', version: SPEC_VERSION, children: [], span: sp }, diagnostics: [{ severity: 'error', code: 'limit-source', message: `Source exceeds ${lim.maxSourceLength} characters`, span: sp, phase: 'syntax' }] };
  }
  const p = new Parser(source, options);
  const document = p.parseDocument();
  return { document, diagnostics: p.diags };
}
