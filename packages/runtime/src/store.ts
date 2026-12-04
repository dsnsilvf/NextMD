import type { Diagnostic, Document, Expr, Span } from '@nextmd/core';
import { BLOCKED_KEYS } from '@nextmd/core';
import { Budget, evaluate, EvalError, type Env, type Host, type Limits, type Lookup } from './evaluate';

export type Listener = () => void;
export type Deps = Map<string, number>;
export type Concurrency = 'drop' | 'replace' | 'parallel' | 'queue';
export interface EmitOptions { policy?: Concurrency; timeout?: number }
export interface EmitRequest { name: string; payload: unknown; into: string | null; span: Span; opts?: EmitOptions }

/** Stable fingerprint of an expression (ignores source positions). */
export const exprKey = (e: Expr): string => JSON.stringify(e, (k, v) => (k === 'span' ? undefined : v));

interface CEntry { deps: Deps; decl: number; value: unknown; error?: EvalError }

/** Reactive store: versioned state variables, dependency-tracked computed values. */
export class Store implements Host {
  private state = new Map<string, unknown>();
  private initKeys = new Map<string, string>();
  private computed = new Map<string, Expr>();
  private versions = new Map<string, number>();
  private cache = new Map<string, CEntry>();
  private resolving = new Set<string>();
  private listeners = new Set<Listener>();
  private trackers: Deps[] = [];
  /** Bumped when the set of declarations changes (cached results that saw an unknown name become invalid). */
  declVersion = 0;
  version = 0;
  diagnostics: Diagnostic[] = [];
  onEmit: (r: EmitRequest) => void = () => undefined;
  stateAllowed = true;

  constructor(doc: Document, private limits: Limits, preserve?: ReadonlyMap<string, { key: string; value: unknown }>) {
    this.sync(doc, preserve);
  }

  /** (Re)declares state/computed from a document. Existing values survive when the declaration is unchanged. */
  sync(doc: Document, preserve?: ReadonlyMap<string, { key: string; value: unknown }>): void {
    this.diagnostics = [];
    this.computed = new Map();
    for (const n of doc.children) if (n.type === 'Computed' && !this.computed.has(n.name)) this.computed.set(n.name, n.expr);
    const seen = new Set<string>();
    const prevKeys = this.initKeys, prevState = this.state;
    this.initKeys = new Map(); this.state = new Map();
    let changed = this.computed.size !== 0;
    for (const n of doc.children) {
      if (n.type !== 'State' || seen.has(n.name)) continue;
      seen.add(n.name);
      if (!this.stateAllowed) { this.diagnostics.push({ severity: 'warning', code: 'capability-denied', message: 'Reactive state is not supported by this client; @state ignored', span: n.span, phase: 'runtime' }); continue; }
      const key = exprKey(n.init);
      this.initKeys.set(n.name, key);
      const kept = preserve?.get(n.name);
      if (prevKeys.get(n.name) === key && prevState.has(n.name)) { this.state.set(n.name, prevState.get(n.name)); continue; }
      changed = true;
      if (kept && kept.key === key) { this.state.set(n.name, kept.value); this.bump(n.name); continue; }
      this.state.set(n.name, null);
      try { this.state.set(n.name, evaluate(n.init, this.env())); } catch (e) { this.report(e, n.span); }
      this.bump(n.name);
    }
    for (const k of prevState.keys()) if (!seen.has(k)) { changed = true; this.bump(k); }
    if (changed) { this.declVersion++; this.version++; }
  }

  private bump(name: string) { this.versions.set(name, (this.versions.get(name) ?? 0) + 1); }
  private env(): Env { return { scope: null, host: this, budget: new Budget(this.limits.maxSteps), limits: this.limits }; }
  private report(e: unknown, span: Span) {
    if (e instanceof EvalError) this.diagnostics.push({ severity: 'error', code: e.code, message: e.message, span: e.span ?? span, phase: 'runtime' });
    else throw e;
  }

  /** Read-only values provided by the host (e.g. `surface`). A document's own @state / @computed of the same name takes precedence. */
  private hostVars = new Map<string, unknown>();
  setHostVar(name: string, value: unknown): void {
    if (this.hostVars.has(name) && JSON.stringify(this.hostVars.get(name)) === JSON.stringify(value)) return;
    this.hostVars.set(name, value);
    this.versions.set(name, (this.versions.get(name) ?? 0) + 1);
    this.version++;
    if (this.batching > 0) this.dirty = true; else this.listeners.forEach((l) => l());
  }
  hasState(name: string) { return this.state.has(name); }
  stateNames() { return [...this.state.keys()]; }
  computedNames() { return [...this.computed.keys()]; }
  emit(name: string, payload: unknown, into: string | null, span: Span, opts?: EmitOptions) { this.onEmit({ name, payload, into, span, opts }); }

