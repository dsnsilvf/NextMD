import type { AnimationDef, Binding, Deco, EventHandler, Capabilities, Gate, Origin, DataBody, Diagnostic, Document, ElementNode, Expr, Node, PairRow, PropSpec, Registry, ResourcePolicy, RNode, Span, ThemeSet } from '@nextmd/core';
import { EVENT_CATALOG, isMotionTimeline, makeSafeEvent, checkToken, checkUrl, componentAllowed, emptyTheme, findProp, has, isTokenName, nearest, propIndex, propAlias, sanitizeColor } from '@nextmd/core';
import { parseExpression } from '@nextmd/parser';
import { assignPath, Budget, evaluate, EvalError, execute, lookup, Scope, show, truthy, type Env, type Limits } from './evaluate';
import { GLOBAL_NAMES } from './functions';
import type { Dispatcher, RunStatus } from './dispatcher';
import { GuardedHost, PermissionDenied } from './guard';
import type { Deps, Store } from './store';

/** Ranges for layout-sized numeric props (outside Drawing, where coordinates are free). */
const LAYOUT_RANGE: Record<string, readonly [number, number]> = {
  gap: [0, 64], cols: [1, 24], size: [0, 512], height: [0, 10_000], width: [0, 10_000], maxWidth: [0, 10_000], padding: [0, 64], lines: [0, 20], level: [1, 6], rows: [1, 50], max: [-1e9, 1e9],
};
const STATE_FLAGS = new Set(['disabled', 'loading', 'readonly', 'visible', 'pressed', 'required', 'valid']);
export interface ResolveCtx { registry: Registry; store: Store; limits: Limits; policy: ResourcePolicy; caps: Capabilities; onEventError: (d: Diagnostic) => void; gate: Gate; origin: () => Origin; onBlocked: (e: PermissionDenied, span: Span) => void; dispatcher: Dispatcher }
type ComponentNode = Extract<Node, { type: 'Component' }>;
interface Entry { node: Node; sig: unknown[]; deps: Deps; decl: number; out: RNode[]; diags: Diagnostic[]; count: number; gen: number; kids: string[]; lock: boolean }

export interface ResolveResult { nodes: RNode[]; theme: ThemeSet; animations: Record<string, AnimationDef>; diagnostics: Diagnostic[]; stats: { hits: number; misses: number; operations: number } }

const containsEl = (ns: Node[], name: string): boolean => ns.some((n) => (n.type === 'Element' && n.name === name) || (n.type === 'Element' || n.type === 'For' || n.type === 'Component' ? containsEl(n.children, name) : n.type === 'If' ? n.branches.some((b) => containsEl(b.children, name)) : false));
const clampN = (v: unknown, lo: number, hi: number): number | undefined => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : undefined; };
const staticId = (n: Node): string | undefined => {
  if (n.type !== 'Element') return undefined;
  const a = n.args.find((x) => x.name === 'id');
  return a && a.value.type === 'Literal' && typeof a.value.value === 'string' && /^[\w.-]{1,64}$/.test(a.value.value) ? a.value.value : undefined;
};
const scopeSig = (s: Scope | null): unknown[] => {
  const out: unknown[] = [];
  for (let c = s; c; c = c.parent) {
    for (const [k, v] of c.vars) out.push(k, v);
    for (const [k, r] of c.refs) out.push(k, r.expr, ...scopeSig(r.scope)); // a reference depends on its caller's scope
  }
  return out;
};
const sigEq = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((x, i) => Object.is(x, b[i]));

/** Resolves a document against the store. Keeps a per-node cache so unchanged subtrees keep their identity between renders. */
export class Resolver {
  private cache = new Map<string, Entry>();
  private gen = 0;
  private diags: Diagnostic[] = [];
  private nodes = 0;
  private iterations = 0;
  private components = new Map<string, ComponentNode>();
  private slots: RNode[][] = [];
  private noCache = 0;
  private kidStack: string[][] = [[]];
  private hits = 0;
  private misses = 0;
  private lastPrune = 0;
  private doc!: Document;

  private guard: GuardedHost;
  constructor(private cx: ResolveCtx) { this.guard = new GuardedHost(cx.store, cx.gate, cx.origin); }

  /** The document contains `@timer` somewhere (any branch): only then does the runtime scan rendered nodes for timers. */
  hasTimers = false;
  hasTimelines = false;
  setDocument(doc: Document) {
    this.doc = doc;
    this.hasTimers = containsEl(doc.children, 'timer');
    this.hasTimelines = containsEl(doc.children, 'timeline');
    this.components.clear();
    if (has(this.cx.caps, 'userComponents')) for (const n of doc.children) if (n.type === 'Component' && !this.components.has(n.name)) this.components.set(n.name, n);
  }

