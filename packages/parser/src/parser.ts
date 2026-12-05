import { PARAM_TYPES, SPEC_VERSION } from '@nextmd/core';
import type { Arg, Diagnostic, Document, Expr, IfNode, MdPart, Node, Param, Severity, Span } from '@nextmd/core';
import { ExprParser } from './expr';
import { isIdPart, isIdStart, Lexer, ParseError } from './lexer';

/**
 * NextMD structural grammar (Phase 2.7). The ONLY structure mechanism is the explicit block `{ … }`; indentation is cosmetic.
 *
 *   document  := item*
 *   item      := directive | markdown-line | comment | '}'          (the '}' closes the innermost open block)
 *   directive := '@' name [ '(' args ')' | shorthand-args ] [ '{' item* '}' ]
 *   comment   := '//' … end of line
 *
 * Lexical rules (see docs/language/grammar.md):
 *  - A line whose first non-blank characters are '@' + identifier starts a directive; the same is true after a completed directive on the same line (compact form).
 *  - A line whose first non-blank character is '}' closes a block, as does a '}' that follows a completed directive on the same line.
 *  - Everything else at the start of a line is Markdown. Markdown is never examined for braces, except `{{ expr }}` interpolation; literal structural
 *    characters at the start of a Markdown line are escaped (`\@`, `\}`, `\/\/`).
 *  - Fenced code blocks (``` or ~~~) are opaque: braces, '@' and '//' inside are plain text.
 *  - Braces inside strings and expressions (object literals) are consumed by the expression lexer and are never structural.
 *  - Compact blocks (`@row { @a() @b() }`) hold components only.
 */
export interface ParseLimits { maxSourceLength: number; maxDepth: number; maxNodes: number; maxLineLength: number; maxBlockChildren: number }
export const DEFAULT_PARSE_LIMITS: ParseLimits = { maxSourceLength: 500_000, maxDepth: 40, maxNodes: 20_000, maxLineLength: 4_000, maxBlockChildren: 20_000 };
export interface ParseOptions {
  /** Source may be cut mid-way (LLM streaming): errors at the end of the input become "incomplete" info. */
  streaming?: boolean;
  limits?: Partial<ParseLimits>;
  /** Added to every reported line number (used by the incremental parser). */
  lineOffset?: number;
  /** Collect `//` comments (offsets) so the formatter can keep them. */
  comments?: boolean;
}
/** Extent of a top-level node in the parsed text (offsets), used by the incremental parser and the bundler. */
export interface TopLevelExtent { start: number; end: number }
export interface CommentExtent { start: number; end: number }
export interface ParseResult { comments?: CommentExtent[]; /** Source extent of every parsed node (offsets in the parsed text). */ extents?: WeakMap<object, TopLevelExtent>; document: Document; diagnostics: Diagnostic[]; tops: TopLevelExtent[]; /** Offset of the first directive whose header failed to parse (what follows may be an artifact of truncated input). */ failedAt?: number }

export function fenceOpen(t: string): string | null {
  const c = t[0];
  if (c !== '`' && c !== '~') return null;
  let n = 0; while (t[n] === c) n++;
  return n >= 3 ? c!.repeat(n) : null;
}
export const fenceCloses = (t: string, f: string) => t.startsWith(f) && t.slice(f.length).trim() === '' && t[0] === f[0];
const isDirectiveAt = (t: string, i: number) => t[i] === '@' && isIdStart(t[i + 1]);
const isHBlank = (c: string | undefined) => c === ' ' || c === '\t' || c === '\r';

interface MdLine { start: number; end: number }
type ElseMarker = { else: true; test: Expr | null; span: Span; children: Node[] };

const SHEET = new Set(['theme', 'style', 'variant']);
class Parser {
  diags: Diagnostic[] = [];
  nodeCount = 0;
  aborted = false;
  version = SPEC_VERSION;
  lim: ParseLimits;
  lineStarts: number[] = [0];
  lastLine = 0;
  p = 0;
  tops: TopLevelExtent[] = [];
  failedAt: number | undefined;
  ext = new WeakMap<object, TopLevelExtent>();
  comments: CommentExtent[] | undefined;
  private off: number;

