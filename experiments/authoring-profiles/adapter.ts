/** Phase 2.7.4.2 — EXPERIMENTAL authoring-profile adapter. An AST → AST pass over the EXISTING parser's output (no second parser, no regex source rewriting):
 *    profile source ──parse (existing)──▶ AST ──toCanonical──▶ canonical AST ──validate/createRuntime (existing)
 *    canonical AST ──fromCanonical(profile)──▶ profile AST ──printDocument (existing)──▶ profile source
 *  The pass mutates nodes IN PLACE, so spans (diagnostics keep original source positions), comments and blank-line extents survive.
 *  Scalars: a NAMED scalar literal is written as a double-quoted string in a profile and interpreted by the property's kind. Expressions, bindings, actions, arrays,
 *  objects and positional arguments are never touched. */
import { createDefaultRegistry } from '@nextmd/components';
import { STYLE_PROP_LIST, type ComponentSpec, type Diagnostic, type Document, type Expr, type Node, type Param, type ElementNode, type Registry, type PropSpec, type Span } from '@nextmd/core';
import { COMPONENT_NAME, COMPONENT_SYMBOLS, PROP_NAME, PROP_SYMBOLS, VALUE_MAP, type CompSym, type ProfileName, type Sym, type ValueKind } from './vocabulary.ts';

export type Direction = 'toCanonical' | 'fromCanonical' | 'normalize';
export interface TextEdit { start: number; end: number; text: string }
export interface PDiag {
  code: 'UNKNOWN_COMPONENT' | 'UNKNOWN_PROPERTY' | 'INVALID_ENUM' | 'INVALID_LITERAL' | 'DUPLICATE_PROPERTY' | 'PROFILE_NAME' | 'MISSING_QUOTES' | 'LEGACY_VALUE' | 'AMBIGUOUS_NAME' | 'COMPONENT_NAME_COLLISION' | 'NON_ROUNDTRIPPABLE';
  severity: 'error' | 'warning';
  message: string; span: Span; range: { start: number; end: number };
  semanticId?: string; suggestion?: string; candidates?: string[];
  /** Only present when unambiguous AND verified by re-checking the patched source. */
  replacement?: TextEdit; verified?: boolean;
}
export interface AdapterOptions { registry?: Registry; profile: ProfileName; source: string }
const REGISTRY = createDefaultRegistry();
const STYLE = new Map(STYLE_PROP_LIST.map((d) => [d.name, d]));
/** Language forms handled by the runtime outside the component registry (validator/resolver special-case them): never renamed, never diagnosed here. */
const LANGUAGE_FORMS = new Set(['slot', 'fill', 'use', 'module', 'render', 'main']);
const NUM = /^-?(\d+(\.\d+)?|\.\d+)$/;

// ---------- profile name tables ----------
const symByCanon = (c: string) => PROP_SYMBOLS.filter((s) => s.canonical.includes(c));
const has = (spec: ComponentSpec, n: string) => spec.props.some((p) => p.name === n);
const own = (spec: ComponentSpec, n: string) => spec.props.some((p) => p.name === n && !p.universal);

