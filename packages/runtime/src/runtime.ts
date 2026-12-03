import type { Capabilities, CapabilityInput, Diagnostic, Document, Gate, GateEvent, Origin, Registry, ResourcePolicy, RNode, ThemeSet } from '@nextmd/core';
import { DEFAULT_POLICY, OPEN_GATE, rawUiEvent, resolveCapabilities } from '@nextmd/core';
import { parse, type ParseOptions } from '@nextmd/parser';
import { DEFAULT_LIMITS, type Limits } from './evaluate';
import { Dispatcher, type DispatchLimits } from './dispatcher';
import type { PermissionDenied } from './guard';
import { link } from './link';
import { Resolver, type ResolveResult } from './resolve';
import { ResourceManager, type ResourceLimits, type ResourceResolver } from './resources';
import { Store, type Concurrency, type EmitRequest, type Listener } from './store';
import { validate } from './validate';

const GESTURE_WINDOW_MS = 100;
const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
export interface RuntimeOptions {
  limits?: Partial<Limits>;
  resources?: Partial<ResourcePolicy>;
  resolvers?: Record<string, ResourceResolver>;
  /** Concurrency, timeout, cache and size limits for resource resolution. */
  resourceLimits?: Partial<ResourceLimits>;
  capabilities?: CapabilityInput;
  /** Carry over state values from a previous runtime when the declaration is unchanged. */
  preserve?: Runtime;
  /** Receives external actions (`emit`) requested by user interaction. Never called while rendering. */
  onEmit?: (e: EmitEvent) => void;
  /** Called when a pending request is abandoned (replaced, cancelled or timed out) so the host can abort the work. */
  onCancel?: (requestId: string, reason: 'replaced' | 'cancelled' | 'timeout' | 'destroyed') => void;
  /** Default timeout for external actions in ms (0 = none). Default 30000. */
  actionTimeoutMs?: number;
  /** strict: runtime warnings (bad props, unknown tokens…) are reported as errors. */
  mode?: ValidationMode;
  /** Authorization gate (host-controlled). Without one everything is allowed: direct runtime use / tests. `createNextMD` always installs one. */
  gate?: Gate;
  /** Treat DOM events the browser did not mark `isTrusted` (synthetic) as user gestures. Test environments only. */
  trustSyntheticEvents?: boolean;
  /** Event rate limits, coalescing, depth and circuit breaker (host-controlled). */
  dispatch?: Partial<DispatchLimits>;
}
export interface EmitEvent { name: string; payload: unknown; requestId: string; into: string | null; line: number; policy: Concurrency }
interface Req { into: string | null; timer?: ReturnType<typeof setTimeout> }
/** tolerant: recover and render what is valid (editing, streaming). strict: every warning is an error and a document with errors is not "ok". */
export type ValidationMode = 'tolerant' | 'strict';
export interface Compiled { document: Document; diagnostics: Diagnostic[]; ast: Document; mode: ValidationMode; /** no error-level diagnostics */ ok: boolean }
export interface CompileOptions extends ParseOptions { capabilities?: CapabilityInput; mode?: ValidationMode }
const strictify = (ds: Diagnostic[]): Diagnostic[] => ds.map((d) => (d.severity === 'warning' ? { ...d, severity: 'error' as const, message: `${d.message} (strict)` } : d));

/** Parse + link modules + semantic validation. Pure; never throws on bad input. */
export function compile(source: string, registry: Registry, options: CompileOptions = {}): Compiled {
  const { document: ast, diagnostics } = parse(source, options);
  return compileAst(ast, diagnostics, registry, options.capabilities, options.mode);
}
/** Same pipeline starting from an already-parsed document (used by streaming and patches). */
export function compileAst(ast: Document, syntax: Diagnostic[], registry: Registry, capabilities?: CapabilityInput, mode: ValidationMode = 'tolerant'): Compiled {
  const caps = resolveCapabilities(capabilities);
  const linked = link(ast, caps);
  let diagnostics = [...syntax, ...linked.diagnostics, ...validate(linked.document, registry, caps)];
  if (mode === 'strict') diagnostics = strictify(diagnostics);
  return { ast, document: linked.document, diagnostics, mode, ok: !diagnostics.some((d) => d.severity === 'error') };
}

export interface RenderResult { nodes: RNode[]; theme: ThemeSet; diagnostics: Diagnostic[]; version: number; stats: ResolveResult['stats'] }

