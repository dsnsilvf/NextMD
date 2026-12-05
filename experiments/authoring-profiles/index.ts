/** Phase 2.7.4.2 — EXPERIMENTAL authoring profiles: public API of the isolated module. Production defaults are untouched; nothing in packages/ imports this. */
import { parse, printDocument } from '@nextmd/parser';
import { createDefaultRegistry } from '@nextmd/components';
import { validate, createRuntime } from '@nextmd/runtime';
import { printExpr } from '@nextmd/parser';
import type { Diagnostic, Document, Expr, Node } from '@nextmd/core';
import { Adapter, type PDiag, type Direction } from './adapter.ts';
import type { ProfileName } from './vocabulary.ts';
export type { PDiag } from './adapter.ts';
export type { ProfileName } from './vocabulary.ts';
export type Syntax = ProfileName | 'canonical';
const REG = createDefaultRegistry();

interface Parsed { document: Document; extents: any; comments: any; syntax: Diagnostic[]; ok: boolean }
const parseSrc = (source: string): Parsed => { const r = parse(source, { comments: true }); return { document: r.document, extents: r.extents, comments: r.comments ?? [], syntax: r.diagnostics, ok: !r.diagnostics.some((d) => d.severity === 'error') }; };
const run = (p: Parsed, source: string, profile: ProfileName, dir: Direction) => new Adapter({ profile, source }).run(p.document, dir);

export interface CheckResult { ok: boolean; syntax: Diagnostic[]; profile: PDiag[]; production: Diagnostic[]; document: Document }
/** Parse + profile check + the EXISTING production validator on the canonicalised AST (spans are those of the profile source). */
export function check(source: string, syntax: Syntax): CheckResult {
  const p = parseSrc(source);
  if (!p.ok) return { ok: false, syntax: p.syntax, profile: [], production: [], document: p.document };
  const prof = syntax === 'canonical' ? [] : run(p, source, syntax, 'toCanonical');
  const production = validate(p.document, REG).filter((d) => d.severity !== 'info');
  return { ok: !prof.some((d) => d.severity === 'error') && !production.some((d) => d.severity === 'error'), syntax: p.syntax, profile: prof, production, document: p.document };
}
/** Profile source → canonical source (what the production pipeline consumes). Comments, Markdown and blank lines are kept. */
export function toCanonicalSource(source: string, syntax: ProfileName): { text: string; diagnostics: PDiag[]; syntax: Diagnostic[]; ok: boolean } {
  const p = parseSrc(source); if (!p.ok) return { text: source, diagnostics: [], syntax: p.syntax, ok: false };
  const d = run(p, source, syntax, 'toCanonical');
  return { text: printDocument(p.document, { text: source, ext: p.extents, comments: p.comments, next: 0 }), diagnostics: d, syntax: p.syntax, ok: !d.some((x) => x.severity === 'error') };
}
/** Converts between any two syntaxes ('canonical' = current production syntax). Formatting and migration are the same pass here but report separately: `diagnostics` are the SOURCE's profile violations. */
export function convert(source: string, from: Syntax, to: Syntax): { text: string; diagnostics: PDiag[]; syntax: Diagnostic[]; ok: boolean; counts: Adapter['count'] } {
  const p = parseSrc(source); const zero = { renamedProps: 0, renamedComps: 0, coerced: 0, quoted: 0, valueMapped: 0, passthroughArgs: 0, specialCases: 0 };
  if (!p.ok) return { text: source, diagnostics: [], syntax: p.syntax, ok: false, counts: zero };
  let diags: PDiag[] = [];
  if (from !== 'canonical') diags = run(p, source, from, 'toCanonical');
  let counts = zero;
  if (to !== 'canonical') { const a = new Adapter({ profile: to, source }); a.run(p.document, 'fromCanonical'); counts = a.count; diags = [...diags, ...a.diags]; }
  return { text: printDocument(p.document, { text: source, ext: p.extents, comments: p.comments, next: 0 }), diagnostics: diags, syntax: p.syntax, ok: !diags.some((x) => x.severity === 'error'), counts };
}
/** Official-formatter analogue: canonical layout, in the chosen syntax. */
export const format = (source: string, o: { syntax: Syntax; from?: Syntax }) => convert(source, o.from ?? o.syntax, o.syntax);