  constructor(private text: string, private opts: ParseOptions) {
    this.lim = { ...DEFAULT_PARSE_LIMITS, ...opts.limits };
    this.off = opts.lineOffset ?? 0;
    if (opts.comments) this.comments = [];
    for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) this.lineStarts.push(i + 1);
    let last = 0;
    for (let k = this.lineStarts.length - 1; k >= 0; k--) {
      const s = this.lineStarts[k]!, e = k + 1 < this.lineStarts.length ? this.lineStarts[k + 1]! - 1 : text.length;
      if (text.slice(s, e).trim() !== '') { last = k + 1 + this.off; break; }
    }
    this.lastLine = last;
  }

  diag(severity: Severity, code: string, message: string, span: Span, hint?: string) {
    if (this.opts.streaming && severity === 'error' && (span.end.line >= this.lastLine || code === 'unclosed-block')) {
      this.diags.push({ severity: 'info', code: 'incomplete', message: `Incomplete input: ${message}`, span, phase: 'syntax' });
      return;
    }
    this.diags.push({ severity, code, message, span, hint, phase: 'syntax' });
  }

  pos(o: number) {
    let lo = 0, hi = this.lineStarts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.lineStarts[mid]! <= o) lo = mid; else hi = mid - 1; }
    return { line: lo + 1 + this.off, col: o - this.lineStarts[lo]! + 1 };
  }
  sp(a: number, b: number): Span { return { start: this.pos(a), end: this.pos(Math.max(b, a)) }; }
  private errSpan(e: ParseError): Span { return this.sp(e.start, Math.max(e.end, e.start + 1)); }
  private eol(p: number) { const i = this.text.indexOf('\n', p); return i < 0 ? this.text.length : i; }
  private lineStart(p: number) { return this.text.lastIndexOf('\n', p - 1) + 1; }
  private blankBefore(ls: number, q: number) { for (let i = ls; i < q; i++) if (!isHBlank(this.text[i])) return false; return true; }

  parseDocument(): Document {
    const nodes = this.parseBody(0, null, this.tops);
    const lastLn = this.lineStarts.length + this.off;
    return { type: 'Document', version: this.version, children: nodes, span: { start: { line: 1 + this.off, col: 1 }, end: { line: lastLn, col: this.text.length - this.lineStarts.at(-1)! + 1 } } };
  }

  /** Parses items until the matching '}' (when `opener` is set) or the end of the text. */
  private parseBody(depth: number, opener: { span: Span; name: string } | null, track?: TopLevelExtent[]): Node[] {
    const text = this.text, len = text.length;
    const nodes: Node[] = [];
    let md: MdLine[] = [];
    let fence: string | null = null;
    const flush = () => {
      while (md.length && this.isBlankLine(md.at(-1)!)) md.pop();
      while (md.length && this.isBlankLine(md[0]!)) md.shift();
      if (md.length) {
        const node = this.markdown(md);
        nodes.push(node); this.nodeCount++;
        this.ext.set(node, { start: md[0]!.start, end: md.at(-1)!.end });
        track?.push({ start: md[0]!.start, end: md.at(-1)!.end });
      }
      md = [];
    };
    let closed = false;
    while (!this.aborted) {
      let q = this.p;
      if (fence) {
        if (q >= len) break;
        const e = this.eol(q), line = { start: q, end: this.lineEnd(q, e) };
        md.push(line);
        if (fenceCloses(text.slice(line.start, line.end).trim(), fence)) fence = null;
        this.p = e + 1; continue;
      }
      while (q < len && isHBlank(text[q])) q++;
      if (q >= len) { this.p = len; break; }
      const c = text[q]!;
      if (c === '\n') { if (md.length) md.push({ start: q, end: q }); this.p = q + 1; continue; }
      const ls = this.lineStart(q), atStart = this.blankBefore(ls, q);
      if (c === '}') {
        if (opener) { flush(); this.p = q + 1; closed = true; break; }
        this.diag('error', 'unmatched-brace', 'Unmatched "}"', this.sp(q, q + 1), 'There is no open block to close here. To write a literal brace at the start of a line, escape it: \\}');
        this.p = q + 1; continue;
      }
      if (c === '/' && text[q + 1] === '/') { const ce = this.eol(q); this.comments?.push({ start: q, end: this.lineEnd(q, ce) }); this.p = ce; continue; }
      const e = this.eol(q);
      if (e - ls > this.lim.maxLineLength) {
        this.diag('error', 'line-too-long', `Line exceeds ${this.lim.maxLineLength} characters`, this.sp(ls, ls + 1));
        this.p = e + 1; continue;
      }
      if (isDirectiveAt(text, q)) {
        flush();
        if (this.nodeCount >= this.lim.maxNodes) { this.diag('error', 'limit-nodes', `Document exceeds ${this.lim.maxNodes} nodes`, this.sp(q, q + 1)); this.aborted = true; break; }
        if (nodes.length >= this.lim.maxBlockChildren) { this.diag('error', 'limit-block', `A block holds more than ${this.lim.maxBlockChildren} items`, this.sp(q, q + 1)); this.aborted = true; break; }
        const start = q;
        this.p = q;
        const node = this.directive(depth);
        if (!node) { if (track && this.p > start) { /* @nextmd */ } continue; }
        if ('else' in node) {
          const prev = nodes.at(-1);
          if (prev?.type !== 'If' || prev.branches.at(-1)!.test === null) {
            this.diag('error', 'orphan-else', '@else without a matching @if', node.span, 'An @else must directly follow the closing brace of an @if (or @else if): } @else { … }');
          } else { const br = { test: node.test, children: node.children, span: node.span }; prev.branches.push(br); this.ext.set(br, { start, end: this.p }); const pe = this.ext.get(prev); if (pe) pe.end = this.p; if (track?.length) track[track.length - 1]!.end = this.p; }
          continue;
        }
        this.nodeCount++;
        nodes.push(node);
        this.ext.set(node, { start, end: this.p });
        track?.push({ start, end: this.p });
        continue;
      }
      if (!atStart) {
        this.diag('error', 'unexpected-text', 'Unexpected text after a component on the same line', this.sp(q, e), opener && SHEET.has(opener.name) ? `Declarations go one per line inside @${opener.name}: write "bg: \"#fff\"" on its own line, not inline after "{".` : 'Put Markdown on its own line. Compact blocks (@row { @a() @b() }) hold components only.');
        this.p = e; continue;
      }
      if (e - ls > this.lim.maxLineLength) {
        this.diag('error', 'line-too-long', `Line exceeds ${this.lim.maxLineLength} characters`, this.sp(ls, ls + 1));
        this.p = e + 1; continue;
      }
      const line = { start: ls, end: this.lineEnd(ls, e) };
      const f = fenceOpen(text.slice(q, line.end).trim());
      if (f) fence = f;
      md.push(line);
      this.p = e + 1;
    }
    if (fence) this.diag('warning', 'unterminated-fence', 'Code fence is never closed', this.sp(md[0]?.start ?? this.p, md[0]?.start ?? this.p));
    flush();
    if (opener && !closed) this.diag('error', 'unclosed-block', `Missing "}" for the @${opener.name} block opened here`, opener.span, 'Every "{" that opens a block needs a matching "}".');
    return nodes;
  }

  private lineEnd(s: number, e: number) { return e > s && this.text[e - 1] === '\r' ? e - 1 : e; }
  private isBlankLine(l: MdLine) { return this.text.slice(l.start, l.end).trim() === ''; }

  /** `{` (same line) opens a block; returns the offset right after the header and whether a block follows. */
  private blockAhead(from: number): { at: number; block: boolean } {
    let x = from;
    while (isHBlank(this.text[x])) x++;
    return this.text[x] === '{' ? { at: x, block: true } : { at: from, block: false };
  }

  private directive(depth: number): Node | ElseMarker | null {
    const text = this.text, start = this.p;
    let p = start + 1;
    while (p < text.length && (isIdPart(text[p]) || text[p] === '.')) p++;
    const name = text.slice(start + 1, p);
    try {
      if (name.endsWith('.')) throw new ParseError('Component name cannot end with "."', p - 1, p);
      return this.directiveBody(name, start, p, depth);
    } catch (e) {
      if (!(e instanceof ParseError)) throw e;
      this.diag('error', e.code, e.message, this.errSpan(e));
      this.failedAt ??= start;
      // recovery: drop the rest of the line; if the line ends by opening a block, consume (and discard) it so braces stay balanced
      const eol = this.eol(start);
      let end = eol; while (end > start && isHBlank(text[end - 1])) end--;
      const fromHere = Math.max(this.p, start);
      this.p = eol + 1 > text.length ? text.length : eol;
      if (text[end - 1] === '{' && end - 1 >= start) {
        this.p = end;
        this.parseBody(depth + 1, { span: this.sp(start, end), name }, undefined);
      } else if (fromHere > eol) this.p = fromHere;
      return null;
    }
  }

  private expectBlock(lx: Lexer, what: string): number {
    const t = lx.peek();
    if (t.kind === 'op' && t.value === '{') return t.start;
    throw new ParseError(`Expected "{" to open the body of ${what}`, t.start, Math.max(t.end, t.start + 1), 'expected-block');
  }

  private directiveBody(name: string, start: number, p: number, depth: number): Node | ElseMarker | null {
    const text = this.text;
    const lx = new Lexer(text, p, text.length, true);
    const ep = new ExprParser(lx, (a, b) => this.sp(a, b));
    const open = (at: number, label: string) => {
      if (depth + 1 > this.lim.maxDepth) {
        this.diag('error', 'limit-depth', `Nesting deeper than ${this.lim.maxDepth} levels`, this.sp(start, start + 1));
        this.aborted = true; return [] as Node[];
      }
      this.p = at + 1;
      return this.parseBody(depth + 1, { span: this.sp(start, at), name: label });
    };
    const headerEnd = () => lx.lastEnd;
    const leafEnd = (): void => {
      const t = lx.peek();
      if (t.kind !== 'eof') throw new ParseError(`Unexpected "${String(t.value)}"`, t.start, Math.max(t.end, t.start + 1), 'unexpected-token');
      this.p = Math.max(lx.lastEnd, p);
    };

    switch (name) {
      case 'nextmd': {
        const eol = this.eol(p);
        const v = text.slice(p, eol).replace(/\/\/.*$/, '').trim();
        if (!/^\d+\.\d+(\.\d+)?$/.test(v)) throw new ParseError('Expected a version like "@nextmd 0.1"', p, eol);
        if (v.split('.')[0] !== SPEC_VERSION.split('.')[0]) this.diag('warning', 'spec-version', `Document targets NextMD ${v}, parser implements ${SPEC_VERSION}`, this.sp(start, eol));
        this.version = v; this.p = eol; return null;
      }
      case 'state': case 'computed': {
        const id = lx.next();
        if (id.kind !== 'id') throw new ParseError(`Expected a name after @${name}`, id.start, Math.max(id.end, id.start + 1));
        ep.expectOp('=');
        const e = ep.parse();
        leafEnd();
        const span = this.sp(start, headerEnd());
        return name === 'state' ? { type: 'State', name: id.value as string, init: e, span } : { type: 'Computed', name: id.value as string, expr: e, span };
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
            let def: Expr | undefined, type: Param['type'];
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
        const span = this.sp(start, headerEnd());
        const at = this.expectBlock(lx, `@component ${String(id.value)}`);
        return { type: 'Component', name: id.value as string, params, children: open(at, `component ${String(id.value)}`), span };
      }
      case 'if': {
        const e = ep.parse();
        const span = this.sp(start, headerEnd());
        const at = this.expectBlock(lx, '@if');
        const br = { test: e, children: open(at, 'if'), span };
        this.ext.set(br, { start, end: this.p });
        return { type: 'If', branches: [br], span } satisfies IfNode;
      }
      case 'else': {
        let test: Expr | null = null;
        if (lx.peek().kind === 'id') {
          const k = lx.next();
          if (k.value !== 'if') throw new ParseError('Expected "if" or "{" after @else', k.start, Math.max(k.end, k.start + 1));
          test = ep.parse();
        }
        const span = this.sp(start, headerEnd());
        const at = this.expectBlock(lx, '@else');
        return { else: true, test, span, children: open(at, 'else') };
      }
      case 'for': {
        const a = lx.next();
        if (a.kind !== 'id') throw new ParseError('Expected a loop variable after @for', a.start, Math.max(a.end, a.start + 1));
        let item = a.value as string, index: string | undefined;
        if (ep.isOp(',')) { lx.next(); const b = lx.next(); if (b.kind !== 'id') throw new ParseError('Expected a second loop variable', b.start, Math.max(b.end, b.start + 1)); index = item; item = b.value as string; }
        const kw = lx.next();
        if (kw.kind !== 'id' || kw.value !== 'in') throw new ParseError('Expected "in" (e.g. @for item in items { … })', kw.start, Math.max(kw.end, kw.start + 1));
        const it = ep.parse();
        let key: Expr | undefined;
        const kt = lx.peek();
        if (kt.kind === 'id' && kt.value === 'key') {
          lx.next();
          if (!ep.isOp('=')) throw new ParseError('Expected "=" after key (e.g. @for p in products key=p.id { … })', kt.start, Math.max(kt.end, kt.start + 1));
          lx.next(); key = ep.parse();
        }
        const span = this.sp(start, headerEnd());
        const at = this.expectBlock(lx, '@for');
        return { type: 'For', item, index, iterable: it, key, children: open(at, 'for'), span };
      }
    }

    // generic element / component call
    const args: Arg[] = [];
    const mkArg = (v: Expr, nameAt?: number): Arg => ({ name: undefined, value: v, span: { start: nameAt === undefined ? v.span.start : this.pos(nameAt), end: v.span.end } });
    let q = p; while (isHBlank(text[q])) q++;
    let endOfHeader = p;
    let blockAt = -1;
    if (text[q] === '(') {
      lx.pos = q;
      lx.next();
      while (!ep.isOp(')')) {
        const first = lx.peek();
        let argName: string | undefined;
        if (first.kind === 'id') {
          let r = first.end;
          let full = first.value as string, toks = 1;
          // responsive form: `md.cols=2` (breakpoint prefix, a dot, the property)
          if (text[r] === '.' && isIdStart(text[r + 1])) { let k = r + 1; while (isIdPart(text[k])) k++; full += text.slice(r, k); toks = 3; r = k; }
          while (text[r] === ' ') r++;
          if (text[r] === '=' && text[r + 1] !== '=') { for (let t = 0; t < toks + 1; t++) lx.next(); argName = full; }
        }
        const a = mkArg(ep.parse(), argName ? first.start : undefined);
        a.name = argName;
        args.push(a);
        if (ep.isOp(',')) lx.next(); else break;
      }
      ep.expectOp(')');
      endOfHeader = lx.lastEnd;
      const b = this.blockAhead(endOfHeader);
      if (b.block) blockAt = b.at; else this.p = endOfHeader;
      // text directly after `)` that is neither a block, another component, a closing brace, a comment nor the end of the line is an error
    } else if (text[q] === '{') {
      blockAt = q;
    } else if (q >= text.length || text[q] === '\n' || text[q] === '@' || text[q] === '}' || (text[q] === '/' && text[q + 1] === '/')) {
      this.p = p;
    } else {
      // shorthand without parentheses: `@theme dark`, `@use components.Metric`, `@export A, B`
      lx.pos = q;
      for (;;) { args.push(mkArg(ep.parse())); if (ep.isOp(',')) lx.next(); else break; }
      const t = lx.peek();
      if (t.kind === 'op' && t.value === '{') blockAt = t.start;
      else if (t.kind !== 'eof') throw new ParseError(`Unexpected "${String(t.value)}"`, t.start, Math.max(t.end, t.start + 1), 'unexpected-token');
      endOfHeader = lx.lastEnd;
      if (blockAt < 0) this.p = endOfHeader;
    }
    const nameSpan = this.sp(start, p);
    const span = this.sp(start, endOfHeader);
    const children = blockAt >= 0 ? open(blockAt, name) : [];
    return { type: 'Element', name, nameSpan, args, children, span };
  }

  // ---------- markdown ----------
  private markdown(lines: MdLine[]): Node {
    const text = this.text;
    const parts: MdPart[] = [];
    const rawLines: string[] = [];
    let fence: string | null = null, buf = '';
    // the first non-blank line sets the base indentation that is removed (cosmetic indentation of the block)
    const firstNb = lines.find((l) => !this.isBlankLine(l))!;
    let base = 0;
    for (let i = firstNb.start; i < firstNb.end && (text[i] === ' ' || text[i] === '\t'); i++) base += text[i] === '\t' ? 2 : 1;
    lines.forEach((L, i) => {
      let strip = 0, cols = 0;
      while (L.start + strip < L.end && (text[L.start + strip] === ' ' || text[L.start + strip] === '\t') && cols < base) { cols += text[L.start + strip] === '\t' ? 2 : 1; strip++; }
      const lineText = text.slice(L.start + strip, L.end);
      rawLines.push(lineText);
      const suffix = i < lines.length - 1 ? '\n' : '';
      const trimmed = lineText.trim();
      const inFenceLine = fence !== null;
      const opens = !fence ? fenceOpen(trimmed) : null;
      if (fence && fenceCloses(trimmed, fence)) fence = null;
      else if (opens) fence = opens;
      if (inFenceLine || opens || !lineText.includes('{{')) { buf += lineText + suffix; return; }
      let pos = 0;
      for (;;) {
        const open = lineText.indexOf('{{', pos);
        if (open < 0) { buf += lineText.slice(pos) + suffix; break; }
        if (open > 0 && lineText[open - 1] === '\\') { buf += lineText.slice(pos, open - 1) + '{{'; pos = open + 2; continue; }
        const close = lineText.indexOf('}}', open + 2);
        if (close < 0) { buf += lineText.slice(pos) + suffix; break; }
        buf += lineText.slice(pos, open);
        const abs = L.start + strip;
        const lx = new Lexer(text, abs + open + 2, abs + close);
        const ep = new ExprParser(lx, (a, b) => this.sp(a, b));
        try {
          const e = ep.parse(); ep.expectEnd();
          if (buf) parts.push(buf); buf = '';
          parts.push({ expr: e });
        } catch (err) {
          if (!(err instanceof ParseError)) throw err;
          this.diag('error', err.code, err.message, this.errSpan(err));
          buf += lineText.slice(open, close + 2);
        }
        pos = close + 2;
      }
    });
    if (buf) parts.push(buf);
    const first = lines[0]!, last = lines.at(-1)!;
    return { type: 'Markdown', raw: rawLines.join('\n'), parts, span: { start: { ...this.pos(first.start), col: 1 }, end: this.pos(last.end) } };
  }
}

export function parse(source: string, options: ParseOptions = {}): ParseResult {
  const lim = { ...DEFAULT_PARSE_LIMITS, ...options.limits };
  const off = options.lineOffset ?? 0;
  if (source.length > lim.maxSourceLength) {
    const sp = { start: { line: 1 + off, col: 1 }, end: { line: 1 + off, col: 2 } };
    return { document: { type: 'Document', version: SPEC_VERSION, children: [], span: sp }, diagnostics: [{ severity: 'error', code: 'limit-source', message: `Source exceeds ${lim.maxSourceLength} characters`, span: sp, phase: 'syntax' }], tops: [] };
  }
  const p = new Parser(source, options);
  const document = p.parseDocument();
  return { document, diagnostics: p.diags, tops: p.tops, failedAt: p.failedAt, extents: p.ext, comments: p.comments };
}