  /** Runs `fn` collecting every state variable it reads (directly or through computed values) with its version. */
  track<T>(fn: () => T): { result: T; deps: Deps } {
    const deps: Deps = new Map();
    this.trackers.push(deps);
    try { return { result: fn(), deps }; } finally { this.trackers.pop(); }
  }
  depsValid(deps: Deps): boolean {
    for (const [k, v] of deps) if ((this.versions.get(k) ?? 0) !== v) return false;
    return true;
  }
  /** Records dependencies read by something served from a cache, so every enclosing tracker still depends on them. */
  note(deps: Deps) { for (const t of this.trackers) for (const [k, v] of deps) t.set(k, v); }

  lookupVar(name: string): Lookup {
    if (this.state.has(name)) {
      if (this.trackers.length) this.note(new Map([[name, this.versions.get(name) ?? 0]]));
      return { found: true, value: this.state.get(name) };
    }
    const expr = this.computed.get(name);
    if (!expr) {
      if (this.hostVars.has(name)) { if (this.trackers.length) this.note(new Map([[name, this.versions.get(name) ?? 0]])); return { found: true, value: this.hostVars.get(name) }; }
      return { found: false };
    }
    const c = this.cache.get(name);
    if (c && c.decl === this.declVersion && this.depsValid(c.deps)) { this.note(c.deps); if (c.error) throw c.error; return { found: true, value: c.value }; }
    if (this.resolving.has(name)) throw new EvalError(`Circular reference: "${name}" depends on itself`, expr.span, 'circular');
    this.resolving.add(name);
    const deps: Deps = new Map();
    this.trackers.push(deps);
    try {
      const value = evaluate(expr, this.env());
      this.cache.set(name, { deps, decl: this.declVersion, value });
      return { found: true, value };
    } catch (e) {
      if (e instanceof EvalError) this.cache.set(name, { deps, decl: this.declVersion, value: null, error: e });
      throw e;
    } finally { this.trackers.pop(); this.resolving.delete(name); this.note(deps); }
  }

  assign(root: string, path: (string | number)[], value: unknown): void {
    if (!path.length) {
      if (Object.is(this.state.get(root), value)) return;
      this.state.set(root, value);
    } else this.state.set(root, setIn(this.state.get(root), path, value, this.limits));
    this.bump(root);
    this.version++;
    if (this.batching > 0) this.dirty = true; else this.listeners.forEach((l) => l());
  }
  private batching = 0;
  private dirty = false;
  /** Runs `fn` (e.g. a multi-step action) and notifies subscribers ONCE afterwards instead of once per assignment. State is still written step by step. */
  batch<T>(fn: () => T): T {
    this.batching++;
    try { return fn(); } finally {
      if (--this.batching === 0 && this.dirty) { this.dirty = false; this.listeners.forEach((l) => l()); }
    }
  }
  set(path: string, value: unknown) { if (!this.state.has(path)) throw new Error(`Unknown state "${path}"`); this.assign(path, [], value); }

  subscribe(l: Listener): () => void { this.listeners.add(l); return () => this.listeners.delete(l); }
  notify() { this.listeners.forEach((l) => l()); }
  dispose() { this.listeners.clear(); this.cache.clear(); }

  snapshot(): { state: Record<string, unknown>; computed: Record<string, unknown> } {
    const computed: Record<string, unknown> = {};
    for (const name of this.computed.keys()) {
      try { const r = this.lookupVar(name); computed[name] = r.found ? r.value : null; } catch (e) { computed[name] = `⚠ ${(e as Error).message}`; }
    }
    return { state: Object.fromEntries(this.state), computed };
  }
  exportForPreserve(): Map<string, { key: string; value: unknown }> {
    return new Map([...this.state].map(([k, v]) => [k, { key: this.initKeys.get(k) ?? '', value: v }]));
  }
}

function setIn(cur: unknown, path: (string | number)[], value: unknown, limits: Limits): unknown {
  const [head, ...rest] = path as [string | number, ...(string | number)[]];
  if (typeof head === 'string' && BLOCKED_KEYS.has(head)) throw new EvalError(`Assignment to "${head}" is not allowed`, undefined, 'blocked-key');
  const next = (child: unknown) => (rest.length ? setIn(child, rest, value, limits) : value);
  if (Array.isArray(cur)) {
    const i = Number(head);
    if (!Number.isInteger(i) || i < 0 || i >= limits.maxArrayLength) throw new EvalError(`Invalid list index ${String(head)}`, undefined, 'bad-index');
    const copy = cur.slice(); copy[i] = next(cur[i]); return copy;
  }
  if (cur !== null && typeof cur === 'object') {
    return { ...(cur as Record<string, unknown>), [head]: next(Object.hasOwn(cur, head) ? (cur as Record<string, unknown>)[head as string] : undefined) };
  }
  throw new EvalError(`Cannot set "${String(head)}" on ${cur === null ? 'null' : typeof cur}`, undefined, 'type-error');
}