  run(): ResolveResult {
    this.ops = new Budget(this.cx.limits.maxOperations);
    this.gen++; this.diags = []; this.nodes = 0; this.iterations = 0; this.hits = 0; this.misses = 0; this.kidStack = [[]]; this.slots = []; this.noCache = 0; this.lock = 0;
    const all = this.nodesOf(this.doc.children, null, 'r', 0);
    const theme = emptyTheme();
    const nodes: RNode[] = [];
    const animations: Record<string, AnimationDef> = Object.create(null);
    for (const n of all) {
      if (n.type === 'element' && n.name === 'animation') { const d = this.animDef(n); if (d && Object.keys(animations).length < 50) animations[d.name] = d; continue; }
      if (n.type === 'element' && n.name === 'theme' && n.theme) { theme.base = { ...theme.base, ...n.theme.base }; theme.light = { ...theme.light, ...n.theme.light }; theme.dark = { ...theme.dark, ...n.theme.dark }; theme.mode = n.theme.mode ?? theme.mode; }
      else nodes.push(n);
    }
    this.maybePrune();
    const MAXD = 500;
    if (this.diags.length > MAXD) {
      const extra = this.diags.length - MAXD;
      this.diags = [...this.diags.slice(0, MAXD), { severity: 'warning', code: 'diagnostics-truncated', message: `${extra} more diagnostics were omitted`, span: { start: { line: 1, col: 1 }, end: { line: 1, col: 1 } }, phase: 'runtime' }];
    }
    return { nodes, theme, animations, diagnostics: this.diags, stats: { hits: this.hits, misses: this.misses, operations: this.ops.steps } };
  }
  dispose() { this.cache.clear(); }

  /** `@animation` + `@keyframe` → a validated definition. Only typed, clamped values survive; the renderer never sees document strings except the name and palette colors. */
  private animDef(n: Extract<RNode, { type: 'element' }>): AnimationDef | null {
    const p = n.props;
    const name = typeof p.name === 'string' ? p.name : '';
    const span = { start: { line: 1, col: 1 }, end: { line: 1, col: 1 } };
    if (!/^[A-Za-z][\w-]{0,39}$/.test(name)) { this.diags.push({ severity: 'warning', code: 'bad-animation', message: `@animation name must be an identifier (letters, digits, - _; ≤ 40 chars)`, span, phase: 'runtime' }); return null; }
    const repeatRaw = String(p.repeat ?? '1').trim().toLowerCase();
    const repeat = repeatRaw === 'infinite' ? 'infinite' as const : clampN(repeatRaw, 1, 1000) ?? 1;
    const kfs: AnimationDef['keyframes'] = [];
    for (const k of n.children) {
      if (k.type !== 'element' || k.name !== 'keyframe' || kfs.length >= 20) continue;
      const props: AnimationDef['keyframes'][number]['props'] = {};
      const num = (key: 'opacity' | 'scale' | 'rotate' | 'dx' | 'dy' | 'w' | 'h', lo: number, hi: number) => { if (k.props[key] !== undefined && k.props[key] !== null) { const v = clampN(k.props[key], lo, hi); if (v !== undefined) props[key] = v; } };
      num('opacity', 0, 1); num('scale', 0, 4); num('rotate', -3600, 3600); num('dx', -300, 300); num('dy', -300, 300); num('w', 0, 4000); num('h', 0, 4000);
      for (const c of ['bg', 'border'] as const) { const v = k.props[c]; if (typeof v === 'string' && v) props[c] = v; }
      kfs.push({ offset: clampN(k.props.offset, 0, 100) ?? 0, props });
    }
    kfs.sort((a, b) => a.offset - b.offset);
    if (!kfs.length) { this.diags.push({ severity: 'warning', code: 'bad-animation', message: `@animation ${name} has no @keyframe`, span, phase: 'runtime' }); return null; }
    const e = (v: unknown, ok: string[], d: string) => (typeof v === 'string' && ok.includes(v) ? v : d);
    return {
      name, duration: clampN(p.duration, 16, 60_000) ?? 1000, delay: clampN(p.delay, 0, 10_000) ?? 0, repeat,
      easing: e(p.easing, ['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out'], 'ease'), direction: e(p.direction, ['normal', 'reverse', 'alternate', 'alternate-reverse'], 'normal'), fill: e(p.fill, ['none', 'forwards', 'backwards', 'both'], 'none'), keyframes: kfs,
    };
  }

  private maybePrune() {
    if (this.cache.size < 200 || this.cache.size < this.lastPrune * 2) return;
    const live = new Set<string>();
    const stack = [...this.kidStack[0]!];
    while (stack.length) { const k = stack.pop()!; if (live.has(k)) continue; live.add(k); const e = this.cache.get(k); if (e) stack.push(...e.kids); }
    for (const k of this.cache.keys()) if (!live.has(k)) this.cache.delete(k);
    this.lastPrune = this.cache.size;
  }