/** Profile name → canonical prop name for this component (context-specific), or undefined. */
function resolveSym(spec: ComponentSpec, profile: ProfileName, name: string): { canon: string; sym: Sym } | undefined {
  if (profile === 'quoted') return undefined;                                      // ablation profile: canonical names only
  if (own(spec, name) && name !== 'color') return undefined;                    // an OWN prop spelled exactly like a profile name wins (identity): e.g. @container's own `maxWidth`, `padding`
  for (const s of PROP_SYMBOLS) {
    const ownColor = own(spec, 'color');
    if (PROP_NAME(s, profile, ownColor) !== name && !(s.id === 'text.color' && name === 'textColor' && has(spec, 'fg'))) continue;
    if (s.id === 'text.color') {
      if (name === 'color' && profile === 'human' || name === 'color' && profile === 'lean') { if (ownColor) return { canon: 'color', sym: s }; if (has(spec, 'fg')) return { canon: 'fg', sym: s }; continue; }
      if (name === 'textColor' || name === 'fg') { if (has(spec, 'fg')) return { canon: 'fg', sym: s }; if (own(spec, 'color') && !has(spec, 'fg')) return { canon: 'color', sym: s }; continue; }
      continue;
    }
    const c = s.canonical.find((k) => has(spec, k)); if (c) return { canon: c, sym: s };
  }
  return undefined;
}
/** All symbol names (any profile) that mean this symbol, for cross-profile recognition and suggestions. */
const allNames = (s: Sym) => [...new Set([s.human, s.compact, ...s.canonical, ...(s.id === 'text.color' ? ['textColor'] : [])])];
/** Canonical prop name → the name this profile uses for it on this component. */
function profileNameOf(spec: ComponentSpec, profile: ProfileName, canon: string): string {
  if (profile === 'quoted') return canon;
  if (canon === 'color' && has(spec, 'fg')) return 'color';                       // accent prop of @button/@badge/charts: identity
  for (const s of symByCanon(canon)) {
    if (s.id === 'text.color') return PROP_NAME(s, profile, own(spec, 'color') && canon === 'fg');
    // a symbol only applies when the component resolves the symbol to THIS canonical name
    const r = s.canonical.find((k) => has(spec, k)); if (r === canon) { const n = PROP_NAME(s, profile); return n !== canon && own(spec, n) ? canon : n; }   // collision: another OWN prop already uses that name → keep the canonical spelling
  }
  return canon;
}
/** All prop names valid in this profile on this component (for suggestions). */
const validNames = (spec: ComponentSpec, profile: ProfileName) => [...new Set(spec.props.map((p) => profileNameOf(spec, profile, p.name)))].filter((n) => n !== 'id' || true);

function kindOf(spec: ComponentSpec, canon: string): { kind: ValueKind; values?: readonly string[] } {
  const p = spec.props.find((x) => x.name === canon) as PropSpec | undefined; if (!p) return { kind: 'passthrough' };
  if (p.universal && STYLE.has(canon)) {
    const d = STYLE.get(canon)!;
    const k: Record<string, ValueKind> = { length: 'dimension', spacing: 'spacing', number: 'number', int: 'number', enum: 'enum', color: 'color', fill: 'color', radius: 'dimension', bool: 'boolean', font: 'string', shadow: 'string', ratio: 'dimension', list: 'passthrough' };
    return { kind: k[d.type] ?? 'passthrough', values: (d as { values?: readonly string[] }).values };
  }
  switch (p.type) {
    case 'number': return { kind: 'number' }; case 'boolean': return { kind: 'boolean' }; case 'enum': return { kind: 'enum', values: p.values };
    case 'color': return { kind: 'color' }; case 'string': case 'url': return { kind: 'string' }; default: return { kind: 'passthrough' };
  }
}
/** A name written in the OTHER profile (or canonical) that still denotes a symbol this component supports. */
function crossProfile(spec: ComponentSpec, profile: ProfileName, name: string): { canon: string; sym: Sym } | undefined {
  if (profile === 'quoted') return undefined;
  for (const s of PROP_SYMBOLS) { if (!allNames(s).includes(name)) continue; const c = s.id === 'text.color' ? (has(spec, 'fg') ? 'fg' : own(spec, 'color') ? 'color' : undefined) : s.canonical.find((k) => has(spec, k)); if (c) return { canon: c, sym: s }; }
  return undefined;
}
const toProfileValue = (canon: string, v: string) => VALUE_MAP[canon]?.[v] ?? v;
const toCanonValue = (canon: string, v: string) => { const m = VALUE_MAP[canon]; if (!m) return v; for (const [k, pv] of Object.entries(m)) if (pv === v) return k; return v; };

