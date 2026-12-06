/** Diagnostics of a NextMD document as the AI harness grades them (Phase 2.7.6.3.4, closure finding O3).
 *  `host.create()` reports the validator's diagnostics (phase "semantic", with hints) and `runtime.render()` reports the runtime's own (phase "runtime", often the SAME problem at the SAME
 *  source range but reworded and without the hint). Concatenating both counted one defect twice. This module merges them: each render diagnostic is paired one-to-one with a creation
 *  diagnostic of the same code and source range (so two distinct occurrences at different ranges, or two real findings at one range reported twice by each side, are never collapsed), the most
 *  complete of the pair is kept (hint, then higher severity, then the validator's wording) and the result is ordered by source position. */
export interface HarnessDiag { severity: string; code: string; message: string; hint?: string; phase?: string; span?: { start: { line: number; col: number }; end: { line: number; col: number } } }
interface InstLike { diagnostics: readonly unknown[]; runtime: { render(): { diagnostics: readonly unknown[] } } }

const RANK: Record<string, number> = { error: 3, warning: 2, info: 1 };
const sameRange = (a: HarnessDiag, b: HarnessDiag) => !!a.span && !!b.span && a.span.start.line === b.span.start.line && a.span.start.col === b.span.start.col && a.span.end.line === b.span.end.line && a.span.end.col === b.span.end.col;
/** true when `a` is the more complete diagnostic of the two. */
const better = (a: HarnessDiag, b: HarnessDiag) => {
  if (!!a.hint !== !!b.hint) return !!a.hint;
  if ((RANK[a.severity] ?? 0) !== (RANK[b.severity] ?? 0)) return (RANK[a.severity] ?? 0) > (RANK[b.severity] ?? 0);
  if ((a.phase === 'semantic') !== (b.phase === 'semantic')) return a.phase === 'semantic';
  return false;
};
const pos = (d: HarnessDiag) => (d.span ? [d.span.start.line, d.span.start.col, d.span.end.line, d.span.end.col] : [Infinity, Infinity, Infinity, Infinity]);

/** Merges creation + render diagnostics (pure; inputs are not mutated). */
export function mergeDiagnostics(creation: readonly HarnessDiag[], render: readonly HarnessDiag[]): HarnessDiag[] {
  const out: HarnessDiag[] = creation.map((d) => ({ ...d })); const taken = new Set<number>();
  for (const r of render) {
    const i = out.findIndex((c, k) => !taken.has(k) && k < creation.length && c.code === r.code && sameRange(c, r));
    if (i < 0) { out.push({ ...r }); continue; }
    taken.add(i); const c = out[i]!;
    const keep = better(r, c) ? { ...r } : c; const other = keep === c ? r : c;
    if (!keep.hint && other.hint) keep.hint = other.hint;                                                       // never lose an actionable hint
    if ((RANK[other.severity] ?? 0) > (RANK[keep.severity] ?? 0)) keep.severity = other.severity;               // never downgrade
    out[i] = keep;
  }
  // deterministic order: source position, then code, then message (stable for equal keys)
  return out.map((d, i) => ({ d, i })).sort((x, y) => { const a = pos(x.d), b = pos(y.d); for (let k = 0; k < 4; k++) if (a[k] !== b[k]) return a[k]! < b[k]! ? -1 : 1; return x.d.code < y.d.code ? -1 : x.d.code > y.d.code ? 1 : x.d.message < y.d.message ? -1 : x.d.message > y.d.message ? 1 : x.i - y.i; }).map((x) => x.d);
}
/** Creation + render diagnostics of an instance, deduplicated. Call after `setSurface`. */
export const collectDiagnostics = (inst: InstLike): HarnessDiag[] => mergeDiagnostics(inst.diagnostics as HarnessDiag[], inst.runtime.render().diagnostics as HarnessDiag[]);
/** The pre-2.7.6.3.4 behaviour (plain concatenation), kept only so tests and the report can show before/after. */
export const collectDiagnosticsRaw = (inst: InstLike): HarnessDiag[] => [...(inst.diagnostics as HarnessDiag[]), ...(inst.runtime.render().diagnostics as HarnessDiag[])];
