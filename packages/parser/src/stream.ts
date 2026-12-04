import type { Diagnostic, Document, Node } from '@nextmd/core';
import { SPEC_VERSION } from '@nextmd/core';
import { DEFAULT_PARSE_LIMITS, parse, type ParseOptions, type ParseResult, type TopLevelExtent } from './parser';

/**
 * Incremental parser for streamed (LLM) input.
 *
 * Top-level items are *closed* as soon as another top-level item starts on a later line; closed items are parsed once, keep their node
 * identity (so the runtime/renderer can reuse work) and are never parsed again. Only the still-open tail (the last top-level item) is
 * re-parsed per chunk. `finish()` yields a document structurally identical to `parse(fullSource)` (fuzz-tested against random chunkings).
 */
export class IncrementalParser {
  private text = '';
  private off = 0;          // offset in `text` where the not-yet-committed tail starts (always at a line start)
  private lines = 0;        // number of lines before `off`
  private stable: Node[] = [];
  private stableDiags: Diagnostic[] = [];
  private version = SPEC_VERSION;
  private done = false;
  /** Result of the previous tail parse, used to keep the identity of children that did not change. */
  private prev: { text: string; children: Node[]; ext: WeakMap<object, TopLevelExtent> } | null = null;

  constructor(private options: ParseOptions = {}) {}

  get source(): string { return this.text; }
  get length(): number { return this.text.length; }

  write(chunk: string): ParseResult {
    if (this.done) throw new Error('stream already finished');
    this.text += chunk;
    return this.step(false);
  }
  finish(): ParseResult { this.done = true; return this.step(true); }

  private step(final: boolean): ParseResult {
    const lim = { ...DEFAULT_PARSE_LIMITS, ...this.options.limits };
    const tailText = this.text.slice(this.off);
    if (this.text.length > lim.maxSourceLength) {
      const r = parse(this.text, { ...this.options, streaming: false });
      return r;
    }
    const tail = parse(tailText, { ...this.options, streaming: !final && (this.options.streaming ?? true), lineOffset: this.lines });
    if (tail.document.version !== SPEC_VERSION) this.version = tail.document.version;
    // Commit the top-level items before some later item `m`, provided: item `m` starts a complete line, and nothing before it is "dirty"
    // (an error there may only be an artifact of the truncated input — e.g. a multi-line argument list whose closing bracket has not
    // arrived — so such items stay in the re-parsed tail until the error is behind a later, clean point).
    if (!final && tail.tops.length >= 2 && tail.tops.length === tail.document.children.length) {
      const lineOfOffset = (o: number) => { let n = 0; for (let k = 0; k < o; k++) if (tailText.charCodeAt(k) === 10) n++; return n; };
      const failedAt = tail.failedAt ?? Infinity;
      for (let m = tail.tops.length - 1; m >= 1; m--) {
        const top = tail.tops[m]!, prevEnd = tail.tops[m - 1]!.end;
        if (prevEnd > failedAt || top.start > failedAt) continue;
        const ls = tailText.lastIndexOf('\n', top.start - 1) + 1;
        if (ls > 0 && ls >= prevEnd && tailText.slice(ls, top.start).trim() === '' && tailText.indexOf('\n', top.start) >= 0) {
          const nl = lineOfOffset(ls);
          const limitLine = this.lines + nl; // diagnostics starting above this line are final
          this.stable.push(...tail.document.children.slice(0, m));
          this.stableDiags.push(...tail.diagnostics.filter((d) => d.span.start.line <= limitLine && d.code !== 'incomplete'));
          this.off += ls; this.lines += nl; this.prev = null;
          return this.step(false);
        }
      }
    }
    if (this.prev && tail.extents) graft(tail.document.children, tailText, tail.extents, this.prev);
    this.prev = tail.extents ? { text: tailText, children: tail.document.children, ext: tail.extents } : null;
    const document: Document = {
      type: 'Document', version: tail.document.version !== SPEC_VERSION ? tail.document.version : this.version,
      children: [...this.stable, ...tail.document.children],
      span: { start: { line: 1, col: 1 }, end: tail.document.span.end },
    };
    return { document, diagnostics: [...this.stableDiags, ...tail.diagnostics], tops: tail.tops };
  }
}

