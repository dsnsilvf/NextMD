import type { AnimationDef, Binding, ComponentSpec, Deco, EventHandler, Capabilities, Gate, Origin, DataBody, Diagnostic, Document, ElementNode, Expr, Node, PairRow, PropSpec, Registry, ResourcePolicy, RNode, Span, ThemeSet } from '@nextmd/core';
import { BREAKPOINTS, TOKEN_DEFS, TOKEN_NAME_RE, BUILTIN_TOKEN_VARS, STATE_ORDER, cascade, emptyThemeDef, isStyleProp, isVisualState, mergeThemes, resolveTokenRefs, styleProp, supportedStates, tokenVarName, type DocSheet, type Arg, type VisualState, type Layer, type StyleCtx, type StyleDef, type StylingConfig, type Sx, type ThemeDef, EVENT_CATALOG, isMotionTimeline, makeSafeEvent, checkToken, checkUrl, componentAllowed, emptyTheme, findProp, has, isTokenName, nearest, propIndex, propAlias, sanitizeColor } from '@nextmd/core';
import { parseExpression } from '@nextmd/parser';
import { assignPath, Budget, evaluate, EvalError, execute, lookup, Scope, show, truthy, type Env, type Limits } from './evaluate';
import { GLOBAL_NAMES } from './functions';
import type { Dispatcher, RunStatus } from './dispatcher';
import { CHART_INAPPLICABLE, inapplicableChartOption } from './chart-options';
import { GuardedHost, PermissionDenied } from './guard';
import type { Deps, Store } from './store';

/** Ranges for layout-sized numeric props (outside Drawing, where coordinates are free). */
const LAYOUT_RANGE: Record<string, readonly [number, number]> = {
  gap: [0, 64], cols: [1, 24], size: [0, 512], height: [0, 10_000], width: [0, 10_000], maxWidth: [0, 10_000], padding: [0, 64], lines: [0, 20], level: [1, 6], rows: [1, 50], max: [-1e9, 1e9],
};
const STYLE_DECLS = new Set<string>(['style', 'variant', 'useTheme', ...STATE_ORDER]);
const STATE_NAMES = new Set<string>(STATE_ORDER);
const STATE_FLAGS = new Set(['disabled', 'loading', 'readonly', 'visible', 'pressed', 'required', 'valid']);
export interface StylingHolder { get(): StylingConfig; version(): number }
export interface ResolveCtx { styling: StylingHolder; registry: Registry; store: Store; limits: Limits; policy: ResourcePolicy; caps: Capabilities; onEventError: (d: Diagnostic) => void; gate: Gate; origin: () => Origin; onBlocked: (e: PermissionDenied, span: Span) => void; dispatcher: Dispatcher }
type ComponentNode = Extract<Node, { type: 'Component' }>;
interface Entry { steps?: number; node: Node; sig: unknown[]; deps: Deps; decl: number; out: RNode[]; diags: Diagnostic[]; count: number; gen: number; kids: string[]; lock: boolean; th?: string }

export interface ResolveResult { nodes: RNode[]; theme: ThemeSet; sheet: DocSheet; stylingMode: string; animations: Record<string, AnimationDef>; diagnostics: Diagnostic[]; stats: { hits: number; misses: number; operations: number } }