  private ops = new Budget(Infinity);
  /** >0 while resolving the descendants of a disabled @form. */
  private lock = 0;
  private env(scope: Scope | null, shared: Budget = this.ops): Env { return { scope, host: this.guard, budget: new Budget(this.cx.limits.maxSteps, shared), limits: this.cx.limits }; }
  private warn(e: unknown, span: Span, sev: Diagnostic['severity'] = 'error') {
    if (!(e instanceof EvalError)) throw e;
    this.diags.push({ severity: sev, code: e.code, message: e.message, span: e.span ?? span, phase: 'runtime' });
  }
  private safeEval(x: Expr, scope: Scope | null): unknown {
    try { return evaluate(x, this.env(scope)); } catch (e) { this.warn(e, x.span); return null; }
  }
  private err(key: string, message: string, span: Span): RNode {
    this.diags.push({ severity: 'error', code: 'render-error', message, span, phase: 'runtime' });
    return { type: 'error', key, message, span };
  }

  private nodesOf(nodes: Node[], scope: Scope | null, key: string, depth: number): RNode[] {
    const out: RNode[] = [];
    const store = this.cx.store;
    nodes.forEach((n, i) => {
      if (n.type === 'State' || n.type === 'Computed' || n.type === 'Component') return;
      if (this.nodes++ > this.cx.limits.maxNodes) {
        if (this.nodes === this.cx.limits.maxNodes + 2) out.push(this.err(`${key}.${i}`, 'Node limit exceeded; rendering truncated', n.span));
        return;
      }
      const id = staticId(n);
      const k = id ? `${key}#${id}` : `${key}.${i}`;
      const sig = scopeSig(scope);
      const cacheable = this.noCache === 0;
      const hit = cacheable ? this.cache.get(k) : undefined;
      if (hit && hit.node === n && hit.decl === store.declVersion && sigEq(hit.sig, sig) && hit.lock === (this.lock > 0) && store.depsValid(hit.deps)) {
        hit.gen = this.gen; this.hits++;
        store.note(hit.deps); // the enclosing node depends on whatever this cached child depends on (regression: stale children)
        out.push(...hit.out); this.diags.push(...hit.diags); this.nodes += hit.count;
        this.kidStack.at(-1)!.push(k);
        return;
      }
      this.misses++;
      const d0 = this.diags.length, n0 = this.nodes;
      this.kidStack.push([]);
      const { result, deps } = store.track(() => this.resolveNode(n, scope, k, depth));
      const kids = this.kidStack.pop()!;
      // never cache a result produced after the operation budget ran out: a later render (new budget) must be able to recover
      if (cacheable && this.ops.steps <= this.ops.max) {
        this.cache.set(k, { node: n, sig, deps, decl: store.declVersion, out: result, diags: this.diags.slice(d0), count: this.nodes - n0, gen: this.gen, kids, lock: this.lock > 0 });
        this.kidStack.at(-1)!.push(k);
      }
      out.push(...result);
    });
    return out;
  }

  /** Items of a @for (value/index pairs), with iteration limits applied. Shared by node rendering and data bodies. */
  private forItems(n: Extract<Node, { type: 'For' }>, scope: Scope | null): [unknown, unknown][] {
    const it = this.safeEval(n.iterable, scope);
        const items: [unknown, unknown][] = Array.isArray(it) ? it.map((v, idx) => [idx, v])
          : it && typeof it === 'object' ? Object.entries(it) : typeof it === 'number' ? Array.from({ length: Math.max(0, Math.floor(it)) }, (_, idx) => [idx, idx + 1]) : [];
        if (!Array.isArray(it) && it !== null && typeof it !== 'object' && typeof it !== 'number') this.diags.push({ severity: 'warning', code: 'not-iterable', message: '@for expects a list, object or number', span: n.iterable.span, phase: 'runtime' });
        const max = this.cx.limits.maxIterations;
        if (items.length > max) this.diags.push({ severity: 'warning', code: 'limit-iterations', message: `@for truncated to ${max} iterations`, span: n.span, phase: 'runtime' });
    return items.slice(0, this.cx.limits.maxIterations);
  }
  /** Text lines of a data body (`label: value`, rows…), expanding interpolation, @if and @for. */
  private dataLines(nodes: Node[], scope: Scope | null): string[] {
    const out: string[] = [];
    for (const n of nodes) {
      if (n.type === 'Markdown') {
        let src = '';
        for (const p of n.parts) src += typeof p === 'string' ? p : show(this.safeEval(p.expr, scope));
        out.push(...src.split('\n'));
      } else if (n.type === 'If') {
        for (const br of n.branches) {
          const hit = br.test === null || truthy(this.safeEval(br.test, scope));
          if (hit) { out.push(...this.dataLines(br.children, scope)); break; }
        }
      } else if (n.type === 'For') {
        for (const [idx, v] of this.forItems(n, scope)) {
          if (this.iterations++ > this.cx.limits.maxIterations * 5) { this.diags.push({ severity: 'error', code: 'limit-iterations', message: 'Total iteration limit exceeded', span: n.span, phase: 'runtime' }); break; }
          const sc = new Scope(scope); sc.vars.set(n.item, v); if (n.index) sc.vars.set(n.index, idx);
          out.push(...this.dataLines(n.children, sc));
        }
      }
    }
    return out;
  }