// ---------- helpers ----------
const lit = (value: string | number | boolean, span: Span): Expr => ({ type: 'Literal', value, span });
const isNegNum = (e: Expr): e is Extract<Expr, { type: 'Unary' }> => e.type === 'Unary' && e.op === '-' && e.arg.type === 'Literal' && typeof e.arg.value === 'number';
function lineOffsets(src: string): number[] { const o = [0]; for (let i = 0; i < src.length; i++) if (src[i] === '\n') o.push(i + 1); return o; }
function levenshtein(a: string, b: string): number { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]); for (let j = 1; j <= b.length; j++) d[0]![j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length]![b.length]!; }
/** Deterministic suggestion: case-insensitive exact match, else the UNIQUE nearest candidate within a distance bound; ties are reported as candidates, never auto-picked. */
export function suggest(name: string, pool: string[]): { best?: string; tie?: string[] } {
  const ci = pool.filter((c) => c.toLowerCase() === name.toLowerCase()); if (ci.length === 1) return { best: ci[0] };
  const bound = Math.max(1, Math.min(2, Math.floor(name.length / 3))); let min = Infinity, hits: string[] = [];
  for (const c of pool) { const d = levenshtein(name.toLowerCase(), c.toLowerCase()); if (d < min) { min = d; hits = [c]; } else if (d === min) hits.push(c); }
  if (min > bound) return {}; return hits.length === 1 ? { best: hits[0] } : { tie: hits.sort() };
}

export class Adapter {
  diags: PDiag[] = []; count = { renamedProps: 0, renamedComps: 0, coerced: 0, quoted: 0, valueMapped: 0, passthroughArgs: 0, specialCases: 0 };
  private declared = new Set<string>(); private userComps = new Map<string, Param[]>(); private offs: number[];
  constructor(private o: AdapterOptions) { this.offs = lineOffsets(o.source); }
  private reg = () => this.o.registry ?? REGISTRY;
  private off = (line: number, col: number) => (this.offs[line - 1] ?? 0) + col - 1;
  private range(sp: Span) { return { start: this.off(sp.start.line, sp.start.col), end: this.off(sp.end.line, sp.end.col) }; }
  private add(d: Omit<PDiag, 'range'> & { range?: PDiag['range'] }) { this.diags.push({ ...d, range: d.range ?? this.range(d.span) }); }