/** Reactive runtime: state, selective re-resolution, external-action bridge. One instance = one isolated document. */
export class Runtime {
  readonly store: Store;
  readonly limits: Limits;
  readonly policy: ResourcePolicy;
  readonly caps: Capabilities;
  readonly resources: ResourceManager;
  private resolver: Resolver;
  private eventDiags: Diagnostic[] = [];
  private last: RenderResult | null = null;
  private listeners = new Set<Listener>();
  private tick = 0;
  private reqs = new Map<string, Req>();
  private queues = new Map<string, EmitRequest[]>();
  private reqSeq = 0;
  private destroyed = false;
  /** While true, external actions are suppressed (document still being received). */
  streaming = false;
  private _suspended = false;
  /** Suspended documents (off-screen / paused by the host) never start external actions; renderers pause animations and media. */
  get suspended(): boolean { return this._suspended; }
  setSuspended(v: boolean): void {
    if (this._suspended === v || this.destroyed) return;
    if (v) this.fireDocEvent('suspend', {}, 'lifecycle');                 // runs while still active (a suspended document starts nothing)
    this._suspended = v; this.resources.setPaused(v); this.dispatcher.cancelPending(); this.changed(false);
    if (!v) this.fireDocEvent('resume', {}, 'lifecycle');
  }
  /** Document-level handlers (`@events(...)`). The origin is never `gesture`: lifecycle, permission and visibility events are automatic. */
  fireDocEvent(type: string, extra: Record<string, unknown> = {}, origin?: Origin): void {
    if (this.destroyed) return;
    const h = this.docHandler(type);
    if (!h) return;
    const raw = rawUiEvent({ type, ...extra });
    if (origin) this.withOrigin(origin, () => h(raw)); else h(raw);        // no explicit origin: keyboard events inherit the user-gesture window of the key press
  }
  hasDocEvent(type: string): boolean { return !!this.docHandler(type); }
  private docHandler(type: string): ((raw?: unknown) => void) | undefined {
    const nodes = (this.last ?? this.render()).nodes;
    for (const n of nodes) if (n.type === 'element' && n.name === 'events') { const f = n.props[type]; if (typeof f === 'function') return f as (raw?: unknown) => void; }
    return undefined;
  }
  document: Document;
  readonly gate: Gate;
  readonly dispatcher: Dispatcher;
  private explicitOrigin: Origin | null = null;
  private userStamp = -Infinity;
  private offGate: () => void = () => undefined;

  /**
   * Runs `fn` with an explicit action origin. Actions started by the scheduler, lifecycle, reactive updates, host responses, streaming or
   * patches must use their own origin: only `gesture` carries user-gesture privileges (permission prompts, viewport overlays).
   */
  withOrigin<T>(o: Origin, fn: () => T): T { const prev = this.explicitOrigin; this.explicitOrigin = o; try { return fn(); } finally { this.explicitOrigin = prev; } }
  /**
   * The renderer calls this from capture-phase handlers of real DOM interaction. `trusted` is the browser's `event.isTrusted`; synthetic
   * events never count (unless `trustSyntheticEvents`, a test-environment switch). A gesture is only recognized for a very short window.
   */
  noteUserEvent(trusted: boolean): void { this.userStamp = trusted || this.options.trustSyntheticEvents ? nowMs() : -Infinity; }
  /** `gesture` only while handling a trusted user event; otherwise `host` (or the explicit origin of the code that started the action). */
  get currentOrigin(): Origin { return this.explicitOrigin ?? (nowMs() - this.userStamp < GESTURE_WINDOW_MS ? 'gesture' : 'host'); }

  constructor(document: Document, readonly registry: Registry, private options: RuntimeOptions = {}) {
    this.document = document;
    this.limits = { ...DEFAULT_LIMITS, ...options.limits };
    this.policy = { ...DEFAULT_POLICY, ...options.resources };
    this.caps = resolveCapabilities(options.capabilities);
    this.gate = options.gate ?? OPEN_GATE;
    this.dispatcher = new Dispatcher(options.dispatch, undefined, undefined, (code, message) => { if (!this.eventDiags.some((d) => d.code === code)) this.eventDiags.push({ severity: 'warning', code, message, span: { start: { line: 1, col: 1 }, end: { line: 1, col: 1 } }, phase: 'runtime' }); });
    this.resources = new ResourceManager(this.policy, options.resolvers, options.resourceLimits);
    this.resources.setGate(this.gate);
    this.store = new Store({ ...document, children: [] }, this.limits);
    this.store.stateAllowed = this.caps.features.has('state');
    this.store.onEmit = (r) => this.emit(r);
    this.store.sync(document, options.preserve?.store.exportForPreserve());
    this.store.subscribe(() => this.changed(true));
    this.resolver = new Resolver({
      registry, store: this.store, limits: this.limits, policy: this.policy, caps: this.caps,
      onEventError: (d) => { this.eventDiags.push(d); this.changed(false); },
      gate: this.gate, dispatcher: this.dispatcher, origin: () => this.currentOrigin, onBlocked: (e, span) => this.blocked(e, span),
    });
    this.offGate = this.gate.subscribe((e) => this.onGate(e));
    this.resolver.setDocument(document);
  }