  private resolveNode(n: Node, scope: Scope | null, k: string, depth: number): RNode[] {
    switch (n.type) {
      case 'Markdown': {
        let src = '';
        for (const p of n.parts) src += typeof p === 'string' ? p : show(this.safeEval(p.expr, scope));
        return [{ type: 'markdown', key: k, source: src }];
      }
      case 'If': {
        for (let b = 0; b < n.branches.length; b++) {
          const br = n.branches[b]!;
          let hit = br.test === null;
          if (br.test) { const v = this.safeEval(br.test, scope); hit = !(v === null || v === false || v === 0 || v === '' || v === undefined); }
          if (hit) return this.nodesOf(br.children, scope, `${k}.b${b}`, depth);
        }
        return [];
      }
      case 'For': {
        const items = this.forItems(n, scope);
        const out: RNode[] = [];
        const seen = new Set<string>();
        for (const [idx, v] of items) {
          if (this.iterations++ > this.cx.limits.maxIterations * 5) { this.diags.push({ severity: 'error', code: 'limit-iterations', message: 'Total iteration limit exceeded', span: n.span, phase: 'runtime' }); break; }
          const sc = new Scope(scope);
          sc.vars.set(n.item, v);
          if (n.index) sc.vars.set(n.index, idx);
          let id = String(idx);
          if (n.key) {
            const kv = this.safeEval(n.key, sc);
            if (typeof kv === 'string' || typeof kv === 'number') {
              id = `k:${String(kv)}`;
              if (seen.has(id)) { this.diags.push({ severity: 'warning', code: 'duplicate-key', message: `@for key "${String(kv)}" is used more than once; identity falls back to the position for the repeats`, span: n.key.span, phase: 'runtime' }); id = `${id}~${idx}`; }
            } else this.diags.push({ severity: 'warning', code: 'bad-key', message: '@for key must evaluate to a string or number; using the position instead', span: n.key.span, phase: 'runtime' });
            seen.add(id);
          }
          out.push(...this.nodesOf(n.children, sc, `${k}.${id}`, depth));
        }
        return out;
      }
      case 'Element': return this.element(n, scope, k, depth);
      default: return [];
    }
  }