// ---------- top-level splitting (bundle / unpack) ----------
export interface TopLevelBlock { kind: 'module' | 'main' | 'other'; name?: string; start: number; end: number; /** offsets of the text between the braces (module/main only) */ body?: [number, number] }
/** Splits a source into its top-level items using the real grammar. `start`/`end` are 0-based line indices (end exclusive). */
export function splitTopLevel(source: string): { lines: string[]; blocks: TopLevelBlock[] } {
  const lines = source.split('\n').map((l) => (l.endsWith('\r') ? l.slice(0, -1) : l));
  const r = parse(source);
  const lineOf = (o: number) => { let n = 0; for (let i = 0; i < o && i < source.length; i++) if (source.charCodeAt(i) === 10) n++; return n; };
  const blocks: TopLevelBlock[] = [];
  r.document.children.forEach((n, i) => {
    const t = r.tops[i];
    if (!t) return;
    const start = lineOf(t.start), end = lineOf(t.end) + 1;
    if (n.type === 'Element' && (n.name === 'module' || n.name === 'main')) {
      const open = source.indexOf('{', t.start);
      const name = n.name === 'module' ? n.args[0]?.value.type === 'Identifier' ? n.args[0].value.name : n.args[0]?.value.type === 'Member' ? memberPath(n.args[0].value) : undefined : undefined;
      blocks.push({ kind: n.name, name, start, end, body: [open + 1, t.end - 1] });
    } else {
      const prev = blocks.at(-1);
      if (prev?.kind === 'other') prev.end = end; else blocks.push({ kind: 'other', start, end });
    }
  });
  return { lines, blocks };
}
function memberPath(e: import('@nextmd/core').Expr): string | undefined {
  if (e.type === 'Identifier') return e.name;
  if (e.type === 'Member') { const o = memberPath(e.object); return o ? `${o}.${e.property}` : undefined; }
  return undefined;
}

type Prev = { text: string; children: Node[]; ext: WeakMap<object, TopLevelExtent> };
/**
 * Keeps object identity of nodes that are textually identical to the previous snapshot (closed children of the open item) so the runtime's
 * resolver cache and the renderer can reuse them. Children are only reused when they are followed by a sibling (so they are closed).
 */
function graft(fresh: Node[], text: string, ext: WeakMap<object, TopLevelExtent>, prev: Prev): void {
  const walk = (a: Node[], b: Node[], ea: WeakMap<object, TopLevelExtent>, ta: string, eb: WeakMap<object, TopLevelExtent>, tb: string) => {
    for (let i = 0; i < a.length && i < b.length; i++) {
      const x = a[i]!, y = b[i]!;
      if (x.type !== y.type) return;
      const rx = ea.get(x), ry = eb.get(y);
      if (!rx || !ry) return;
      const closed = i < a.length - 1; 
      if (closed && rx.end - rx.start === ry.end - ry.start && ta.slice(rx.start, rx.end) === tb.slice(ry.start, ry.end) && sameLines(x, y, ta, rx, tb, ry)) { a[i] = y; ea.set(y, rx); continue; }
      if (x.type === 'Element' && y.type === 'Element' && x.name === y.name) { walk(x.children, y.children, ea, ta, eb, tb); }
      else if ((x.type === 'For' || x.type === 'Component') && y.type === x.type) walk(x.children, (y as typeof x).children, ea, ta, eb, tb);
      else if (x.type === 'If' && y.type === 'If') { const n = Math.min(x.branches.length, y.branches.length); for (let k = 0; k < n; k++) walk(x.branches[k]!.children, y.branches[k]!.children, ea, ta, eb, tb); }
    }
  };
  walk(fresh, prev.children, ext, text, prev.ext, prev.text);
}
/** Identity may be reused only if the node sits on the same lines (spans carry absolute line numbers). */
function sameLines(x: Node, y: Node, ta: string, rx: TopLevelExtent, tb: string, ry: TopLevelExtent): boolean {
  void ta; void tb; void rx; void ry;
  return x.span.start.line === y.span.start.line && x.span.end.line === y.span.end.line;
}