  /** A gated operation was refused: visible to the author/host as an info diagnostic (deduplicated), never queued, never retried. */
  private blocked(e: PermissionDenied, span: { start: { line: number; col: number }; end: { line: number; col: number } }) {
    const message = `Blocked: ${e.decision.permission} (${e.decision.reason})${e.detail ? ` — ${e.detail}` : ''}`;
    if (this.eventDiags.length < 20 && !this.eventDiags.some((d) => d.code === 'permission-blocked' && d.message === message)) this.eventDiags.push({ severity: 'info', code: 'permission-blocked', message, span, phase: 'runtime' });
    this.changed(false);
  }
  /** Revocation and lock take effect immediately: pending external actions are abandoned, queues cleared, loaded resources dropped. */
  private onGate(e: GateEvent) {
    if (this.destroyed) return;
    const p = e.permission;
    if (e.type === 'lock' || e.type === 'revoked') this.dispatcher.cancelPending();            // coalesced events waiting for their slot are dropped, never replayed
    if (e.type === 'lock' || (e.type === 'revoked' && (p === 'events.external' || p === 'events.local'))) {
      this.queues.clear();
      for (const id of [...this.reqs.keys()]) this.cancel(id);
    }
    if (e.type === 'lock' || (e.type === 'revoked' && p === 'resources.external')) this.resources.dropClasses(['external']);
    if (e.type === 'revoked' && p === 'resources.attachment') this.resources.dropClasses(['attachment']);
    if (e.type === 'granted' || e.type === 'unlock' || e.type === 'policy') this.resources.refresh();
    this.changed(false);
    if ((e.type === 'granted' || e.type === 'revoked') && p) this.fireDocEvent(e.type, { permission: p }, 'host');
  }
  private changed(clear: boolean) { if (clear) this.eventDiags = []; this.last = null; this.tick++; this.listeners.forEach((l) => l()); }

  /** Replaces the document (patches, streaming). State of unchanged declarations and unchanged nodes' render work are preserved. */
  update(document: Document): void {
    if (this.destroyed) return;
    this.document = document;
    this.store.sync(document);
    this.resolver.setDocument(document);
    this.eventDiags = [];
    this.last = null; this.tick++;
    this.listeners.forEach((l) => l());
  }

  render(): RenderResult {
    if (this.last) return this.last;
    const r = this.resolver.run();
    this.last = { nodes: r.nodes, theme: r.theme, stats: r.stats, diagnostics: ((ds) => (this.options.mode === 'strict' ? strictify(ds) : ds))([...this.store.diagnostics, ...r.diagnostics, ...this.eventDiags]), version: this.store.version };
    return this.last;
  }
  subscribe(l: Listener): () => void { this.listeners.add(l); return () => this.listeners.delete(l); }
  getVersion(): number { return this.tick; }
  snapshot() { return this.store.snapshot(); }