  private collect(nodes: Node[]) {
    for (const n of nodes) {
      if (n.type === 'State' || n.type === 'Computed') this.declared.add(n.name);
      else if (n.type === 'Component') { this.declared.add(n.name); this.userComps.set(n.name, n.params); n.params.forEach((p) => this.declared.add(p.name)); this.collect(n.children); }
      else if (n.type === 'For') { this.declared.add(n.item); if (n.index) this.declared.add(n.index); this.collect(n.children); }
      else if (n.type === 'If') n.branches.forEach((b) => this.collect(b.children));
      else if (n.type === 'Element') this.collect(n.children);
    }
  }
  run(doc: Document, dir: Direction): PDiag[] {
    this.collect(doc.children);
    for (const [name] of this.userComps) for (const s of COMPONENT_SYMBOLS) if ([s.canonical, s.human, s.compact].includes(name)) this.add({ code: 'COMPONENT_NAME_COLLISION', severity: 'error', message: `User component "${name}" collides with the profile symbol "${s.id}"`, span: doc.span, semanticId: s.id });
    this.nodes(doc.children, dir, false);
    return this.diags;
  }
  private nodes(ns: Node[], dir: Direction, canvas: boolean) {
    for (const n of ns) {
      if (n.type === 'Element') this.element(n, dir, canvas);
      else if (n.type === 'If') n.branches.forEach((b) => this.nodes(b.children, dir, canvas));
      else if (n.type === 'For' || n.type === 'Component') this.nodes(n.children, dir, canvas);
    }
  }
  private element(n: ElementNode, dir: Direction, canvas: boolean) {
    const p = this.o.profile;
    if (LANGUAGE_FORMS.has(n.name) && !this.reg().has(n.name)) { this.nodes(n.children, dir, canvas); return; }
    const isUser = this.userComps.has(n.name) || /^[A-Z]/.test(n.name) || n.name.includes('.') && /^[A-Z]/.test(n.name);
    if (isUser) { this.userCall(n, dir); this.nodes(n.children, dir, canvas); return; }
    // ---- component name
    let canonName = n.name;
    if (dir === 'normalize') { /* canonical names already */ }
    else if (dir === 'toCanonical') {
      const sym = COMPONENT_SYMBOLS.find((s) => s.id && COMPONENT_NAME(s, p) === n.name);
      if (sym) { canonName = sym.canonical; if (sym.canonical !== n.name) { n.name = sym.canonical; this.count.renamedComps++; } }
      else {
        const wrong = COMPONENT_SYMBOLS.find((s) => s.canonical === n.name || s.compact === n.name || s.human === n.name);
        if (wrong) { const want = COMPONENT_NAME(wrong, p); const nr = this.range(n.nameSpan); this.add({ code: 'PROFILE_NAME', severity: 'error', message: `@${n.name} is not a ${p} name; use @${want}`, span: n.nameSpan, semanticId: wrong.id, suggestion: want, replacement: { start: nr.start + 1, end: nr.end, text: want } }); n.name = wrong.canonical; canonName = wrong.canonical; this.count.renamedComps++; }
        else if (!this.reg().get(n.name, canvas ? 'canvas' : undefined)) {
          const pool = [...new Set([...this.reg().names(), ...COMPONENT_SYMBOLS.map((s) => COMPONENT_NAME(s, p)), ...this.userComps.keys()])].filter((x) => !COMPONENT_SYMBOLS.some((s) => s.canonical === x && COMPONENT_NAME(s, p) !== x));
          const sg = suggest(n.name, pool); const nr = this.range(n.nameSpan);
          this.add({ code: 'UNKNOWN_COMPONENT', severity: 'error', message: `Unknown component @${n.name}.${sg.best ? ` Did you mean @${sg.best}?` : sg.tie ? ` Ambiguous: ${sg.tie.map((x) => '@' + x).join(', ')}.` : ''}`, span: n.nameSpan, suggestion: sg.best, candidates: sg.tie, replacement: sg.best ? { start: nr.start + 1, end: nr.end, text: sg.best } : undefined });
        }
      }
    } else {
      const sym = COMPONENT_SYMBOLS.find((s) => s.canonical === n.name);
      if (sym) { const nn = COMPONENT_NAME(sym, p); if (nn !== n.name) { n.name = nn; this.count.renamedComps++; } }
    }
    const spec = this.reg().get(canonName, canvas ? 'canvas' : undefined);
    if (spec) this.args(n, spec, dir);
    this.nodes(n.children, dir, canvas || canonName === 'canvas');
  }
  /** User-defined components: names and parameters are user-owned and never renamed; only parameters typed number/boolean take the scalar convention. */
  private userCall(n: ElementNode, dir: Direction) {
    const params = this.userComps.get(n.name) ?? [];
    for (const a of n.args) {
      if (!a.name) continue; const pt = params.find((x) => x.name === a.name)?.type; if (pt !== 'number' && pt !== 'boolean') { this.count.passthroughArgs++; continue; }
      this.value(a, pt === 'number' ? 'number' : 'boolean', undefined, a.name, dir, `@${n.name}`);
    }
  }
  private args(n: ElementNode, spec: ComponentSpec, dir: Direction) {
    const p = this.o.profile; const seen = new Map<string, string>();
    for (const a of n.args) {
      if (!a.name) continue;
      const dot = a.name.lastIndexOf('.'); const prefix = dot > 0 ? a.name.slice(0, dot + 1) : ''; const base = a.name.slice(prefix.length);
      const ar = this.range(a.span); const nameRange = { start: ar.start, end: ar.start + a.name.length };
      let canon: string | undefined, semId: string | undefined;
      if (dir === 'toCanonical') {
        const r = resolveSym(spec, p, base);
        if (r) { canon = r.canon; semId = r.sym.id; }
        else if (has(spec, base)) {
          canon = base; const want = profileNameOf(spec, p, base);
          if (want !== base) { semId = symByCanon(base)[0]?.id; this.add({ code: 'PROFILE_NAME', severity: 'error', message: `"${base}" is the legacy/other-profile name on @${spec.name}; the ${p} name is "${want}"`, span: a.span, semanticId: semId, suggestion: want, replacement: { start: nameRange.start + prefix.length, end: nameRange.end, text: want } }); }
        } else if (crossProfile(spec, p, base)) {
          const x = crossProfile(spec, p, base)!; canon = x.canon; semId = x.sym.id; const want = profileNameOf(spec, p, canon);
          this.add({ code: 'PROFILE_NAME', severity: 'error', message: `"${base}" is not a ${p} name on @${spec.name}; the ${p} name is "${want}"`, span: a.span, semanticId: semId, suggestion: want, replacement: { start: nameRange.start + prefix.length, end: nameRange.end, text: want } });
        } else {
          const aliasPool = new Map<string, string>(); for (const pr of spec.props) { const reg = profileNameOf(spec, p, pr.name); aliasPool.set(reg, reg); aliasPool.set(pr.name, reg); for (const sy of symByCanon(pr.name)) for (const nm of allNames(sy)) if (!aliasPool.has(nm)) aliasPool.set(nm, reg); }
          const sg0 = suggest(base, [...aliasPool.keys()]); const regs = sg0.best ? [aliasPool.get(sg0.best)!] : sg0.tie ? [...new Set(sg0.tie.map((t) => aliasPool.get(t)!))] : [];
          const sg: { best?: string; tie?: string[] } = regs.length === 1 ? { best: regs[0] } : regs.length > 1 ? { tie: regs.sort() } : {};
          this.add({ code: 'UNKNOWN_PROPERTY', severity: 'error', message: `Unknown property '${base}' on @${n.name}.${sg.best ? ` Did you mean '${sg.best}'?` : sg.tie ? ` Ambiguous: ${sg.tie.map((x) => `'${x}'`).join(', ')}.` : ''}`, span: a.span, suggestion: sg.best, candidates: sg.tie, replacement: sg.best ? { start: nameRange.start + prefix.length, end: nameRange.end, text: sg.best } : undefined });
          continue;
        }
        if (canon !== base) { a.name = prefix + canon; this.count.renamedProps++; }
      } else if (dir === 'normalize') { canon = base; }
      else {
        canon = base; const nn = profileNameOf(spec, p, base);
        if (!expressible(spec, p, base)) { this.count.specialCases++; this.add({ code: 'NON_ROUNDTRIPPABLE', severity: 'error', message: `@${spec.name}: canonical "${base}" has no distinct ${p} spelling (shadowed by an own prop for the same concept)`, span: a.span, semanticId: symByCanon(base)[0]?.id }); }
        else if (nn !== base) { a.name = prefix + nn; this.count.renamedProps++; }
      }
      const key = prefix + canon!;
      if (seen.has(key)) this.add({ code: 'DUPLICATE_PROPERTY', severity: 'error', message: `Property '${canon}' is given twice on @${n.name} ('${seen.get(key)}' and '${base}')`, span: a.span, semanticId: semId });
      else seen.set(key, base);
      const { kind, values } = kindOf(spec, canon!);
      this.value(a, kind, values, canon!, dir, `@${n.name}`);
    }
  }
  private isDeclared = (e: Expr) => { let r: Expr = e; while (r.type === 'Member') r = r.object; return r.type === 'Identifier' && this.declared.has(r.name); };
  private dotted(e: Expr): string | undefined { if (e.type === 'Identifier') return e.name; if (e.type === 'Member' && !e.optional) { const o = this.dotted(e.object); return o ? `${o}.${e.property}` : undefined; } return undefined; }
  /** Applies the scalar convention to one argument value. */
  private value(a: { name?: string; value: Expr; span: Span }, kind: ValueKind, values: readonly string[] | undefined, canon: string, dir: Direction, owner: string) {
    if (kind === 'passthrough') { this.count.passthroughArgs++; return; }
    const v = a.value;
    if (dir === 'normalize') {   // canonical source in its typed-literal normal form: an undeclared bare word IS a string literal (same resolution rule as the runtime's `bare()`)
      if ((v.type === 'Identifier' || v.type === 'Member') && !this.isDeclared(v) && kind !== 'number' && kind !== 'boolean') { const w = this.dotted(v); if (w) a.value = lit(w, v.span); }
      return;
    }
    if (dir === 'fromCanonical') {
      const quote = (s: string) => { a.value = lit(s, v.span); this.count.quoted++; };
      if (v.type === 'Literal' && typeof v.value === 'number') { const s = String(v.value); if (NUM.test(s) && (kind === 'number' || kind === 'dimension' || kind === 'spacing')) quote(s); else this.add({ code: 'NON_ROUNDTRIPPABLE', severity: 'warning', message: `Number ${s} cannot be written as a quoted scalar`, span: v.span }); }
      else if (isNegNum(v)) { const s = String(-(v.arg as { value: number }).value); if (NUM.test(s) && (kind === 'number' || kind === 'dimension' || kind === 'spacing')) quote(s); }
      else if (v.type === 'Literal' && typeof v.value === 'boolean' && kind === 'boolean') quote(String(v.value));
      else if (v.type === 'Literal' && typeof v.value === 'string' && kind === 'enum') { const m = toProfileValue(canon, v.value); if (m !== v.value) { a.value = lit(m, v.span); this.count.valueMapped++; } }
      else if ((v.type === 'Identifier' || v.type === 'Member') && !this.isDeclared(v) && (kind === 'enum' || kind === 'color' || kind === 'string' || kind === 'dimension' || kind === 'spacing')) { const w = this.dotted(v); if (w) { const m = kind === 'enum' ? toProfileValue(canon, w) : w; if (m !== w) this.count.valueMapped++; a.value = lit(m, v.span); this.count.quoted++; } }
      else if (kind === 'enum') this.mapResults(v, (s) => toProfileValue(canon, s));
      return;
    }
    // ---- toCanonical (profile source)
    const miss = (txt: string) => this.add({ code: 'MISSING_QUOTES', severity: 'error', message: `${owner} '${a.name}': scalar literals are double-quoted in this profile; write ${a.name}="${txt}"`, span: a.span, suggestion: `"${txt}"`, replacement: { ...this.range(v.span), text: `"${txt}"` } });
    if (v.type === 'Literal' && typeof v.value === 'string') {
      const s = v.value; let out: string | number | boolean = s;
      if (kind === 'number' || kind === 'dimension' || kind === 'spacing') {
        if (NUM.test(s)) { out = Number(s); this.count.coerced++; }
        else if (kind === 'number') { this.add({ code: 'INVALID_LITERAL', severity: 'error', message: `${owner} '${canon}' expects a number, got ${s === '' ? 'an empty string' : JSON.stringify(s)}`, span: v.span, semanticId: undefined }); return; }
      } else if (kind === 'boolean') {
        if (s === 'true' || s === 'false') { out = s === 'true'; this.count.coerced++; } else { this.add({ code: 'INVALID_LITERAL', severity: 'error', message: `${owner} '${canon}' expects "true" or "false", got ${JSON.stringify(s)}`, span: v.span }); return; }
      } else if (kind === 'enum') {
        const prof = (values ?? []).map((x) => toProfileValue(canon, x));
        if (values && !prof.includes(s)) {
          if (values.includes(s)) this.add({ code: 'LEGACY_VALUE', severity: 'error', message: `"${s}" is the legacy spelling; the shared value vocabulary uses "${toProfileValue(canon, s)}"`, span: v.span, suggestion: `"${toProfileValue(canon, s)}"`, replacement: { ...this.range(v.span), text: `"${toProfileValue(canon, s)}"` } });
          else { const al = new Map<string, string>(); for (const x of values) { al.set(x, toProfileValue(canon, x)); al.set(toProfileValue(canon, x), toProfileValue(canon, x)); } const g0 = suggest(s, [...al.keys()]); const regs = g0.best ? [al.get(g0.best)!] : g0.tie ? [...new Set(g0.tie.map((t) => al.get(t)!))] : []; const sg = regs.length === 1 ? { best: regs[0], tie: undefined as string[] | undefined } : { best: undefined as string | undefined, tie: regs.length ? regs.sort() : undefined }; this.add({ code: 'INVALID_ENUM', severity: 'error', message: `${owner} '${canon}' must be one of: ${prof.join(', ')}.${sg.best ? ` Did you mean "${sg.best}"?` : ''}`, span: v.span, suggestion: sg.best, candidates: sg.tie, replacement: sg.best ? { ...this.range(v.span), text: `"${sg.best}"` } : undefined }); return; }
        }
        out = toCanonValue(canon, s); if (out !== s) this.count.valueMapped++;
      } else if (kind === 'color' || kind === 'string') { /* unchanged */ }
      if (out !== s || typeof out !== 'string') a.value = lit(out, v.span);
      return;
    }
    if (v.type === 'Literal' && (typeof v.value === 'number' || typeof v.value === 'boolean') || isNegNum(v)) { miss(isNegNum(v) ? String(-(v.arg as { value: number }).value) : String((v as { value: unknown }).value)); return; }
    if ((v.type === 'Identifier' || v.type === 'Member') && !this.isDeclared(v)) {
      const w = this.dotted(v); if (w && (kind === 'enum' || kind === 'color' || kind === 'string' || kind === 'dimension' || kind === 'spacing' || kind === 'boolean' || kind === 'number')) {
        const bad = kind === 'enum' && VALUE_MAP[canon] && Object.keys(VALUE_MAP[canon]!).includes(w);
        if (bad) this.add({ code: 'LEGACY_VALUE', severity: 'error', message: `"${w}" is the legacy spelling; use "${toProfileValue(canon, w)}"`, span: v.span, suggestion: `"${toProfileValue(canon, w)}"`, replacement: { ...this.range(v.span), text: `"${toProfileValue(canon, w)}"` } }); else miss(w); }
      return;
    }
    if (kind === 'enum') this.mapResults(v, (s) => toCanonValue(canon, s));
  }
  /** Maps the string literals that can BE the value of an expression (conditional branches, `??`/`||` operands) — never string literals used as operands of other operators. */
  private mapResults(e: Expr, f: (s: string) => string) {
    if (e.type === 'Literal' && typeof e.value === 'string') { const m = f(e.value); if (m !== e.value) { e.value = m; this.count.valueMapped++; } }
    else if (e.type === 'Conditional') { this.mapResults(e.then, f); this.mapResults(e.else, f); }
    else if (e.type === 'Binary' && (e.op === '??' || e.op === '||')) { this.mapResults(e.left, f); this.mapResults(e.right, f); }
  }
}
/** A canonical prop is EXPRESSIBLE in a profile when its profile spelling resolves back to it. The only registry cases that are not: a universal prop shadowed by an OWN prop for the same concept (e.g. @chart.* `height` + universal `h`) whose canonical spelling is also the profile name of the own prop. */
const expressible = (spec: ComponentSpec, profile: ProfileName, canon: string) => { const pn = profileNameOf(spec, profile, canon); const back = resolveSym(spec, profile, pn)?.canon ?? (has(spec, pn) ? pn : undefined); return back === canon; };
export const _internal = { resolveSym, profileNameOf, kindOf, symByCanon, expressible };
