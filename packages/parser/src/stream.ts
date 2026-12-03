import type { Diagnostic, Document, Node } from '@nextmd/core';
import { SPEC_VERSION } from '@nextmd/core';
import { continuationLength, fenceCloses, fenceOpen, isDirective, openDepth, parse, toLine, type ParseOptions, type ParseResult } from './parser';

const isElse = (t: string) => t.startsWith('@else') && !/[A-Za-z0-9_.]/.test(t[5] ?? ' ');

/**
 * Incremental parser for streamed (LLM) input.
 *
 * Top-level items are *closed* as soon as the next top-level directive starts on a complete line. Closed items are parsed once and
 * keep their node identity (so the runtime/renderer can reuse work); only the open tail is re-parsed per chunk. `finish()` yields a
 * document structurally identical to `parse(fullSource)`.
 */
export class IncrementalParser {
  private lines: string[] = [];
  private partial = '';
  private stable: Node[] = [];
  private stableDiags: Diagnostic[] = [];
  private stableEnd = 0;     // first line index not yet committed
  private scan = 0;          // next line index to scan for boundaries
  private fence: string | null = null;
  private version = SPEC_VERSION;
  private done = false;

  constructor(private options: ParseOptions = {}) {}

  get source(): string { return [...this.lines, this.partial].join('\n'); }
  get length(): number { return this.source.length; }

  write(chunk: string): ParseResult {
    if (this.done) throw new Error('stream already finished');
    const parts = (this.partial + chunk).split('\n');
    this.partial = parts.pop()!;
    this.lines.push(...parts);
    this.advance();
    return this.snapshot(false);
  }
  finish(): ParseResult { this.done = true; this.advance(); return this.snapshot(true); }

  private advance() {
    let boundary = -1;
    let i = this.scan;
    for (; i < this.lines.length; i++) {
      const L = toLine(this.lines[i]!, i + 1);
      if (this.fence) { if (fenceCloses(L.trimmed, this.fence)) this.fence = null; continue; }
      if (L.blank) continue;
      const f = fenceOpen(L.trimmed);
      if (f && !isDirective(L)) { this.fence = f; continue; }
      if (!isDirective(L)) continue;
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
      i += n;
    }
    this.scan = i;
    if (boundary > this.stableEnd) {
      const text = this.lines.slice(this.stableEnd, boundary).join('\n');
      const r = parse(text, { ...this.options, streaming: false, lineOffset: this.stableEnd });
      this.stable.push(...r.document.children);
      this.stableDiags.push(...r.diagnostics);
      if (r.document.version !== SPEC_VERSION) this.version = r.document.version;
      this.stableEnd = boundary;
    }
  }

  private snapshot(final: boolean): ParseResult {
    const all = [...this.lines.slice(this.stableEnd), this.partial];
    const tail = parse(all.join('\n'), { ...this.options, streaming: !final && (this.options.streaming ?? true), lineOffset: this.stableEnd });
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