  private emit(r: EmitRequest) {
    if (this.destroyed) return;
    if (!this.caps.features.has('events')) { this.eventDiags.push({ severity: 'warning', code: 'capability-denied', message: 'External actions are not enabled for this document', span: r.span, phase: 'runtime' }); this.changed(false); return; }
    if (this._suspended) { this.eventDiags.push({ severity: 'info', code: 'event-suppressed', message: 'Document is suspended; action ignored', span: r.span, phase: 'runtime' }); this.changed(false); return; }
    if (this.streaming) { this.eventDiags.push({ severity: 'info', code: 'event-suppressed', message: 'Document is still being received; action ignored', span: r.span, phase: 'runtime' }); this.changed(false); return; }
    // Safe default: actions that write to the same state variable are `drop`ped while one is pending. Actions without a target run in `parallel`.
    const policy: Concurrency = r.opts?.policy ?? (r.into ? 'drop' : 'parallel');
    const key = r.into;
    const pendingFor = key ? [...this.reqs.entries()].filter(([, q]) => q.into === key) : [];
    if (pendingFor.length && policy !== 'parallel') {
      if (policy === 'drop') { this.eventDiags.push({ severity: 'info', code: 'event-dropped', message: `"${r.name}" ignored: a previous request to "${key}" is still pending`, span: r.span, phase: 'runtime' }); this.changed(false); return; }
      if (policy === 'queue') { const q = this.queues.get(key!) ?? []; if (q.length >= 20) return; q.push(r); this.queues.set(key!, q); return; }
      for (const [id] of pendingFor) this.abandon(id, 'replaced');
    }
    this.dispatch(r, policy);
  }
  private dispatch(r: EmitRequest, policy: Concurrency) {
    const requestId = `${++this.reqSeq}`;
    const req: Req = { into: r.into };
    const ms = r.opts?.timeout ?? this.options.actionTimeoutMs ?? 30000;
    if (ms > 0) req.timer = setTimeout(() => this.timeout(requestId), ms);
    this.reqs.set(requestId, req);
    if (r.into && this.store.hasState(r.into)) this.store.assign(r.into, [], { status: 'pending' });
    this.options.onEmit?.({ name: r.name, payload: r.payload, requestId, into: r.into, line: r.span.start.line, policy });
  }
  private abandon(id: string, reason: 'replaced' | 'cancelled' | 'timeout' | 'destroyed'): Req | undefined {
    const q = this.reqs.get(id);
    if (!q) return undefined;
    if (q.timer) clearTimeout(q.timer);
    this.reqs.delete(id);
    this.options.onCancel?.(id, reason);
    return q;
  }
  private next(into: string | null) {
    if (!into || [...this.reqs.values()].some((q) => q.into === into)) return;
    for (let n = this.queues.get(into)?.shift(); n; n = this.queues.get(into)?.shift()) {
      // authorization is checked again when a queued request finally starts (it may have been revoked or the document locked meanwhile)
      if (this.gate.check('events.external', { event: n.name }, 'host-response').effect === 'allow') { this.dispatch(n, 'queue'); return; }
      if (n.into && this.store.hasState(n.into)) this.store.assign(n.into, [], { status: 'error', error: 'blocked' });
    }
  }
  private timeout(id: string) {
    const q = this.abandon(id, 'timeout');
    if (!q) return;
    if (q.into && this.store.hasState(q.into)) this.store.assign(q.into, [], { status: 'error', error: 'timeout' });
    this.next(q.into);
  }
  /** Host answers an external action. Returns false when the request is unknown or obsolete (replaced, cancelled, timed out): its answer is discarded. */
  respond(requestId: string, res: { data?: unknown; error?: string }): boolean {
    const q = this.reqs.get(requestId);
    if (!q) return false;
    if (q.timer) clearTimeout(q.timer);
    this.reqs.delete(requestId);
    if (q.into && this.store.hasState(q.into)) this.store.assign(q.into, [], res.error !== undefined ? { status: 'error', error: res.error } : { status: 'success', data: res.data ?? null });
    this.next(q.into);
    return true;
  }
  /** The host refuses a request it was handed (allowlist, schema, rate, size…): the target gets an error immediately instead of staying `pending`. */
  reject(requestId: string, code: string, message: string): boolean {
    const q = this.reqs.get(requestId);
    if (!q) return false;
    this.eventDiags.push({ severity: 'warning', code: 'event-rejected', message: `${code}: ${message}`, span: { start: { line: 1, col: 1 }, end: { line: 1, col: 1 } }, phase: 'runtime' });
    return this.respond(requestId, { error: code });
  }
  /** Abandons a pending request (the host is told through `onCancel`); the target state returns to `{status:"idle"}`. */
  cancel(requestId: string): boolean {
    const q = this.abandon(requestId, 'cancelled');
    if (!q) return false;
    if (q.into && this.store.hasState(q.into)) this.store.assign(q.into, [], { status: 'idle' });
    this.next(q.into);
    return true;
  }
  get pendingRequests(): number { return this.reqs.size; }

  destroy(): void {
    this.destroyed = true;
    this.dispatcher.destroy();
    this.offGate();
    this.listeners.clear();
    for (const id of [...this.reqs.keys()]) this.abandon(id, 'destroyed');
    this.queues.clear();
    this.store.dispose(); this.resolver.dispose(); this.resources.dispose();
    this.last = null;
  }
}

export function createRuntime(document: Document, registry: Registry, options?: RuntimeOptions): Runtime { return new Runtime(document, registry, options); }