  private element(n: ElementNode, scope: Scope | null, key: string, depth: number): RNode[] {
    if (n.name === 'slot') return this.slots.at(-1) ?? [];
    const user = this.components.get(n.name);
    if (user) return this.userComponent(user, n, scope, key, depth);
    const spec = this.cx.registry.get(n.name);
    if (!spec) return [this.err(key, `Unknown component "@${n.name}"`, n.nameSpan)];
    if (!componentAllowed(spec, this.cx.caps)) {
      this.diags.push({ severity: 'info', code: 'capability-degraded', message: `@${n.name} is not supported by this client; showing its content only`, span: n.nameSpan, phase: 'runtime' });
      const kids = this.nodesOf(n.children, scope, key, depth);
      return kids.length ? [{ type: 'element', key, name: 'stack', props: { gap: 3 }, children: kids, degraded: true }] : [];
    }

    const props: Record<string, unknown> = {};
    const ix = propIndex(spec);
    const pos = ix.positional;
    let pi = 0;
    const exprs = new Map<string, Expr>();
    let typoGuard = false;
    for (const a of n.args) {
      const p = a.name ? findProp(spec, a.name!) : pos[pi++];
      if (p) exprs.set(p.name, a.value);
      else if (a.name && nearest(a.name, ['disabled', 'readonly', 'loading'])) typoGuard = true; // `disable=…` must never leave a control enabled
    }
    // Own props first (defaults included); universal props (presentation, motion, events) only when the document wrote them.
    for (const p of ix.own) {
      const e = exprs.get(p.name);
      props[p.name] = e ? (STATE_FLAGS.has(p.name) && p.type === 'boolean' ? this.flag(p.name, e, scope) : this.prop(p, e, scope, n.name, key)) : p.default;
      if (p.required && props[p.name] === undefined && p.type === 'string') props[p.name] = '';
    }
    // Universal props leave `props` and travel as `deco` (rendered by a stable wrapper) or `events`.
    let deco: Deco | undefined;
    let events: Record<string, EventHandler> | undefined;
    for (const [name, e] of exprs) {
      const u = ix.universal.get(name);
      if (!u || ix.byName.get(name) !== u) continue;                    // a component's own prop of the same name wins
      const v = STATE_FLAGS.has(u.name) && u.type === 'boolean' ? this.flag(u.name, e, scope) : this.prop(u, e, scope, n.name, key);
      if (u.type === 'action') { if (typeof v === 'function') (events ??= {})[u.name] = v as EventHandler; continue; }
      deco ??= {}; const d = this.deco(u.name, v, e.span); if (d !== undefined) (deco as Record<string, unknown>)[u.name] = d;
    }
    // A disabled / loading / readonly control can never run its actions or write its bindings, whatever the interaction path.
    if (typoGuard && ix.hasDisabled) props.disabled = true;
    // `@form disabled` is semantic: every control below it is disabled too (and therefore inert), not just drawn differently
    if (this.lock > 0 && ix.hasDisabled) props.disabled = true;
    if (events && (this.lock > 0 || props.disabled === true || props.loading === true || props.readonly === true)) events = undefined;   // inert controls (and everything inside a disabled @form) run no events at all
    const inert = () => undefined; // a blocked action stays a (no-op) function so renderers still draw the control, disabled
    if (props.valid === false && typeof props.submit === 'function') props.submit = inert;
    if (props.disabled === true || props.loading === true || props.readonly === true) {
      for (const p of spec.props) if (p.type === 'action' && typeof props[p.name] === 'function') props[p.name] = inert;
      for (const p of spec.props) if (p.type === 'bind' && props[p.name]) { const b = props[p.name] as Binding; props[p.name] = { ...b, set: () => undefined }; }
    }

    // `@emit(...)` children become the element's click action
    const emitKids = n.children.filter((c): c is ElementNode => c.type === 'Element' && c.name === 'emit');
    if (emitKids.length && ix.hasClick && has(this.cx.caps, 'events')) {
      const prev = props.click as (() => void) | undefined;
      const acts = emitKids.map((c) => this.emitAction(c, scope));
      props.click = () => { prev?.(); acts.forEach((a) => a()); };
    }
    if (spec.name === 'canvas' || spec.category === 'Drawing') { if (!has(this.cx.caps, 'animations') && 'animate' in props) props.animate = 'none'; }

    const body = isMotionTimeline(n) ? 'nodes' : spec.body ?? 'nodes';
    const kidNodes = n.children.filter((c) => !(c.type === 'Element' && c.name === 'emit' && emitKids.length));
    const isData = body === 'pairs' || body === 'rows' || body === 'lines' || body === 'config';
    const structural = body === 'nodes' ? kidNodes : isData ? [] : kidNodes.filter((c) => c.type !== 'Markdown');
    const locks = n.name === 'form' && props.disabled === true;
    if (locks) this.lock++;
    let children: RNode[];
    try { children = this.nodesOf(structural, scope, key, depth); } finally { if (locks) this.lock--; }
    let data: DataBody | undefined;
    if (body === 'pairs' || body === 'rows' || body === 'lines' || body === 'config') {
      const text = this.dataLines(n.children, scope).join('\n');
      data = body === 'config' ? { kind: 'config', entries: this.config(text, scope) } : parseData(body, text);
    }
    if (spec.name === 'permissions') return [];        // a declaration, not content: the analyzer reads it from the AST
    if (spec.name === 'theme') return [{ type: 'element', key, name: 'theme', props: {}, children: [], theme: this.themeOf(props, data, n) }];

    // nested @theme scopes tokens to this element's subtree
    let theme: ThemeSet | undefined;
    if (children.some((c) => c.type === 'element' && c.name === 'theme')) {
      theme = emptyTheme();
      children = children.filter((c) => {
        if (c.type === 'element' && c.name === 'theme' && c.theme) { theme!.base = { ...theme!.base, ...c.theme.base }; theme!.light = { ...theme!.light, ...c.theme.light }; theme!.dark = { ...theme!.dark, ...c.theme.dark }; theme!.mode = c.theme.mode ?? theme!.mode; return false; }
        return true;
      });
    }
    const id = typeof props.id === 'string' && props.id ? props.id : undefined;
    return [{ type: 'element', key, name: n.name, props, children, data, id, theme, deco, events }];
  }

  private config(text: string, scope: Scope | null): Record<string, unknown> {
    const entries: Record<string, unknown> = {};
    for (const line of text.split('\n')) {
      const t = line.trim();
      const i = t.indexOf(':');
      if (!t || i <= 0) continue;
      const key = t.slice(0, i).trim(), raw = t.slice(i + 1).trim();
      let v: unknown = raw;
      try {
        const e = parseExpression(raw);
        v = e.type === 'Identifier' && !lookup(this.env(scope), e.name).found && !GLOBAL_NAMES.has(e.name) ? e.name : evaluate(e, this.env(scope));
      } catch (err) { if (!(err instanceof Error)) throw err; v = raw; }
      entries[key] = v;
    }
    return entries;
  }