/** String conversion that cannot throw (objects with a hostile `toString` such as `{ toString: false }` made `String()` throw during render). */
const sstr = (x: unknown): string => { try { return typeof x === 'object' && x !== null ? show(x) : String(x); } catch { return ''; } };
const MAX_STYLE_LAYERS = 64, MAX_STYLE_DEFS = 600, MAX_THEME_TOKENS = 500;
/** Style-prop names often mistaken for @theme tokens, mapped strictly to canonical tokens in TOKEN_DEFS (hint-only). */
const THEME_TOKEN_ALIASES: Record<string, string> = { bg: 'background', fg: 'text', rounded: 'radius', fs: 'fontSize' };
const unknownTokenHint = (k: string): string => {
  const alias = Object.hasOwn(THEME_TOKEN_ALIASES, k) ? THEME_TOKEN_ALIASES[k] : undefined;
  if (alias && TOKEN_DEFS.some((d) => d.name === alias)) return `Use "${alias}" in @theme ("${k}" is for @style blocks and component props)`;
  const names = TOKEN_DEFS.map((d) => d.name);
  const m = nearest(k, names);
  return m ? `Did you mean "${m}"?` : `Tokens: ${names.join(', ')}`;
};
const altEnumProp = (spec: ComponentSpec | undefined, propName: string, val: string): string | undefined => {
  if (!spec) return undefined;
  for (const o of spec.props) {
    if (o.name === propName) continue;
    const vals = o.type === 'enum' ? o.values : o.universal && styleProp(o.name)?.target === 'self' ? styleProp(o.name)?.values : undefined;
    if (vals?.includes(val)) return `Use ${o.name}=${val} on @${spec.name}`;
  }
  return undefined;
};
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
const ORIGINS = new Set(['center', 'top', 'bottom', 'left', 'right', 'top left', 'top right', 'bottom left', 'bottom right']);
const MOTION_NAMES = ['scale', 'rotate', 'skew', 'dx', 'dy', 'origin', 'opacity'];
export class Resolver {
  private cache = new Map<string, Entry>();
  private gen = 0;
  private diags: Diagnostic[] = [];
  private nodes = 0;
  private iterations = 0;
  private components = new Map<string, ComponentNode>();
  private slots: { def: RNode[]; named: Map<string, RNode[]>; declared: Set<string>; comp: string; lazy?: Map<string, { kids: Node[]; scope: Scope | null; key: string; as: string; outer: unknown[] }> }[] = [];
  private noCache = 0;
  private kidStack: string[][] = [[]];
  private hits = 0;
  private misses = 0;
  private lastPrune = 0;
  private doc!: Document;
  private sheet: DocSheet = { base: emptyThemeDef(), themes: {} };
  private sheetDeps: Deps = new Map();
  private sheetKey: { doc: Document; decl: number; ver: number } | undefined;
  private themeStack: (string | undefined)[] = [];
  private known = new Set<string>();
  private stylingVer = -1;
  private inTheme = 0;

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
    this.prepareSheet();
    const all = this.nodesOf(this.doc.children, null, 'r', 0);
    const theme = emptyTheme();
    const nodes: RNode[] = [];
    const animations: Record<string, AnimationDef> = Object.create(null);
    for (const n of all) {
      if (n.type === 'element' && n.name === 'animation') { const d = this.animDef(n); if (d && Object.keys(animations).length < 50) animations[d.name] = d; continue; }
      if (n.type === 'element' && n.name === 'theme' && n.theme) { theme.base = { ...theme.base, ...n.theme.base }; theme.light = { ...theme.light, ...n.theme.light }; theme.dark = { ...theme.dark, ...n.theme.dark }; theme.mode = n.theme.mode ?? theme.mode; }
      else nodes.push(n);
    }
    const finalTheme = this.finalTheme(theme);
    this.maybePrune();
    const MAXD = 500;
    if (this.diags.length > MAXD) {
      const extra = this.diags.length - MAXD;
      this.diags = [...this.diags.slice(0, MAXD), { severity: 'warning', code: 'diagnostics-truncated', message: `${extra} more diagnostics were omitted`, span: { start: { line: 1, col: 1 }, end: { line: 1, col: 1 } }, phase: 'runtime' }];
    }
    return { nodes, theme: finalTheme, sheet: this.sheet, stylingMode: this.cx.styling.get().mode ?? 'extend', animations, diagnostics: this.diags, stats: { hits: this.hits, misses: this.misses, operations: this.ops.steps } };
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
  /** `@polygon(points=…)`: the canvas silently drops anything that is not an [x, y] pair of numbers, so every dropped entry is said here (the drawing itself is unchanged). */
  private polygonPoints(raw: unknown, bad: (m: string, h?: string) => unknown, span: Span): unknown {
    if (typeof raw === 'string') {
      const nums = raw.trim().split(/[\s,]+/).map(Number), ok = nums.length >= 2 && nums.length % 2 === 0 && nums.every(Number.isFinite);
      const list = ok ? `[${Array.from({ length: nums.length / 2 }, (_, i) => `[${nums[2 * i]}, ${nums[2 * i + 1]}]`).join(', ')}]` : '[[x1, y1], [x2, y2], [x3, y3]]';
      return bad('"points" expects a list of [x, y] pairs, not a string', `The SVG "x,y x,y" string form is not accepted here (it is for @path d=…). Write ${list}`);
    }
    if (!Array.isArray(raw)) return bad('"points" expects a list of [x, y] pairs', 'Write [[x1, y1], [x2, y2], [x3, y3]]');
    const good = raw.filter((q) => Array.isArray(q) && q.length === 2 && typeof q[0] === 'number' && typeof q[1] === 'number');
    const flat = raw.length > 0 && raw.every((q) => typeof q === 'number');
    const first = raw.findIndex((q) => !(Array.isArray(q) && q.length === 2 && typeof q[0] === 'number' && typeof q[1] === 'number'));
    if (first >= 0) this.diags.push({ severity: 'warning', code: 'bad-prop', message: `@polygon: ${flat ? 'the points are a flat list of numbers' : `points[${first}] is not an [x, y] pair of numbers`}; ${flat ? 'none is drawn' : `${raw.length - good.length} of ${raw.length} entries are skipped`}`, span, phase: 'runtime', hint: flat ? `Group the numbers in pairs: [[${raw[0]}, ${raw[1]}], [${raw[2] ?? 'x'}, ${raw[3] ?? 'y'}], …]` : (raw[first] && typeof raw[first] === 'object' && !Array.isArray(raw[first]) ? 'Points are [x, y] lists, not {x, y} objects: [[10, 10], [50, 10], [30, 40]]' : 'Each point is a two-number list: [x, y]') });
    else if (good.length < 3) this.diags.push({ severity: 'warning', code: 'bad-prop', message: `@polygon: ${good.length} point(s) enclose no area; a polygon needs at least 3`, span, phase: 'runtime', hint: 'Add points, or draw a segment with @line(x1, y1, x2, y2)' });
    return raw;
  }
  private warn(e: unknown, span: Span, sev: Diagnostic['severity'] = 'error') {
    if (!(e instanceof EvalError)) throw e;
    this.diags.push({ severity: sev, code: e.code, message: e.message, span: e.span ?? span, phase: 'runtime', ...(e.hint ? { hint: e.hint } : {}) });
  }
  private safeEval(x: Expr, scope: Scope | null): unknown {
    try { return evaluate(x, this.env(scope)); } catch (e) { this.warn(e, x.span); return null; }
  }
  private err(key: string, message: string, span: Span, hint?: string): RNode {
    this.diags.push({ severity: 'error', code: 'render-error', message, span, phase: 'runtime', ...(hint ? { hint } : {}) });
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
      if (hit && hit.node === n && hit.decl === store.declVersion && sigEq(hit.sig, sig) && hit.lock === (this.lock > 0) && hit.th === this.themeStack.at(-1) && store.depsValid(hit.deps)) {
        hit.gen = this.gen; this.hits++;
        store.note(hit.deps); // the enclosing node depends on whatever this cached child depends on (regression: stale children)
        out.push(...hit.out); this.diags.push(...hit.diags); this.nodes += hit.count;
        this.kidStack.at(-1)!.push(k);
        return;
      }
      this.misses++;
      const d0 = this.diags.length, n0 = this.nodes, s0 = this.ops.steps;
      this.kidStack.push([]);
      const { result, deps } = store.track(() => this.resolveNode(n, scope, k, depth));
      const kids = this.kidStack.pop()!;
      // never cache a result produced after the operation budget ran out: a later render (new budget) must be able to recover
      if (cacheable && this.ops.steps <= this.ops.max) {
        this.cache.set(k, { steps: this.ops.steps - s0, node: n, sig, deps, decl: store.declVersion, out: result, diags: this.diags.slice(d0), count: this.nodes - n0, gen: this.gen, kids, lock: this.lock > 0, th: this.themeStack.at(-1) });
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
            } else this.diags.push({ severity: 'warning', code: 'bad-key', message: '@for key must evaluate to a string or number; using the position instead', span: n.key.span, phase: 'runtime', hint: 'Use a unique scalar of the item: key=x.id when items are objects with an id, key=x when the items are strings or numbers' });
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

  private slotElement(n: ElementNode, scope: Scope | null, key: string, depth: number): RNode[] {
      const fr = this.slots.at(-1), nm = this.nameArg(n.args.find((a) => !a.name || a.name === 'name')?.value);
      const required = n.args.some((a) => a.name === 'required' && this.staticTruthy(a.value));
      let filled = nm ? fr?.named.get(nm) : fr?.def;
      const lz = nm ? fr?.lazy?.get(nm) : undefined;
      if (lz && fr) {   // scoped slot: the caller's content sees the data this slot passes (`@slot(row, item=x)` → `@fill(row, as=d)` → `{{ d.item }}`)
        const data: Record<string, unknown> = {};
        for (const a of n.args) if (a.name && !['name', 'required', 'accepts', 'max'].includes(a.name)) data[a.name] = this.safeEval(a.value, scope);
        const sc = new Scope(lz.scope); sc.vars.set(lz.as, data);
        const saved = this.slots; this.slots = lz.outer as typeof this.slots;
        try { filled = this.nodesOf(lz.kids, sc, `${lz.key}~${key}`, depth); } finally { this.slots = saved; }
      }
      if (filled && filled.length) {
        const acc = n.args.find((a) => a.name === 'accepts'); const list = acc && acc.value.type === 'Literal' && typeof acc.value.value === 'string' ? acc.value.value.split(',').map((x) => x.trim()) : undefined;
        const maxA = n.args.find((a) => a.name === 'max'); const max = maxA && maxA.value.type === 'Literal' && typeof maxA.value.value === 'number' ? maxA.value.value : Infinity;
        let out = filled;
        if (list) { const kept = out.filter((k) => k.type !== 'element' || list.includes(k.name)); if (kept.length !== out.length) this.diags.push({ severity: 'error', code: 'slot-rejects-content', message: `${fr?.comp ?? 'component'}: slot "${nm ?? 'default'}" only accepts ${list.join(', ')}; other content was dropped`, span: n.span, phase: 'runtime' }); out = kept; }
        if (out.length > max) { this.diags.push({ severity: 'error', code: 'slot-too-many', message: `${fr?.comp ?? 'component'}: slot "${nm ?? 'default'}" takes at most ${max} item(s)`, span: n.span, phase: 'runtime' }); out = out.slice(0, max); }
        return out;
      }
      if (required) this.diags.push({ severity: 'error', code: 'missing-slot', message: `${fr?.comp ?? 'component'}: required slot "${nm ?? 'default'}" was not filled`, span: n.span, phase: 'runtime' });
      return n.children.length ? this.nodesOf(n.children, scope, `${key}~d`, depth) : [];   // default content
  }
  private fillOutside(n: ElementNode): RNode[] {
     this.diags.push({ severity: 'warning', code: 'fill-outside-call', message: '@fill only has meaning directly inside a call to a @component', span: n.span, phase: 'runtime' }); return [];
  }
  private canvasDepth = 0;
  private element(n: ElementNode, scope: Scope | null, key: string, depth: number): RNode[] {
    if (n.name !== 'canvas') return this.element0(n, scope, key, depth);
    this.canvasDepth++; try { return this.element0(n, scope, key, depth); } finally { this.canvasDepth--; }
  }
  private element0(n: ElementNode, scope: Scope | null, key: string, depth: number): RNode[] {
    if (n.name === 'slot') return this.slotElement(n, scope, key, depth);
    if (n.name === 'fill') return this.fillOutside(n);
    const user = this.components.get(n.name);
    if (user) return this.userComponent(user, n, scope, key, depth);
    const spec = this.cx.registry.get(n.name, this.canvasDepth > 0 ? 'canvas' : undefined);
    if (!spec) { const m = nearest(n.name, this.cx.registry.all().filter((x) => (this.canvasDepth > 0) === (x.category === 'Drawing' && x.name !== 'canvas')).map((x) => x.name)); return [this.err(key, `Unknown component "@${n.name}"`, n.nameSpan, m ? `Did you mean "@${m}"?` : 'Declare it with @component, or check that this client supports it')]; }
    if (n.name === 'page') return [];
    if (n.name === 'canvas') {   // a fixed surface needs BOTH sides: one alone used to be ignored in silence (the surface auto-fits the content)
      const named = (...ns: string[]) => n.args.some((a) => a.name !== undefined && ns.includes(a.name)), pos = n.args.filter((a) => !a.name).length;
      const hasW = named('width', 'w') || pos >= 1, hasH = named('height', 'h') || pos >= 2;
      if (hasW !== hasH) this.diags.push({ severity: 'warning', code: 'unsupported-prop', message: '@canvas: give BOTH width and height for a fixed-size surface; a single side is ignored and the canvas auto-fits its content', span: n.span, phase: 'runtime' });
    }
    const inapplicable = CHART_INAPPLICABLE[n.name];   // an option of the shared chart schema this kind has nothing to draw with: said once, never dropped in silence
    if (inapplicable) {
      const posNames = propIndex(spec).positional.map((q) => q.name), schema = spec.props.filter((q) => !q.universal && q.name !== 'id').map((q) => q.name); let k = 0;
      for (const a of n.args) { const opt = a.name ?? posNames[k++]; if (opt && inapplicable.includes(opt)) { const x = inapplicableChartOption(n.name, opt, schema); this.diags.push({ severity: 'info', code: 'inapplicable-prop', message: x.message, hint: x.hint, span: a.span, phase: 'runtime' }); } }
    }
    if (n.name === 'outlet') return this.outlet(n, scope, key, depth);
    if (STYLE_DECLS.has(n.name)) { if ((STATE_NAMES.has(n.name) || !/^r(\.\d+|#[\w.-]+)$/.test(key)) && this.inTheme === 0) this.diags.push({ severity: 'info', code: 'style-misplaced', message: STATE_NAMES.has(n.name) ? `@${n.name} is a state block: it only has an effect inside @style, @variant or @theme, so it does nothing here` : `@${n.name} only counts at the top level of the document (or inside @theme)`, span: n.nameSpan, phase: 'runtime', hint: STATE_NAMES.has(n.name) ? `Nest it: @style(name) { @${n.name} { … } } and apply it with style=name` : undefined }); return []; }
    if (n.name === 'theme') { const nm = this.nameArg(n.args.find((a) => !a.name || a.name === 'name')?.value); if (nm && nm !== 'light' && nm !== 'dark') return []; }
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
    let stateArgs: Partial<Record<VisualState, Record<string, unknown>>> | undefined;
    for (const a of this.responsiveArgs(n, scope)) {
      const dot = a.name ? a.name.indexOf('.') : -1;
      if (a.name && dot > 0 && isVisualState(a.name.slice(0, dot))) {          // `hover.bg=…`, `active.scale=0.95`, `disabled.opacity=.4`: a typed state override, validated like any style property
        const st = a.name.slice(0, dot) as VisualState, sp = a.name.slice(dot + 1);
        if (!isStyleProp(sp) && !MOTION_NAMES.includes(sp)) { this.diags.push({ severity: 'warning', code: 'unknown-state-prop', message: `"${a.name}": "${sp}" is not a style property`, span: a.value.span, phase: 'runtime' }); continue; }
        ((stateArgs ??= {})[st] ??= {})[sp] = this.bare(a.value, scope); continue;
      }
      const p = a.name ? findProp(spec, a.name!) : pos[pi++];
      if (p) exprs.set(p.name, a.value);
      else if (a.name && nearest(a.name, ['disabled', 'readonly', 'loading'])) typoGuard = true; // `disable=…` must never leave a control enabled
    }
    // Own props first (defaults included); universal props (presentation, motion, events, style) only when the document wrote them.
    let variantRef: unknown;
    let inlineSpans: Map<string, Span> | undefined;
    let builtinVariant: string | undefined;   // a variant the component ships with (ghost, outline…): a theme may still restyle it
    for (const p of ix.own) {
      const e = exprs.get(p.name);
      if (p.name === 'variant' && p.type === 'enum' && e) {
        // a component's built-in variants (primary, ghost…) stay as they are; any other name is a custom @variant of this component
        const raw = this.bare(e, scope);
        if (typeof raw === 'string' && !p.values!.includes(raw)) { variantRef = raw; (inlineSpans ??= new Map()).set('variant', e.span); props.variant = p.default; continue; }
        if (typeof raw === 'string') builtinVariant = raw;
      }
      if (!e && p.default === undefined && !p.required) continue;      // absent optional prop without default: leave the key out (smaller objects; a spec growing optional props costs nothing per element)
      props[p.name] = e ? (STATE_FLAGS.has(p.name) && p.type === 'boolean' ? this.flag(p.name, e, scope) : this.prop(p, e, scope, n.name, key)) : p.default;
      if (p.required && props[p.name] === undefined && p.type === 'string') props[p.name] = '';
    }
    if (n.name === 'link') {
      const href = typeof props.href === 'string' ? props.href : '';
      const bad = (why: string, hint?: string) => { this.diags.push({ severity: 'warning', code: 'link-blocked', message: `@link: ${why}`, span: n.span, phase: 'runtime', ...(hint ? { hint } : {}) }); props.href = undefined; };
      if (!href) { if (!this.diags.some((d) => d.span === n.span)) bad('no valid href'); }
      else if (href === '#') bad('bare "#" is not a valid anchor', 'Use #id pointing to an element with id="..." in the document (e.g. href="#pricing" with @box(id="pricing")), or https://, mailto: or tel:');
      else if (href.startsWith('#')) { if (!/^#[A-Za-z0-9_-]{1,64}$/.test(href)) bad('an anchor must look like #id (letters, digits, - and _)'); else props.kind = 'anchor'; }
      else if (/^[a-z][a-z0-9+.-]*:/i.test(href)) {
        props.kind = /^(mailto|tel):/i.test(href) ? href.slice(0, href.indexOf(':')).toLowerCase() : 'external';
        const call: Expr = { type: 'Call', callee: { type: 'Identifier', name: 'emit', span: n.nameSpan }, args: [{ type: 'Literal', value: 'link.open', span: n.span }, { type: 'Object', entries: [{ key: 'url', value: { type: 'Literal', value: href, span: n.span } }, { key: 'kind', value: { type: 'Literal', value: String(props.kind), span: n.span } }], span: n.span }], span: n.span };
        props.open = this.eventAction(call, scope, n.span, 'click', key + ':link');
      } else bad('relative references are not allowed (they would resolve against the host origin); use #id, https://, mailto: or tel:');
    }
    if (n.args.some((a) => a.name && a.name.includes('.') && Object.hasOwn(this.bps(), a.name.split('.')[0]!))) props.responsive = true;   // the author drives the layout: renderer defaults must not override it
    // Universal props leave `props`: motion and visibility travel as `deco`, handlers as `events`, typed style properties go through the cascade.
    let deco: Deco | undefined;
    let events: Record<string, EventHandler> | undefined;
    let inline: Record<string, unknown> | undefined;
    let styleRef: unknown;
    const reactiveOk = this.cx.styling.get().allowReactiveStyles !== false;
    for (const [name, e] of exprs) {
      const u = ix.universal.get(name);
      if (!u || ix.byName.get(name) !== u) continue;                    // a component's own prop of the same name wins
      if (name === 'style' || name === 'variant' || isStyleProp(name)) {
        if (!reactiveOk && !this.staticExpr(e, scope)) { this.diags.push({ severity: 'warning', code: 'reactive-style-denied', message: `"${name}" depends on state; the host only allows static styles`, span: e.span, phase: 'runtime' }); continue; }
        const v = this.bare(e, scope);
        if (name === 'style') { styleRef = v; (inlineSpans ??= new Map()).set('style', e.span); } else if (name === 'variant') { variantRef = v; (inlineSpans ??= new Map()).set('variant', e.span); } else { (inline ??= {})[name] = v; (inlineSpans ??= new Map()).set(name, e.span); }
        continue;
      }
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
    // a @list written with @listitem children is a node body too; a @table written with components (@thead/@tbody/@tr/@td…) is a node body; a text table (`a | b`) stays a data body
    const hasEl = (ns: Node[]): boolean => ns.some((c) => c.type === 'Element' || (c.type === 'For' && hasEl(c.children)) || (c.type === 'If' && c.branches.some((b) => hasEl(b.children))));   // also through @for / @if: `@list { @for … { @listitem(x) } }` is a node body (it used to render empty, silently)
    const richTable = (n.name === 'table' || n.name === 'list') && hasEl(kidNodes);
    const isData = !richTable && (body === 'pairs' || body === 'rows' || body === 'lines' || body === 'config');
    const structural = body === 'nodes' ? kidNodes : isData ? [] : body === 'sheet' ? kidNodes.filter((c) => c.type === 'Element') : kidNodes.filter((c) => c.type !== 'Markdown');
    const locks = n.name === 'form' && props.disabled === true;
    if (locks) this.lock++;
    const scoped = n.name === 'scope' ? this.scopeTheme(props.theme) : undefined;
    if (n.name === 'scope') this.themeStack.push(scoped);
    if (n.name === 'theme') this.inTheme++;
    let children: RNode[];
    try { children = this.nodesOf(structural, scope, key, depth); } finally { if (locks) this.lock--; if (n.name === 'scope') this.themeStack.pop(); if (n.name === 'theme') this.inTheme--; }
    let data: DataBody | undefined;
    if (body === 'sheet') data = { kind: 'config', entries: this.config(this.dataLines(n.children, scope).join('\n'), scope) };
    else if (!richTable && (body === 'pairs' || body === 'rows' || body === 'lines' || body === 'config')) {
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
    if (n.name === 'scope') { const st = scoped ? this.themeNamed(scoped) : undefined; if (st) theme = mergeThemes(theme ?? emptyTheme(), st.tokens); }
    this.styleSpan = n.nameSpan; this.styleArgSpans = inlineSpans;   // style diagnostics point at the value that caused them (or the component name)
    let sx = this.styleFor(spec.name, ix, inline, styleRef, variantRef, builtinVariant, stateArgs);
    // table parts must stay direct children of their table part in the DOM: they take no visual wrapper (so no universal visual props)
    if (TABLE_PARTS.has(spec.name) && (deco || sx)) {
      this.diags.push({ severity: 'warning', code: 'unsupported-prop', message: `@${n.name} does not support visual style properties (they would break the table structure): style the content of its cells instead, e.g. @td { @box(bg=…) { … } }`, span: n.span, phase: 'runtime' });
      deco = undefined; sx = undefined;
    }
    return [{ type: 'element', key, name: n.name, props, children, data, id, theme, deco, events, sx }];
  }

  // ---------------------------------------------------------------- styling (Phase 2.5)
  /** Renders the top-level @page named by `page` (internal navigation: nothing outside the document is touched). */
  private outlet(n: ElementNode, scope: Scope | null, key: string, depth: number): RNode[] {
    const arg = (name: string, i: number) => { const a = n.args.find((x) => x.name === name) ?? n.args.filter((x) => !x.name)[i]; return a ? this.bare(a.value, scope) : undefined; };
    const want = arg('page', 0), fb = arg('fallback', 99), home = arg('home', 99);
    // @outlet draws nothing of its own (it IS the chosen page's content): universal properties written on it used to vanish without a word; `home` (the default page) is the last resort of the chain page → fallback → home.
    const oSpec = this.cx.registry.get('outlet');
    for (const a of n.args) {
      if (!a.name || a.name === 'id') continue;
      const p = oSpec ? findProp(oSpec, a.name.replace(/^[A-Za-z]+\./, '')) : undefined;
      if (p?.universal) this.diags.push({ severity: 'warning', code: 'unsupported-prop', message: `@outlet draws nothing of its own, so "${a.name}" has no effect: put it on the content of the @page`, span: a.span, phase: 'runtime' });
    }
    const pages = new Map<string, ElementNode>();
    for (const c of this.doc.children) if (c.type === 'Element' && c.name === 'page') { const nm = this.nameArg(c.args[0]?.value); if (nm && !pages.has(nm)) pages.set(nm, c); }
    const name = [want, fb, home].find((c): c is string => typeof c === 'string' && pages.has(c));
    if (!name) { this.diags.push({ severity: 'warning', code: 'unknown-page', message: `@outlet: there is no page "${String(want).slice(0, 30)}"`, span: n.span, phase: 'runtime' }); return [{ type: 'element', key, name: 'outlet', props: { page: null }, children: [] }]; }
    const kids = this.nodesOf(pages.get(name)!.children, scope, `${key}~p${name}`, depth + 1);
    return [{ type: 'element', key, name: 'outlet', props: { page: name }, children: kids }];
  }
  /** Name written as an argument: `button`, `button.neon`, `"x"` are names, never evaluated (so `@variant(button.neon)` needs no state called button). */
  private staticTruthy(x: Expr): boolean { return x.type === 'Literal' ? !!x.value : x.type === 'Identifier' && x.name === 'true'; }
  /**
   * Responsive arguments: `md.cols=2` replaces `cols` while the surface is at most `BREAKPOINTS.md` px wide (smaller breakpoints win). The width is read
   * through the expression environment, so the dependency is tracked and a surface resize re-resolves only what depends on it. Unmeasured surface: base values.
   */
  /** Built-in breakpoints plus the theme's own (`breakpoint.compact: 480`, ≤ 8 custom ones), from host design system / surface theme / document theme. */
  private bps(): Record<string, number> {
    const out: Record<string, number> = { ...BREAKPOINTS }; let n = 0;
    for (const [, t] of this.sources()) for (const k of Object.keys(t.tokens.base)) {
      const m = /^breakpoint\.([A-Za-z][A-Za-z0-9]*)$/.exec(k), v = Number(t.tokens.base[k]);
      if (m && Number.isFinite(v) && v > 0 && v <= 8000 && !Object.hasOwn(BREAKPOINTS, m[1]!) && (Object.hasOwn(out, m[1]!) || n++ < 8)) out[m[1]!] = v;
    }
    return out;
  }
  private responsiveArgs(n: ElementNode, scope: Scope | null): Arg[] {
    if (!n.args.some((a) => a.name && a.name.includes('.'))) return n.args;
    const w = this.safeEval({ type: 'Member', object: { type: 'Identifier', name: 'surface', span: n.span }, property: 'width', optional: false, span: n.span } as Expr, scope);
    const width = typeof w === 'number' ? w : null;
    const base = n.args.filter((a) => !a.name || !a.name.includes('.') || isVisualState(a.name.slice(0, a.name.indexOf('.'))));   // state overrides (`hover.bg`) are not breakpoints: they pass through
    if (width === null) return base;
    const B = this.bps(), bp = (a: Arg) => /^([A-Za-z][A-Za-z0-9]*)\./.exec(a.name!)![1]!;
    for (const a of n.args) { const pre = a.name?.split('.')[0]; if (pre && a.name!.includes('.') && !Object.hasOwn(B, pre) && !isVisualState(pre)) this.diags.push({ severity: 'warning', code: 'unknown-breakpoint', message: `"${pre}" is not a breakpoint (built-in: ${Object.keys(BREAKPOINTS).join(', ')}; themes add more with breakpoint.${pre}: px)`, span: a.span, phase: 'runtime' }); }
    const active = n.args.filter((a) => { const m = a.name ? /^([A-Za-z][A-Za-z0-9]*)\.(.+)$/.exec(a.name) : null; return m && Object.hasOwn(B, m[1]!) && width <= B[m[1]!]!; })
      .sort((x, y) => B[bp(y)]! - B[bp(x)]!);   // widest first, so the smallest matching breakpoint is applied last
    const out = base.slice();
    for (const a of active) {
      const prop = a.name!.replace(/^[A-Za-z]+\./, '');
      const at = out.findIndex((b) => b.name === prop);
      const repl: Arg = { ...a, name: prop };
      if (at >= 0) out[at] = repl; else out.push(repl);
    }
    return out;
  }

  private nameArg(x: Expr | undefined): string | undefined {
    if (!x) return undefined;
    if (x.type === 'Literal') return typeof x.value === 'string' ? x.value : undefined;
    const parts: string[] = [];
    let c: Expr = x;
    while (c.type === 'Member') { parts.unshift(c.property); c = c.object; }
    if (c.type === 'Identifier') { parts.unshift(c.name); return parts.join('.'); }
    return undefined;
  }
  /** A literal, or a list / negation of literals / bare names that are not state: nothing that can change by itself. */
  private staticExpr(x: Expr, scope: Scope | null): boolean {
    switch (x.type) {
      case 'Literal': return true;
      case 'Identifier': { try { return !lookup(this.env(scope), x.name).found; } catch { return false; } }
      case 'Array': return x.items.every((i) => this.staticExpr(i, scope));
      case 'Unary': return this.staticExpr(x.arg, scope);
      default: return false;
    }
  }
  /** A named theme of the document, or (only when the host allows external themes) one from the host's library. */
  private themeNamed(name: string): ThemeDef | undefined {
    if (Object.hasOwn(this.sheet.themes, name)) return this.sheet.themes[name];
    const cfg = this.cx.styling.get();
    return cfg.allowExternalThemes === true && cfg.library && Object.hasOwn(cfg.library, name) ? cfg.library[name] : undefined;
  }
  private scopeTheme(v: unknown): string | undefined {
    if (typeof v !== 'string' || !v) return undefined;
    const cfg = this.cx.styling.get();
    if (cfg.allowDocumentThemes === false) return undefined;
    return this.themeNamed(v) ? v : undefined;
  }
  private styleCtx(): StyleCtx {
    const cfg = this.cx.styling.get();
    return {
      tokenVar: (n) => (this.known.has(n) ? tokenVarName(n) : Object.hasOwn(BUILTIN_TOKEN_VARS, n) ? BUILTIN_TOKEN_VARS[n] : undefined),
      fonts: cfg.fonts?.length ? new Set(cfg.fonts) : undefined, protectedProps: cfg.protectedProps?.length ? new Set(cfg.protectedProps) : undefined,
      warn: (code, message, hint) => { this.styleDiag(code, message, hint); },
    };
  }
  private useThemeSpan: Span | undefined;
  private styleSpan: Span = { start: { line: 1, col: 1 }, end: { line: 1, col: 1 } };
  private styleArgSpans: Map<string, Span> | undefined;
  private styleDiag(code: string, message: string, hint?: string) { if (this.diags.length < 600) this.diags.push({ severity: code === 'protected-style' || code === 'state-unsupported' ? 'info' : 'warning', code, message, span: this.styleArgSpans?.get(/^([A-Za-z]+):/.exec(message)?.[1] ?? (code === 'unknown-variant' ? 'variant' : code === 'unknown-style' ? 'style' : '')) ?? this.styleSpan, phase: 'runtime', ...(hint ? { hint } : {}) }); }

  private badNote = false;
  private badTheme(which: string) { if (!this.badNote) { this.badNote = true; this.diags.push({ severity: 'warning', code: 'invalid-host-theme', message: `The host's ${which} is not a valid theme and was ignored`, phase: 'runtime' } as Diagnostic); } }
  private sources(): [string, ThemeDef][] {
    const cfg = this.cx.styling.get();
    const out: [string, ThemeDef][] = [];
    // A malformed host-supplied theme (not a ThemeDef) must never crash the cascade: it is ignored and reported once.
    const ok = (t: unknown): t is ThemeDef => !!t && typeof t === 'object' && !!(t as ThemeDef).components && !!(t as ThemeDef).styles && !!(t as ThemeDef).variants && !!(t as ThemeDef).tokens;
    if (cfg.designSystem) { if (ok(cfg.designSystem)) out.push(['host design system', cfg.designSystem]); else this.badTheme('designSystem'); }
    if (cfg.surfaceTheme) { if (ok(cfg.surfaceTheme)) out.push(['surface theme', cfg.surfaceTheme]); else this.badTheme('surfaceTheme'); }
    if (cfg.allowDocumentThemes !== false) {
      out.push(['document theme', this.sheet.base]);
      const act = this.themeStack.at(-1) ?? this.sheet.active;
      const at = act ? this.themeNamed(act) : undefined;
      if (at) out.push(['document theme', at]);
    }
    return out;
  }
  /** `extends` is a DAG walk with a visited set and a hard cap on layers per element: a diamond/fan-out of definitions cannot multiply work (was 4^6 pushes per element). */
  private pushDef(layers: Layer[], origin: string, d: StyleDef | undefined, src: [string, ThemeDef][], depth = 0, seen: Set<StyleDef> = new Set()) {
    if (!d || depth > 6 || seen.has(d)) return;
    if (layers.length >= MAX_STYLE_LAYERS) { if (!this.layerNote) { this.layerNote = true; this.diags.push({ severity: 'warning', code: 'limit-style-layers', message: `More than ${MAX_STYLE_LAYERS} style layers apply to one element; the rest are ignored`, phase: 'runtime' } as never); } return; }
    seen.add(d);
    for (const ex of d.extends ?? []) for (const [, t] of src) this.pushDef(layers, origin, t.styles[ex], src, depth + 1, seen);
    layers.push({ origin, props: d.props, states: d.states });
  }
  private layerNote = false;
  /** Introspection (R17): reactive dependencies (state / computed names read while resolving the node, children included) and budget consumed by the node's last resolution (interpreter steps, nodes). Undefined when the node is not cached (e.g. inside slot content). */
  nodeInfo(key: string): { deps: string[]; steps: number; nodes: number } | undefined {
    const e = this.cache.get(key); if (!e) return undefined;
    return { deps: [...e.deps.keys()].sort(), steps: e.steps ?? 0, nodes: e.count };
  }
  /** The cascade for one element. Returns undefined when nothing styles it (the common case costs two property reads). */
  private styleFor(comp: string, ix: ReturnType<typeof propIndex>, inline: Record<string, unknown> | undefined, styleRef: unknown, variantRef: unknown, builtinVariant?: string, stateArgs?: Partial<Record<VisualState, Record<string, unknown>>>): Sx | undefined {
    const cfg = this.cx.styling.get();
    const src = this.sources();
    if (!inline && !stateArgs && styleRef === undefined && variantRef === undefined && builtinVariant === undefined && !src.some(([, t]) => t.components[comp])) return undefined;
    const layers: Layer[] = [];
    let used = false;
    for (const [o, t] of src) if (t.components[comp]) { this.pushDef(layers, o, t.components[comp], src); used = o === 'document theme' || used; }
    if (typeof variantRef === 'string' && cfg.allowComponentVariants !== false) {
      const key = `${comp}.${variantRef}`;
      let found = false;
      for (const [o, t] of src) if (Object.hasOwn(t.variants, key)) { this.pushDef(layers, `variant (${o})`, t.variants[key], src); found = true; used = true; }
      if (!found) { const names = new Set<string>(); for (const [, t] of src) for (const k of Object.keys(t.variants)) if (k.startsWith(comp + '.')) names.add(k.slice(comp.length + 1)); const bv = (((this.cx.registry.get(comp) && findProp(this.cx.registry.get(comp)!, 'variant')) || undefined)?.values ?? []) as string[]; for (const b of bv) names.add(b); const m = nearest(String(variantRef), names); this.styleDiag('unknown-variant', `@${comp} has no variant "${String(variantRef).slice(0, 30)}"`, m ? `Did you mean "${m}"?` : names.size ? `Variants: ${[...names].join(', ')}` : `Declare it with @variant(${comp}.${String(variantRef).slice(0, 20)}) { … }`); }
    } else if (variantRef !== undefined && cfg.allowComponentVariants === false) this.styleDiag('variants-denied', 'component variants are not allowed here');
    if (builtinVariant !== undefined && cfg.allowComponentVariants !== false) {
      // same lookup as a custom variant, but no diagnostic when the theme does not restyle it (built-in variants need no declaration)
      const key = `${comp}.${builtinVariant}`;
      for (const [o, t] of src) if (Object.hasOwn(t.variants, key)) { this.pushDef(layers, `variant (${o})`, t.variants[key], src); used = true; }
    }
    if (typeof styleRef === 'string') {
      for (const nm of styleRef.split(/\s+/).filter(Boolean).slice(0, 8)) {
        let found = false;
        for (const [o, t] of src) if (Object.hasOwn(t.styles, nm)) { this.pushDef(layers, `named style (${o})`, t.styles[nm], src); found = true; used = true; }
        if (!found) { const names = new Set<string>(); for (const [, t] of src) for (const k of Object.keys(t.styles)) names.add(k); const compStyle = src.some(([, t]) => Object.hasOwn(t.components, nm)); const m = nearest(nm, names); const hint = compStyle ? `"@style(${nm})" styles the @${nm} component automatically (component names are not named styles); rename it (e.g. @style(${nm}Panel)) to apply via style=...` : m ? `Did you mean "${m}"?` : names.size ? `Declared styles: ${[...names].slice(0, 8).join(', ')} (quote style="..." if a variable or parameter shares the name)` : `Declare it with @style(${nm.slice(0, 20)}) { … } inside @theme`; this.styleDiag('unknown-style', `Unknown style "${nm.slice(0, 30)}"`, hint); }
      }
    }
    if (used) this.cx.store.note(this.sheetDeps);
    if (inline || stateArgs) layers.push({ origin: 'component properties', props: inline, states: stateArgs });
    return cascade(layers, this.styleCtx(), { trace: cfg.trace, supported: supportedStates(this.cx.registry.get(comp)!) });
  }

  /** Collects the document's own `@theme` / `@style` / `@variant` / `@useTheme` declarations (top level). Cached; depends on whatever state they read. */
  private prepareSheet() {
    const cfg = this.cx.styling.get();
    const store = this.cx.store, ver = this.cx.styling.version();
    if (ver !== this.stylingVer) { this.cache.clear(); this.sheetKey = undefined; this.stylingVer = ver; }
    const k = this.sheetKey;
    if (!(k && k.doc === this.doc && k.decl === store.declVersion && k.ver === ver && store.depsValid(this.sheetDeps))) {
      const { result, deps } = store.track(() => this.collectSheet(cfg));
      this.sheet = result; this.sheetDeps = deps; this.sheetKey = { doc: this.doc, decl: store.declVersion, ver };
      this.known = new Set<string>();
      const add = (t: ThemeDef | undefined) => { if (t) for (const m of [t.tokens.base, t.tokens.light, t.tokens.dark]) for (const n of Object.keys(m)) if (n.includes('.')) this.known.add(n); };
      add(cfg.designSystem); add(cfg.surfaceTheme); add(result.base); for (const t of Object.values(result.themes)) add(t);
    }
    for (const d of this.sheetDiags) this.diags.push(d);
  }
  private sheetDiags: Diagnostic[] = [];
  private defCount = 0;
  private collectSheet(cfg: StylingConfig): DocSheet {
    const sheet: DocSheet = { base: emptyThemeDef(), themes: {} };
    this.sheetDiags = []; this.defCount = 0; this.layerNote = false;
    const d0 = this.diags; this.diags = this.sheetDiags;
    const allowDoc = cfg.allowDocumentThemes !== false;
    try {
      for (const n of this.doc.children) {
        if (n.type !== 'Element') continue;
        if (!['theme', 'style', 'variant', 'useTheme'].includes(n.name)) continue;
        if (!allowDoc) { this.diags.push({ severity: 'info', code: 'document-themes-denied', message: `@${n.name} ignored: the host does not allow document themes`, span: n.nameSpan, phase: 'runtime' }); continue; }
        if (n.name === 'useTheme') { const a = n.args[0]; if (a) { const v = this.bare(a.value, null); if (typeof v === 'string') { sheet.active = v; this.useThemeSpan = a.value.span; } } continue; }
        if (n.name === 'style' || n.name === 'variant') { this.defineStyle(n, sheet.base); continue; }
        const name = this.nameArg(n.args.find((a) => !a.name || a.name === 'name')?.value);
        const target = name ? (sheet.themes[name] ??= emptyThemeDef(name)) : sheet.base;
        if (name && Object.keys(sheet.themes).length > 20) { this.diags.push({ severity: 'warning', code: 'limit-themes', message: 'At most 20 named themes per document', span: n.span, phase: 'runtime' }); continue; }
        // tokens: named themes here; the base theme's tokens (and light/dark scheme tokens) also flow through the classic path
        target.tokens = mergeThemes(target.tokens, this.tokensOfNode(n, !name || name === 'light' || name === 'dark'));
        for (const c of n.children) if (c.type === 'Element' && (c.name === 'style' || c.name === 'variant')) this.defineStyle(c, target);
      }
      // @theme(a, extends="b"): start from another theme of this document (or the host library, when allowed)
      for (const n of this.doc.children) {
        if (n.type !== 'Element' || n.name !== 'theme') continue;
        const nm = this.nameArg(n.args.find((a) => !a.name || a.name === 'name')?.value), ex = n.args.find((a) => a.name === 'extends');
        const exn = ex ? this.bare(ex.value, null) : undefined;
        if (!nm || typeof exn !== 'string' || nm === exn) continue;
        const parent = Object.hasOwn(sheet.themes, exn) ? sheet.themes[exn] : cfg.allowExternalThemes === true && cfg.library && Object.hasOwn(cfg.library, exn) ? cfg.library[exn] : undefined;
        const me = sheet.themes[nm];
        if (!parent || !me) { this.diags.push({ severity: 'warning', code: 'unknown-theme', message: `@theme(${nm}): cannot extend "${exn.slice(0, 30)}"`, span: n.span, phase: 'runtime' }); continue; }
        sheet.themes[nm] = { name: nm, tokens: mergeThemes(parent.tokens, me.tokens), components: { ...parent.components, ...me.components }, styles: { ...parent.styles, ...me.styles }, variants: { ...parent.variants, ...me.variants } };
      }
    } finally { this.diags = d0; }
    return sheet;
  }
  private tokensOfNode(n: ElementNode, quiet: boolean): ThemeSet {
    const props: Record<string, unknown> = {};
    for (const a of n.args) { if (!a.name || a.name === 'name') continue; props[a.name] = this.bare(a.value, null); }
    const nm = this.nameArg(n.args.find((a) => !a.name || a.name === 'name')?.value);
    const entries = this.config(this.dataLines(n.children, null).join('\n'), null);
    return this.themeOf(props, { kind: 'config', entries }, n, quiet);
  }
  private defineStyle(n: ElementNode, into: ThemeDef) {
    const cfg = this.cx.styling.get();
    const name = this.nameArg(n.args.find((a) => !a.name || a.name === 'name')?.value);
    if (!name) { this.diags.push({ severity: 'warning', code: 'style-name', message: `@${n.name} needs a name`, span: n.nameSpan, phase: 'runtime' }); return; }
    if (n.name === 'variant' && cfg.allowComponentVariants === false) { this.diags.push({ severity: 'info', code: 'variants-denied', message: 'component variants are not allowed here', span: n.nameSpan, phase: 'runtime' }); return; }
    const body = (x: ElementNode) => this.styleValues(x, cfg.allowReactiveStyles !== false);
    const states: StyleDef['states'] = {};
    for (const c of n.children) if (c.type === 'Element' && isVisualState(c.name)) states[c.name] = body(c);
    const ext = n.args.find((a) => a.name === 'extends'); const exv = ext ? this.bare(ext.value, null) : undefined;
    const sd: StyleDef = { props: body(n), states, extends: typeof exv === 'string' ? exv.split(/\s+/).filter(Boolean).slice(0, 4) : undefined };
    const bucket = n.name === 'variant' ? into.variants : this.cx.registry.get(name) ? into.components : into.styles;
    if (++this.defCount > MAX_STYLE_DEFS) { if (this.defCount === MAX_STYLE_DEFS + 1) this.diags.push({ severity: 'warning', code: 'limit-style-defs', message: `At most ${MAX_STYLE_DEFS} style/variant definitions per document`, span: n.span, phase: 'runtime' }); return; }
    if (Object.keys(bucket).length < 200) bucket[name] = sd; else this.diags.push({ severity: 'warning', code: 'limit-styles', message: 'Too many style definitions', span: n.span, phase: 'runtime' });
  }
  private styleValues(n: ElementNode, reactive: boolean): Record<string, unknown> {
    const text = this.dataLines(n.children, null).join('\n');
    if (!reactive) {
      const keep: string[] = [];
      for (const line of text.split('\n')) { const i = line.indexOf(':'); if (i <= 0) continue; try { if (this.staticExpr(parseExpression(line.slice(i + 1).trim()), null)) keep.push(line); else this.diags.push({ severity: 'warning', code: 'reactive-style-denied', message: `"${line.slice(0, i).trim()}" depends on state; the host only allows static styles`, span: n.span, phase: 'runtime' }); } catch { /* unparsable: dropped */ } }
      return this.config(keep.join('\n'), null);
    }
    return this.config(text, null);
  }
  /** Design tokens of the whole view: host design system < surface theme < document base theme < active named theme (host-protected tokens cannot be set by documents). */
  private finalTheme(docBase: ThemeSet): ThemeSet {
    const cfg = this.cx.styling.get();
    let t = emptyTheme();
    if (cfg.designSystem) t = mergeThemes(t, cfg.designSystem.tokens);
    if (cfg.surfaceTheme) t = mergeThemes(t, cfg.surfaceTheme.tokens);
    if (cfg.allowDocumentThemes !== false) {
      t = mergeThemes(t, docBase);
      const act = this.sheet.active;
      const found = act ? this.themeNamed(act) : undefined;
      if (act && !found) this.diags.push({ severity: 'warning', code: 'unknown-theme', message: `@useTheme: there is no theme "${act.slice(0, 30)}"`, span: this.useThemeSpan ?? this.styleSpan, phase: 'runtime', hint: ((m) => (m ? `Did you mean "${m}"?` : 'Declare it with @theme(name) { … } in this document, or check the name the host registered'))(nearest(act, Object.keys(this.sheet.themes))) });
      if (act && found) { const at = found.tokens; t = mergeThemes(t, at); if (!at.mode && (act === 'light' || act === 'dark')) t.mode = act; }
    }
    return t;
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

  private themeOf(props: Record<string, unknown>, data: DataBody | undefined, n: ElementNode, quiet = false): ThemeSet {
    const t = emptyTheme();
    const cfg = this.cx.styling.get();
    const warn = (code: string, message: string, hint?: string) => { if (!quiet) this.diags.push({ severity: 'warning', code, message, span: n.span, phase: 'runtime', ...(hint ? { hint } : {}) }); };
    if (cfg.allowDocumentThemes === false) { if (!quiet) this.diags.push({ severity: 'info', code: 'document-themes-denied', message: '@theme ignored: the host does not allow document themes', span: n.span, phase: 'runtime' }); return t; }
    const sch = props.scheme ?? props.name;
    const scheme = sch === 'dark' ? 'dark' : sch === 'light' ? 'light' : 'base';
    const raw: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(props)) if (k !== 'scheme' && k !== 'id' && k !== 'name' && v !== undefined) raw[k] = v;
    if (data?.kind === 'config') Object.assign(raw, data.entries);
    if (Object.keys(raw).length > 200) { warn('limit-tokens', 'At most 200 tokens per @theme'); for (const k of Object.keys(raw).slice(200)) delete raw[k]; }
    const prot = cfg.protectedTokens?.length ? new Set(cfg.protectedTokens) : undefined;
    const { values, errors } = resolveTokenRefs(raw, (x) => isTokenName(x) && !Object.hasOwn(raw, x));
    for (const e of errors) warn('token-cycle', `@theme: ${e.message}`);
    for (const [k, v] of Object.entries(values)) {
      if (prot?.has(k)) { warn('protected-token', `Token "${k}" is protected by the host and was ignored`); continue; }
      if (!isTokenName(k)) { warn('unknown-token', `Unknown theme token "${k}"`, unknownTokenHint(k)); continue; }
      const r = checkToken(k, v);
      if (!r.ok) { warn('bad-token', `@theme: ${r.error}`, k === 'font' ? 'Write ONE family name, without commas or quotes: font: Georgia (or sans | serif | mono | system)' : `Check the value of "${k}": see the token list in the theme reference`); continue; }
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
    const fills = n.children.filter((k): k is ElementNode => k.type === 'Element' && k.name === 'fill');
    const rest = n.children.filter((k) => !(k.type === 'Element' && k.name === 'fill'));
    const hasKids = n.children.length > 0;
    if (hasKids) this.noCache++;
    const declared = new Set<string>(); const scan = (ns: Node[]) => { for (const k of ns) { if (k.type === 'Element' && k.name === 'slot') { const d = this.nameArg(k.args.find((a) => !a.name || a.name === 'name')?.value); if (d) declared.add(d); } if ('children' in k) scan(k.children as Node[]); if (k.type === 'If') for (const b of k.branches) scan(b.children); } }; scan(c.children);
    const named = new Map<string, RNode[]>(); let lazy: Map<string, { kids: Node[]; scope: Scope | null; key: string; as: string; outer: unknown[] }> | undefined;
    for (const fl of fills) {
      const fname = this.nameArg(fl.args[0]?.value);
      if (!fname) { this.diags.push({ severity: 'error', code: 'bad-fill', message: '@fill needs a slot name: @fill(header)', span: fl.span, phase: 'runtime' }); continue; }
      if (!declared.has(fname)) { this.diags.push({ severity: 'warning', code: 'unknown-slot', message: `${c.name} has no slot named "${fname}" (declared: ${[...declared].join(', ') || 'none'})`, span: fl.span, phase: 'runtime' }); continue; }
      if (named.has(fname)) { this.diags.push({ severity: 'warning', code: 'duplicate-fill', message: `Slot "${fname}" is filled more than once; the first fill is used`, span: fl.span, phase: 'runtime' }); continue; }
      const as = this.nameArg(fl.args.find((a) => a.name === 'as')?.value);
      if (as) { (lazy ??= new Map()).set(fname, { kids: fl.children, scope, key: `${key}~f${fname}`, as, outer: this.slots.slice() }); named.set(fname, []); continue; }   // scoped slot: resolved where the slot is, with its data
      named.set(fname, this.nodesOf(fl.children, scope, `${key}~f${fname}`, depth));
    }
    this.slots.push({ def: rest.length ? this.nodesOf(rest, scope, `${key}~s`, depth) : [], named, declared, comp: c.name, lazy });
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
      case 'scale': return clampN(v, 0, 4);
      case 'rotate': return clampN(v, -3600, 3600);
      case 'skew': return clampN(v, -60, 60);
      case 'dx': case 'dy': return clampN(v, -300, 300);
      case 'transition': case 'delay': return clampN(v, 0, 5000);
      case 'ease': return typeof v === 'string' ? v : undefined;
      case 'origin': return typeof v === 'string' && ORIGINS.has(v) ? v : undefined;
      case 'animate': return typeof v === 'string' && /^[A-Za-z][\w-]{0,39}$/.test(v) ? v : undefined;
      case 'opacity': return Math.min(1, Math.max(0, Number(v)));
      default: return v;
    }
  }

  /** Evaluates an argument; a bare unknown identifier is a string (`color=green`). */
  private bare(x: Expr, scope: Scope | null): unknown {
    if (x.type === 'Identifier') {
      try { if (!lookup(this.env(scope), x.name).found && !GLOBAL_NAMES.has(x.name)) return x.name; } catch (e) { this.warn(e, x.span); return null; }
    }
    if (x.type === 'Member') {            // `color.accent`: a dotted token name, unless its root is a variable
      const nm = this.nameArg(x);
      const root = nm?.split('.')[0];
      if (nm && root && TOKEN_NAME_RE.test(nm) && !lookup(this.env(scope), root).found && !GLOBAL_NAMES.has(root)) return nm;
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
        if (rs?.lookup(root).found) throw new EvalError(`bind target "${root}" is a loop variable or parameter (read-only)`, span, 'readonly', `Declare the parameter as \`${root}: binding\` and pass a @state variable, or bind to a top-level @state`);
        if (!this.cx.store.hasState(root)) throw new EvalError(`bind target "${root}" is not a @state variable`, span, 'not-state', `Declare it at the top level: @state ${root} = ""`);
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
    // Literal-vs-reference rule (ADR-2.7-02): in an `enum` prop a bare identifier that is one of the declared values is ALWAYS that literal, even when a
    // state variable has the same name (`type=email` with `@state email`). Any other identifier is read as a reference to state.
    const literalEnum = p.type === 'enum' && x.type === 'Identifier' && p.values?.includes(x.name);
    if (p.type === 'string' && x.type === 'Identifier' && !p.universal && x.name.length >= 4) {   // an unquoted word that is NOT a variable is shown as text; when it is one typo away from a state, say so (it would otherwise print the typo in silence)
      const near = nearest(x.name, this.cx.store.stateNames());
      if (near && near !== x.name && !lookup(this.env(scope), x.name).found && !GLOBAL_NAMES.has(x.name)) this.diags.push({ severity: 'warning', code: 'bare-word-text', message: `@${comp}: "${x.name}" is not a variable, so it is shown as the literal text "${x.name}"`, span, phase: 'runtime', hint: `Did you mean the state "${near}"? Write ${p.name}=${near} to show its value, or quote the text: ${p.name}="${x.name}"` });
    }
    const raw = literalEnum ? (x as { name: string }).name : p.type === 'string' || p.type === 'color' || p.type === 'enum' || p.type === 'url' ? this.bare(x, scope) : this.safeEval(x, scope);
    const bad = (msg: string, hint?: string) => { this.diags.push({ severity: 'warning', code: 'bad-prop', message: `@${comp}: ${msg}`, span, phase: 'runtime', ...(hint ? { hint } : {}) }); return p.default; };
    if (raw === null || raw === undefined) return p.default;
    switch (p.type) {
      case 'any': return raw;
      case 'string': return typeof raw === 'object' ? show(raw) : sstr(raw);
      case 'number': {
        const v = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
        if (typeof v !== 'number' || !Number.isFinite(v)) return bad(`"${p.name}" expects a number`, `Write a plain number${typeof raw === 'string' ? ` (got "${raw.slice(0, 20)}")` : ''}, e.g. ${p.name}=${p.default ?? 100}`);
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
      case 'boolean': return typeof raw === 'boolean' ? raw : bad(`"${p.name}" expects true or false`, `Write ${p.name}=true or ${p.name}=false (no quotes)`);
      case 'array': {
        if (comp === 'polygon' && p.name === 'points') return this.polygonPoints(raw, bad, span);
        return Array.isArray(raw) ? raw : bad(`"${p.name}" expects a list${p.doc ? ` (${p.doc})` : ''}, not ${typeof raw === 'string' ? 'a string' : typeof raw}`, `Write a list in brackets, e.g. ${p.name}=[a, b]`);
      }
      case 'enum': return p.values!.includes(sstr(raw)) ? sstr(raw) : bad(`"${p.name}" must be one of ${p.values!.join(', ')}`, ((m) => (m ? `Did you mean "${m}"?` : altEnumProp(this.cx.registry.get(comp), p.name, sstr(raw))))(nearest(sstr(raw), p.values!)));
      case 'color': {
        if (typeof raw === 'object' && (raw as { type?: string }).type === 'gradient') return raw;
        return sanitizeColor(raw) ?? bad(`"${sstr(raw)}" is not a valid color`, 'Use a palette name (green), a quoted hex ("#4f46e5") or a gradient');
      }
      case 'url': {
        const r = checkUrl(sstr(raw), p.name === 'href' ? 'link' : 'media', this.cx.policy);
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
const TABLE_PARTS = new Set(['thead', 'tbody', 'tfoot', 'tr', 'th', 'td']);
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