/** Canonical typed-literal normal form (spans/offsets excluded): the thing compared in equivalence tests. */
export function normalForm(source: string, syntax: Syntax): string {
  const p = parseSrc(source); if (!p.ok) throw new Error('syntax error');
  if (syntax !== 'canonical') run(p, source, syntax, 'toCanonical');
  new Adapter({ profile: 'human', source }).run(p.document, 'normalize');
  return JSON.stringify(sig(p.document.children));
}
const sx = (e: Expr) => printExpr(e);
function sig(ns: Node[]): unknown[] {
  return ns.map((n): unknown => {
    switch (n.type) {
      case 'Markdown': return { md: n.raw };
      case 'State': return { state: n.name, init: sx(n.init) };
      case 'Computed': return { computed: n.name, expr: sx(n.expr) };
      case 'Component': return { component: n.name, params: n.params.map((q) => [q.name, q.type ?? null, q.default ? sx(q.default) : null]), children: sig(n.children) };
      case 'If': return { if: n.branches.map((b) => ({ test: b.test ? sx(b.test) : null, children: sig(b.children) })) };
      case 'For': return { for: [n.item, n.index ?? null, sx(n.iterable), n.key ? sx(n.key) : null], children: sig(n.children) };
      case 'Element': return { el: n.name, args: n.args.map((a) => [a.name ?? null, sx(a.value)]), children: sig(n.children) };
    }
  });
}
/** Compile a profile document through the EXISTING runtime (no second runtime): returns the resolved node tree for equivalence/behaviour tests. */
export function compile(source: string, syntax: Syntax) {
  const r = check(source, syntax); const rt = createRuntime(r.document, REG); rt.setSurface?.({ width: 1200 } as never);
  return { check: r, runtime: rt };
}

/** Tight whitespace convention (MEASUREMENT/EXPERIMENT ONLY): same AST, no optional whitespace in element headers; comments and blank lines are NOT kept. */
export function tight(src: string): string {
  const p = parse(src, { comments: false }); const out: string[] = [];
  const arg = (a: any) => (a.name ? `${a.name}=${printExpr(a.value)}` : printExpr(a.value));
  const walk = (ns: any[], ind: string) => { for (const n of ns) { switch (n.type) {
    case 'Markdown': for (const l of n.raw.split('\n')) out.push(ind + l); break;
    case 'State': out.push(`${ind}@state ${n.name}=${printExpr(n.init)}`); break; case 'Computed': out.push(`${ind}@computed ${n.name}=${printExpr(n.expr)}`); break;
    case 'Component': out.push(`${ind}@component ${n.name}(${n.params.map((q: any) => q.name + (q.type ? ':' + q.type : '') + (q.default ? '=' + printExpr(q.default) : '')).join(',')}){`); walk(n.children, ind + ' '); out.push(`${ind}}`); break;
    case 'If': n.branches.forEach((b: any, i: number) => { out.push(`${ind}${i === 0 ? '@if ' + printExpr(b.test) + '{' : b.test ? '}@else if ' + printExpr(b.test) + '{' : '}@else{'}`); walk(b.children, ind + ' '); }); out.push(`${ind}}`); break;
    case 'For': out.push(`${ind}@for ${n.index ? n.index + ',' : ''}${n.item} in ${printExpr(n.iterable)}${n.key ? ' key=' + printExpr(n.key) : ''}{`); walk(n.children, ind + ' '); out.push(`${ind}}`); break;
    case 'Element': { const a = n.args.map(arg).join(','); out.push(`${ind}@${n.name}${a || !n.children.length ? `(${a})` : ''}${n.children.length ? '{' : ''}`); if (n.children.length) { walk(n.children, ind + ' '); out.push(`${ind}}`); } break; }
  } } };
  walk(p.document.children, ''); return out.join('\n') + '\n';
}