  private themeOf(props: Record<string, unknown>, data: DataBody | undefined, n: ElementNode): ThemeSet {
    const t = emptyTheme();
    const scheme = props.scheme === 'dark' ? 'dark' : props.scheme === 'light' ? 'light' : 'base';
    const merged: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(props)) if (k !== 'scheme' && k !== 'id' && v !== undefined) merged[k] = v;
    if (data?.kind === 'config') Object.assign(merged, data.entries);
    for (const [k, v] of Object.entries(merged)) {
      if (!isTokenName(k)) { this.diags.push({ severity: 'warning', code: 'unknown-token', message: `Unknown theme token "${k}"`, span: n.span, phase: 'runtime' }); continue; }
      const r = checkToken(k, v);
      if (!r.ok) { this.diags.push({ severity: 'warning', code: 'bad-token', message: `@theme: ${r.error}`, span: n.span, phase: 'runtime' }); continue; }
      if (k === 'mode') t.mode = r.value as ThemeSet['mode']; else t[scheme][k] = r.value;
    }
    return t;
  }

  private emitAction(c: ElementNode, scope: Scope | null): () => void {
    const order = ['name', 'payload', 'into'];
    const args: Expr[] = [];
    const lit = (): Expr => ({ type: 'Literal', value: null, span: c.span });
    let pi = 0;
    for (const a of c.args) { const idx = a.name ? order.indexOf(a.name) : pi++; if (idx >= 0 && idx < 3) args[idx] = a.value; }
    for (let i = 0; i < 3; i++) args[i] ??= lit();
    const call: Expr = { type: 'Call', callee: { type: 'Identifier', name: 'emit', span: c.nameSpan }, args: args[2]!.type === 'Literal' && args[2]!.value === null ? args.slice(0, 2) : args, span: c.span };
    return () => { this.runAction(call, scope, c.span, makeSafeEvent(undefined, 'click')); };
  }
  /** Runs one action. `ev` becomes the read-only `event` object inside it. Returns how it went (the dispatcher's circuit breaker counts errors, not blocks). */
  private runAction(x: Expr, scope: Scope | null, span: Span, ev?: unknown): RunStatus {
    let sc = scope;
    if (ev !== undefined) { sc = new Scope(scope); sc.vars.set('event', ev); }
    try {
      this.guard.scope(() => {
        this.guard.permit('events.local', undefined, span);      // a locked / unauthorized document runs no actions at all (nothing queued)
        this.cx.store.batch(() => execute(x, this.env(sc, new Budget(this.cx.limits.maxOperations))));
      });
      return 'ok';
    } catch (e) {
      if (e instanceof PermissionDenied) { this.cx.onBlocked(e, span); return 'blocked'; }
      if (e instanceof EvalError) { this.cx.onEventError({ severity: 'error', code: e.code, message: e.message, span: e.span ?? span, phase: 'runtime' }); return 'error'; }
      throw e;
    }
  }
  /** Every component event goes through the dispatcher (rate limits, coalescing, reentrancy, depth, circuit breaker). */
  private eventAction(x: Expr, scope: Scope | null, span: Span, name: string, key: string): (raw?: unknown) => void {
    const high = EVENT_CATALOG[name]?.highFrequency === true;
    const hkey = `${key}|${name}`;
    return (raw) => { this.cx.dispatcher.dispatch(hkey, high, () => this.runAction(x, scope, span, makeSafeEvent(raw, name))); };
  }

  private userComponent(c: ComponentNode, n: ElementNode, scope: Scope | null, key: string, depth: number): RNode[] {
    if (depth >= this.cx.limits.maxComponentDepth) return [this.err(key, `Component recursion limit (${this.cx.limits.maxComponentDepth}) exceeded in "${c.name}"`, n.span)];
    const local = new Scope(null);
    const pos = n.args.filter((a) => !a.name);
    c.params.forEach((p, i) => {
      const a = n.args.find((x) => x.name === p.name) ?? pos[i];
      const type = p.type ?? 'value';
      if (type === 'binding' || type === 'action') {
        // Passed by reference: NOT evaluated here. Bindings keep pointing at the caller's state; actions run only when triggered.
        if (a) local.refs.set(p.name, { kind: type, expr: a.value, scope });
        else if (p.default) local.refs.set(p.name, { kind: type, expr: p.default, scope: null });
        else if (type === 'binding') this.diags.push({ severity: 'error', code: 'missing-arg', message: `Binding parameter "${p.name}" of ${c.name} was not provided`, span: n.span, phase: 'runtime' });
        else local.refs.set(p.name, { kind: 'action', expr: { type: 'Literal', value: null, span: n.span }, scope: null });
        return;
      }
      let v: unknown = null;
      if (a) v = this.bare(a.value, scope);
      else if (p.default) v = this.safeEval(p.default, local);
      if (a && !paramOk(type, v)) {
        this.diags.push({ severity: 'error', code: 'bad-param', message: `${c.name}: parameter "${p.name}" expects ${type}, got ${v === null ? 'null' : Array.isArray(v) ? 'list' : typeof v}`, span: a.span, phase: 'runtime' });
        v = p.default ? this.safeEval(p.default, local) : null;
      }
      local.vars.set(p.name, v);
    });
    const hasKids = n.children.length > 0;
    if (hasKids) this.noCache++;
    this.slots.push(hasKids ? this.nodesOf(n.children, scope, `${key}~s`, depth) : []);
    try { return this.nodesOf(c.children, local, key, depth + 1); } finally { this.slots.pop(); if (hasKids) this.noCache--; }
  }

  /** Interaction flags use truthiness (like @if) and FAIL CLOSED: an erroring expression disables/hides instead of enabling. */
  private flag(name: string, x: Expr, scope: Scope | null): boolean {
    const d0 = this.diags.length;
    const v = this.safeEval(x, scope);
    const errored = this.diags.length > d0;
    const truthy = !(v === null || v === false || v === 0 || v === '' || v === undefined);
    if (name === 'visible' || name === 'valid') return errored ? false : truthy;
    return errored ? true : truthy;
  }
  private deco(name: string, v: unknown, span: Span): unknown {
    if (v === undefined || v === null) return name === 'visible' ? true : undefined;
    switch (name) {
      case 'pad': return Math.min(12, Math.max(0, Number(v)));
      case 'scale': return clampN(v, 0, 4);
      case 'rotate': return clampN(v, -3600, 3600);
      case 'dx': case 'dy': return clampN(v, -300, 300);
      case 'transition': case 'delay': return clampN(v, 0, 5000);
      case 'ease': return typeof v === 'string' ? v : undefined;
      case 'animate': return typeof v === 'string' && /^[A-Za-z][\w-]{0,39}$/.test(v) ? v : undefined;
      case 'opacity': return Math.min(1, Math.max(0, Number(v)));
      case 'w': case 'h': {
        if (v === 'full') return 'full';
        const n = Number(v);
        if (Number.isFinite(n) && n >= 0 && n <= 4000) return n;
        this.diags.push({ severity: 'warning', code: 'bad-prop', message: `"${name}" expects pixels (0–4000) or "full"`, span, phase: 'runtime' });
        return undefined;
      }
      default: return v;
    }
  }

  /** Evaluates an argument; a bare unknown identifier is a string (`color=green`). */
  private bare(x: Expr, scope: Scope | null): unknown {
    if (x.type === 'Identifier') {
      try { if (!lookup(this.env(scope), x.name).found && !GLOBAL_NAMES.has(x.name)) return x.name; } catch (e) { this.warn(e, x.span); return null; }
    }
    return this.safeEval(x, scope);
  }

  private prop(p: PropSpec, x: Expr, scope: Scope | null, comp: string, key = ''): unknown {
    const span = x.span;
    const interactive = has(this.cx.caps, 'interactive');
    if (p.type === 'action') {
      if (!interactive) return undefined;
      return this.eventAction(x, scope, span, p.name, key);
    }
    if (p.type === 'bind') {
      if (!interactive) return undefined;
      try {
        const env = this.env(scope);
        const { root, path, scope: rs } = assignPath(x, env);
        if (rs?.lookup(root).found) throw new EvalError(`bind target "${root}" is a loop variable or parameter (read-only)`, span, 'readonly');
        if (!this.cx.store.hasState(root)) throw new EvalError(`bind target "${root}" is not a @state variable`, span, 'not-state');
        const label = [root, ...path.map((s) => (typeof s === 'number' ? `[${s}]` : `.${s}`))].join('');
        const cur = evaluate(x, env);
        const kindErr = bindMismatch(p.bindsTo, cur);
        if (kindErr) { this.diags.push({ severity: 'error', code: 'bind-type', message: `@${comp}: ${kindErr} ("${label}")`, span, phase: 'runtime' }); return undefined; }
        const b: Binding = {
          path: label,
          value: cur,
          set: (v) => { try { this.guard.scope(() => this.guard.assign(root, path, v, span)); } catch (e) { if (e instanceof PermissionDenied) this.cx.onBlocked(e, span); else if (e instanceof EvalError) this.cx.onEventError({ severity: 'error', code: e.code, message: e.message, span, phase: 'runtime' }); else throw e; } },
        };
        return b;
      } catch (e) { this.warn(e, span); return undefined; }
    }
    const raw = p.type === 'string' || p.type === 'color' || p.type === 'enum' || p.type === 'url' ? this.bare(x, scope) : this.safeEval(x, scope);
    const bad = (msg: string) => { this.diags.push({ severity: 'warning', code: 'bad-prop', message: `@${comp}: ${msg}`, span, phase: 'runtime' }); return p.default; };
    if (raw === null || raw === undefined) return p.default;
    switch (p.type) {
      case 'any': return raw;
      case 'string': return typeof raw === 'object' ? show(raw) : String(raw);
      case 'number': {
        const v = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
        if (typeof v !== 'number' || !Number.isFinite(v)) return bad(`"${p.name}" expects a number`);
        // layout bombs: a document must not be able to ask for a 10-million-pixel spacer or a million grid columns
        const spec = this.cx.registry.get(comp);
        const range = spec && (spec.category !== 'Drawing' || comp === 'canvas') ? LAYOUT_RANGE[p.name] : undefined;
        const lim = range ?? [-1e9, 1e9] as const;
        if (v < lim[0] || v > lim[1]) {
          const c = Math.min(lim[1], Math.max(lim[0], v));
          if (range) this.diags.push({ severity: 'info', code: 'value-clamped', message: `@${comp}: "${p.name}" limited to ${range[0]}..${range[1]}`, span, phase: 'runtime' });
          return c;
        }
        return v;
      }
      case 'boolean': return typeof raw === 'boolean' ? raw : bad(`"${p.name}" expects true or false`);
      case 'array': return Array.isArray(raw) ? raw : bad(`"${p.name}" expects a list`);
      case 'enum': return p.values!.includes(String(raw)) ? String(raw) : bad(`"${p.name}" must be one of ${p.values!.join(', ')}`);
      case 'color': {
        if (typeof raw === 'object' && (raw as { type?: string }).type === 'gradient') return raw;
        return sanitizeColor(raw) ?? bad(`"${String(raw)}" is not a valid color`);
      }
      case 'url': {
        const r = checkUrl(String(raw), p.name === 'href' ? 'link' : 'media', this.cx.policy);
        return r.ok ? r.url : (this.diags.push({ severity: 'warning', code: 'resource-blocked', message: `@${comp}: ${r.reason}`, span, phase: 'runtime' }), undefined);
      }
    }
    return raw;
  }
}

