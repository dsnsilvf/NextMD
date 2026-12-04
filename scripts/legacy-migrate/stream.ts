import type { Diagnostic, Document, Node } from '@nextmd/core';
import { SPEC_VERSION } from '@nextmd/core';
import { BlockMemo, continuationLength, fenceCloses, fenceOpen, isDirective, openDepth, parse, toLine, type Line, type ParseOptions, type ParseResult } from './parser';

const isElse = (t: string) => t.startsWith('@else') && !/[A-Za-z0-9_.]/.test(t[5] ?? ' ');

/**
 * Incremental parser for streamed (LLM) input.
 *
 * Top-level items are *closed* as soon as the next top-level directive starts on a complete line. Closed items are parsed once and
 * keep their node identity (so the runtime/renderer can reuse work). Inside the still-open tail, every block that is already closed
 * (followed by a complete line that cannot belong to it) is memoized too — at any depth — so a document that is ONE huge top-level item
 * (a grid with hundreds of children) re-parses only its last, open child per chunk instead of everything. `finish()` yields a document
 * structurally identical to `parse(fullSource)` (fuzz-tested against random chunkings).
 */
export class IncrementalParser {
  private lines: string[] = [];
  /** Parsed line records of every COMPLETE line (absolute numbering), built once. */
  private lineObjs: Line[] = [];
  /** cum[i] = characters before line i (+1 per newline); lets the tail's size be known in O(1). */
  private cum: number[] = [0];
  private memo = new BlockMemo();
  private partial = '';
  private stable: Node[] = [];
  private stableDiags: Diagnostic[] = [];
  private stableEnd = 0;     // first line index not yet committed
  private scan = 0;          // next line index to scan for boundaries
  private fence: string | null = null;
  /** Indent of the directive that owns the open fence (its body contains the fence), or -1 when the fence is in the top-level block. */
  private fenceOwner = -1;
  /** Indents of the directives whose body the scan is currently inside (monotone stack). */
  private dirStack: number[] = [];
  private version = SPEC_VERSION;
  private done = false;

  constructor(private options: ParseOptions = {}) {}

  get source(): string { return [...this.lines, this.partial].join('\n'); }
  get length(): number { return this.source.length; }

  write(chunk: string): ParseResult {
    if (this.done) throw new Error('stream already finished');
    const parts = (this.partial + chunk).split('\n');
    this.partial = parts.pop()!;
    for (const t of parts) {
      this.lines.push(t);
      this.lineObjs.push(toLine(t.endsWith('\r') ? t.slice(0, -1) : t, this.lines.length));
      this.cum.push(this.cum[this.cum.length - 1]! + t.length + 1);
    }
    this.advance();
    return this.snapshot(false);
  }
  finish(): ParseResult { this.done = true; this.advance(); return this.snapshot(true); }

