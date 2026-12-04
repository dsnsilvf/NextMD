/**
 * ONE-SHOT migration tool (Phase 2.7): old indentation-structured NextMD → explicit `{ }` blocks.
 * It is NOT part of the product and uses the frozen legacy line rules; delete after the migration (kept in git history).
 * Text-level on purpose: comments, blank lines and the author's layout are preserved.
 */
import { fenceCloses, fenceOpen, continuationLength, isDirective, toLine } from './parser';

export function migrate(src: string): string {
  const raw = src.split('\n');
  const lines = raw.map((t, i) => toLine(t.endsWith('\r') ? t.slice(0, -1) : t, i + 1));
  const n = lines.length;
  // 1. logical directive lines (with continuation) and their body ranges
  interface D { first: number; last: number; indent: number; bodyEnd: number; isElse: boolean }
  const ds: D[] = [];
  let fence: string | null = null, fenceOwner = -1;
  const stack: number[] = [];
  for (let i = 0; i < n; i++) {
    const L = lines[i]!;
    if (fence && fenceOwner >= 0 && !L.blank && L.indent <= fenceOwner) fence = null;
    if (fence) { if (fenceCloses(L.trimmed, fence)) fence = null; continue; }
    if (L.blank) continue;
    const f = fenceOpen(L.trimmed);
    if (f && !isDirective(L)) { while (stack.length && stack.at(-1)! >= L.indent) stack.pop(); fence = f; fenceOwner = stack.length ? stack.at(-1)! : -1; continue; }
    if (L.trimmed.startsWith('//')) continue;
    if (!isDirective(L)) { while (stack.length && stack.at(-1)! >= L.indent) stack.pop(); continue; }
    const extra = continuationLength(L.trimmed, (k) => lines[i + 1 + k]?.text);
    const isElse = /^@else(?![A-Za-z0-9_.])/.test(L.trimmed);
    ds.push({ first: i, last: i + extra, indent: L.indent, bodyEnd: -1, isElse });
    while (stack.length && stack.at(-1)! >= L.indent) stack.pop();
    stack.push(L.indent);
    i += extra;
  }
  // body of each directive: following lines (blank/comment/md included) with indent > owner indent; trailing blanks/comments excluded
  for (const d of ds) {
    let end = d.last, hasBody = false;
    for (let j = d.last + 1; j < n; j++) {
      const L = lines[j]!;
      if (L.blank) continue;
      if (L.indent <= d.indent) break;
      hasBody = true; end = j;
    }
    d.bodyEnd = hasBody ? end : /^@(if|else|for|component)(?![A-Za-z0-9_.])/.test(lines[d.first]!.trimmed) ? d.last : -1;
  }
  // 2. emit
  const headerSuffix = new Map<number, string>();   // line index -> text appended (" {")
  const closers = new Map<number, number[]>();      // line index (after which) -> indents of closers to emit
  const elseMerge = new Set<number>();              // else lines whose previous closer is merged into them
  const byFirst = new Map<number, D>(); ds.forEach((d) => byFirst.set(d.first, d));
  for (const d of ds) if (d.bodyEnd >= 0) headerSuffix.set(d.last, ' {');
  const emptyBody = new Set(ds.filter((d) => d.bodyEnd === d.last).map((d) => d.first));
  const closeAfter = (d: D) => {
    // a closer is placed after the last body line; if the next directive is an @else at the same indent, it is merged into it
    let k = d.bodyEnd + 1;
    while (k < n && (lines[k]!.blank)) k++;
    const nxt = k < n ? byFirst.get(k) : undefined;
    if (nxt && nxt.isElse && nxt.indent === d.indent) { elseMerge.add(nxt.first); return; }
    const arr = closers.get(d.bodyEnd) ?? []; arr.push(d.indent); closers.set(d.bodyEnd, arr);
  };
  for (const d of ds) if (d.bodyEnd >= 0) closeAfter(d);
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    let t = raw[i]!;
    const d = byFirst.get(i);
    if (d && elseMerge.has(i)) { const ind = t.slice(0, lines[i]!.indentChars); t = ind + '} ' + t.slice(lines[i]!.indentChars); }
    if (headerSuffix.has(i)) t = t.replace(/\s+$/, '') + headerSuffix.get(i);
    out.push(t);
    const cl = closers.get(i);
    if (cl) for (const ind of cl.sort((a, b) => b - a)) out.push(' '.repeat(ind) + '}');
  }
  // @else with an empty body: needs its own braces handled by headerSuffix? (`@else` with no body gets no `{`)
  return out.join('\n');
}