/** A control only binds to a value it can represent; anything else is a diagnostic, not a wrong render. */
export function bindMismatch(kind: PropSpec['bindsTo'], v: unknown): string | null {
  if (!kind || v === null || v === undefined) return null;
  const isList = Array.isArray(v), isObj = !isList && typeof v === 'object';
  if (kind === 'list') return isList ? null : 'expects a list (this control holds several values); use a @state list such as ["a", "b"]';
  if (kind === 'boolean') return typeof v === 'boolean' ? null : `expects a true/false value, but the variable holds ${isList ? 'a list' : isObj ? 'an object' : typeof v}`;
  return isList ? 'expects a single value, but the variable holds a list; use @multiselect or @checkboxgroup for lists' : isObj ? 'expects a single value, but the variable holds an object; bind to a field (e.g. user.name)' : null;
}
const paramOk = (t: string, v: unknown): boolean => {
  if (v === null || v === undefined) return true;
  switch (t) {
    case 'string': return typeof v === 'string';
    case 'number': return typeof v === 'number';
    case 'boolean': return typeof v === 'boolean';
    case 'list': return Array.isArray(v);
    case 'object': return typeof v === 'object' && !Array.isArray(v);
    default: return true;
  }
};
function scalar(s: string): number | string {
  const t = s.trim();
  if (t !== '' && Number.isFinite(Number(t))) return Number(t);
  return t.length > 1 && (t[0] === '"' || t[0] === "'") && t.at(-1) === t[0] ? t.slice(1, -1) : t;
}
export function parseData(kind: 'pairs' | 'rows' | 'lines', text: string): DataBody {
  const lines = text.split('\n').filter((l) => l.trim() !== '');
  if (kind === 'lines') return { kind, lines: lines.map((l) => l.trimEnd()) };
  if (kind === 'rows') {
    const rows = lines.map((l) => { let t = l.trim(); if (t.startsWith('|')) t = t.slice(1); if (t.endsWith('|')) t = t.slice(0, -1); return t.split('|').map((c) => c.trim()); })
      .filter((r) => !r.every((c) => c !== '' && [...c].every((ch) => ch === '-' || ch === ':')));
    return { kind, rows };
  }
  const rows: PairRow[] = lines.map((l) => {
    const t = l.trim().replace(/^[-*]\s+/, '');
    const i = t.indexOf(':');
    if (i < 0) return { label: t, value: null, values: [] };
    const values = t.slice(i + 1).split(',').map(scalar).filter((v) => v !== '');
    return { label: t.slice(0, i).trim(), value: values[0] ?? null, values };
  });
  return { kind, rows };
}