  private advance() {
    let boundary = -1;
    let i = this.scan;
    for (; i < this.lines.length; i++) {
      const L = toLine(this.lines[i]!, i + 1);
      // A fence opened inside a directive's body ends when the body does (a non-blank line at or below the owner's indent), exactly as in the parser.
      if (this.fence && this.fenceOwner >= 0 && !L.blank && L.indent <= this.fenceOwner) this.fence = null;
      if (this.fence) { if (fenceCloses(L.trimmed, this.fence)) this.fence = null; continue; }
      if (L.blank) continue;
      const pop = () => { while (this.dirStack.length && this.dirStack[this.dirStack.length - 1]! >= L.indent) this.dirStack.pop(); };
      const f = fenceOpen(L.trimmed);
      if (f && !isDirective(L)) { pop(); this.fence = f; this.fenceOwner = this.dirStack.length ? this.dirStack[this.dirStack.length - 1]! : -1; continue; }
      if (!isDirective(L)) { pop(); continue; }
      // continuation lines (multi-line args) belong to this directive
      let n = 0;
      if (openDepth(L.trimmed) > 0) {
        let wait = true;
        n = continuationLength(L.trimmed, (k) => { const x = this.lines[i + 1 + k]; if (x !== undefined) wait = false; return x; });
        if (!n) {
          // not balanced yet: need more complete lines, unless a blank line / limit already ended the attempt
          const upTo = Math.min(this.lines.length, i + 41);
          let ended = this.lines.length - (i + 1) >= 40;
          for (let k = i + 1; k < upTo; k++) if (this.lines[k]!.trim() === '') ended = true;
          if (!ended && (wait || this.lines.length - (i + 1) < 40)) break;
        }
      }
      if (L.indent === 0 && !isElse(L.trimmed)) boundary = i;
      pop(); this.dirStack.push(L.indent);
      i += n;
    }
    this.scan = i;
    if (boundary > this.stableEnd) {
      const r = parse('', { ...this.options, streaming: false, lineOffset: this.stableEnd, lines: this.lineObjs.slice(this.stableEnd, boundary), completeLines: boundary - this.stableEnd, memo: this.memo, sourceLength: this.cum[boundary]! - this.cum[this.stableEnd]! - 1 });
      this.stable.push(...r.document.children);
      this.stableDiags.push(...r.diagnostics);
      if (r.document.version !== SPEC_VERSION) this.version = r.document.version;
      this.stableEnd = boundary;
      this.memo.prune(boundary + 1);
    }
  }

  private snapshot(final: boolean): ParseResult {
    const tailLines = [...this.lineObjs.slice(this.stableEnd), toLine(this.partial.endsWith('\r') ? this.partial.slice(0, -1) : this.partial, this.lines.length + 1)];
    const tail = parse('', {
      ...this.options, streaming: !final && (this.options.streaming ?? true), lineOffset: this.stableEnd,
      lines: tailLines, completeLines: tailLines.length - 1, memo: this.memo,
      sourceLength: this.cum[this.lines.length]! - this.cum[this.stableEnd]! + this.partial.length,
    });
    const totalLines = this.lines.length + 1;
    const document: Document = {
      type: 'Document',
      version: tail.document.version !== SPEC_VERSION ? tail.document.version : this.version,
      children: [...this.stable, ...tail.document.children],
      span: { start: { line: 1, col: 1 }, end: { line: totalLines, col: this.partial.length + 1 } },
    };
    return { document, diagnostics: [...this.stableDiags, ...tail.diagnostics] };
  }
}

// ---------- text-level splitting (bundle / unpack) ----------
export interface TopLevelBlock { kind: 'module' | 'main' | 'other'; name?: string; start: number; end: number }
/** Splits a source into top-level blocks by line (fence- and continuation-aware). `end` is exclusive. */
export function splitTopLevel(source: string): { lines: string[]; blocks: TopLevelBlock[] } {
  const lines = source.split('\n').map((l) => (l.endsWith('\r') ? l.slice(0, -1) : l));
  const blocks: TopLevelBlock[] = [];
  let fence: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const L = toLine(lines[i]!, i + 1);
    const cur = blocks.at(-1);
    if (fence) { if (fenceCloses(L.trimmed, fence)) fence = null; if (cur) cur.end = i + 1; continue; }
    if (L.blank || L.indent > 0 || L.trimmed.startsWith('//')) { if (cur && !L.blank) cur.end = i + 1; continue; }
    const f = fenceOpen(L.trimmed);
    if (f && !isDirective(L)) { fence = f; if (cur?.kind === 'other') cur.end = i + 1; else blocks.push({ kind: 'other', start: i, end: i + 1 }); continue; }
    const mod = /^@module\s+([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\s*$/.exec(L.trimmed);
    if (mod) { blocks.push({ kind: 'module', name: mod[1], start: i, end: i + 1 }); continue; }
    if (/^@main\s*$/.test(L.trimmed)) { blocks.push({ kind: 'main', start: i, end: i + 1 }); continue; }
    if (cur?.kind === 'other') cur.end = i + 1; else blocks.push({ kind: 'other', start: i, end: i + 1 });
  }
  return { lines, blocks };
}
