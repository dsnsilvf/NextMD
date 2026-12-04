import type { AnimationDef, DesignMode, DocSheet, StylingConfig, Capabilities, CapabilityInput, Diagnostic, Document, Gate, GateEvent, Origin, Registry, ResourcePolicy, RNode, ThemeSet } from '@nextmd/core';
import { DEFAULT_POLICY, OPEN_GATE, rawUiEvent, resolveCapabilities } from '@nextmd/core';
import { parse, type ParseOptions } from '@nextmd/parser';
import { DEFAULT_LIMITS, type Limits } from './evaluate';
import { Dispatcher, type DispatchLimits } from './dispatcher';
import { DocMeter, Governor, Scheduler, type Owner, type TaskHandle } from './scheduler';
import type { PermissionDenied } from './guard';
import { link } from './link';
import { Resolver, type ResolveResult } from './resolve';
import { ResourceManager, type ResourceLimits, type ResourceResolver } from './resources';
import { Store, type Concurrency, type EmitRequest, type Listener } from './store';
import { validate } from './validate';

let rtSeq = 0;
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
  /** Visual customization policy and design system chosen by the host (Phase 2.5). */
  styling?: StylingConfig;
  /** Static facts about where the document is rendered (read by documents as `surface`). */
  surface?: Partial<SurfaceInfo>;
  /** Event rate limits, coalescing, depth and circuit breaker (host-controlled). */
  dispatch?: Partial<DispatchLimits>;
  /** Shared time authority of the host (timers, action timeouts). Without one the runtime makes a private scheduler. */
  scheduler?: Scheduler;
  /** This document's share of the host's resource governor. */
  meter?: DocMeter;
  /** Identity used for scheduling fairness and accounting. */
  id?: string;
}
export interface EmitEvent { name: string; payload: unknown; requestId: string; into: string | null; line: number; policy: Concurrency }
interface Req { into: string | null; timer?: TaskHandle }
interface TimerRec { sig: string; handle: TaskHandle | null; tick?: (raw?: unknown) => void; timeout?: (raw?: unknown) => void; fired: boolean; denied: number }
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

const NO_TARGETS: ReadonlySet<string> = new Set();
export interface SurfaceInfo { width: number | null; height: number | null; type: string; scheme: 'light' | 'dark'; reducedMotion: boolean; contrast: 'normal' | 'high' }
export interface RenderResult { nodes: RNode[]; theme: ThemeSet; /** the document's own themes/styles (top level) */ sheet: DocSheet; /** how the renderer treats its built-in decoration */ stylingMode: DesignMode; animations: Record<string, AnimationDef>; /** ids targeted by @timeline steps (only these get a marker in the DOM) */ targets: ReadonlySet<string>; diagnostics: Diagnostic[]; version: number; stats: ResolveResult['stats'] }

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
  private styling: StylingConfig = {};
  private stylingVersion = 0;
  private listeners = new Set<Listener>();
  private tick = 0;
  private reqs = new Map<string, Req>();
  private queues = new Map<string, EmitRequest[]>();
  private reqSeq = 0;
  private destroyed = false;
  /** While true, external actions are suppressed (document still being received). */
  private _streaming = false;
  get streaming(): boolean { return this._streaming; }
  set streaming(v: boolean) { if (this._streaming !== v) { this._streaming = v; this.gateVersion++; } }
  private _suspended = false;
  private _mounted = true;
  /** Suspended documents (off-screen / paused by the host) never start external actions; renderers pause animations and media. */
  get suspended(): boolean { return this._suspended; }
  /** Replaces the host styling configuration (design system, mode, policy). Documents keep their state, identity and focus: only styles are recomputed. */
  setStyling(cfg: StylingConfig): void { this.styling = { ...cfg }; this.stylingVersion++; this.changed(true); }
  getStyling(): Readonly<StylingConfig> { return this.styling; }
  private surfaceInfo: SurfaceInfo = { width: null, height: null, type: 'inline', scheme: 'light', reducedMotion: false, contrast: 'normal' };
  private surfaceStamps: number[] = [];
  get surface(): Readonly<SurfaceInfo> { return this.surfaceInfo; }
  /**
   * Updates what documents can read as `surface` (width, scheme, reduced motion…). Dimensions are rounded to 8 px and clamped; updates are limited to
   * 12 per second (a layout that reacts to its own width cannot spin: the excess is dropped and reported once). Returns false when ignored.
   */
  setSurface(patch: Partial<SurfaceInfo>): boolean {
    const next = { ...this.surfaceInfo, ...patch };
    if (next.width !== null && next.width !== undefined) next.width = Math.max(0, Math.min(20_000, Math.round(next.width / 8) * 8));
    if (next.height !== null && next.height !== undefined) next.height = Math.max(0, Math.min(20_000, Math.round(next.height / 8) * 8));
    if (JSON.stringify(next) === JSON.stringify(this.surfaceInfo)) return true;
    const now = nowMs();
    this.surfaceStamps = this.surfaceStamps.filter((t) => now - t < 1000);
    if (this.surfaceStamps.length >= 12) {
      if (!this.eventDiags.some((d) => d.code === 'surface-rate')) this.eventDiags.push({ severity: 'warning', code: 'surface-rate', message: 'The surface size changes too often; updates are being dropped (a layout may be reacting to its own size)', span: { start: { line: 1, col: 1 }, end: { line: 1, col: 1 } }, phase: 'runtime' });
      return false;
    }
    this.surfaceStamps.push(now);
    this.surfaceInfo = Object.freeze(next);
    this.store.setHostVar('surface', this.surfaceInfo);
    return true;
  }
  setSuspended(v: boolean): void {
    if (this._suspended === v || this.destroyed) return;
    if (v) this.fireDocEvent('suspend', {}, 'lifecycle');                 // runs while still active (a suspended document starts nothing)
    this._suspended = v; this.resources.setPaused(v); this.dispatcher.cancelPending();
    if (v) this.scheduler.suspendOwner(this.owner); else this.scheduler.resumeOwner(this.owner);
    this.gateVersion++; this.changed(false);
    if (!v) this.fireDocEvent('resume', {}, 'lifecycle');
  }
  /** False once the view that showed this document is gone (the host kept the instance): nothing with effects runs until a view mounts again. Headless use starts mounted. */
  get mounted(): boolean { return this._mounted; }
  setMounted(v: boolean): void {
    if (this._mounted === v || this.destroyed) return;
    this._mounted = v;
    this.gateVersion++;
    if (!v) { this.stopTimers(); this.dispatcher.cancelPending(); this.resources.setPaused(true); } else if (!this._suspended) this.resources.setPaused(false);
    this.changed(false);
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
  readonly scheduler: Scheduler;
  readonly meter: DocMeter;
  private owner: Owner;
  private timers = new Map<string, TimerRec>();
  private gateVersion = 0;
  private trailing: TaskHandle | null = null;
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
  noteUserEvent(trusted: boolean): boolean { const ok = trusted || !!this.options.trustSyntheticEvents; this.userStamp = ok ? nowMs() : -Infinity; return ok; }
  /** `gesture` only while handling a trusted user event; otherwise `host` (or the explicit origin of the code that started the action). */
  get currentOrigin(): Origin { return this.explicitOrigin ?? (nowMs() - this.userStamp < GESTURE_WINDOW_MS ? 'gesture' : 'host'); }

  constructor(document: Document, readonly registry: Registry, private options: RuntimeOptions = {}) {
    this.document = document;
    this.limits = { ...DEFAULT_LIMITS, ...options.limits };
    this.policy = { ...DEFAULT_POLICY, ...options.resources };
    this.caps = resolveCapabilities(options.capabilities);
    this.styling = { ...options.styling };
    this.gate = options.gate ?? OPEN_GATE;
    this.scheduler = options.scheduler ?? new Scheduler();
    this.meter = options.meter ?? new Governor().register(options.id ?? 'runtime');
    this.owner = { id: options.id ?? `rt${++rtSeq}`, suspended: () => this._suspended };
    this.dispatcher = new Dispatcher(options.dispatch, undefined, undefined, (code, message) => { if (!this.eventDiags.some((d) => d.code === code)) this.eventDiags.push({ severity: 'warning', code, message, span: { start: { line: 1, col: 1 }, end: { line: 1, col: 1 } }, phase: 'runtime' }); });
    this.resources = new ResourceManager(this.policy, options.resolvers, options.resourceLimits);
    this.resources.setGate(this.gate);
    this.store = new Store({ ...document, children: [] }, this.limits);
    this.surfaceInfo = Object.freeze({ ...this.surfaceInfo, ...options.surface });
    this.store.setHostVar('surface', this.surfaceInfo);
    this.store.stateAllowed = this.caps.features.has('state');
    this.store.onEmit = (r) => this.emit(r);
    this.store.sync(document, options.preserve?.store.exportForPreserve());
    this.store.subscribe(() => this.changed(true));
    this.resolver = new Resolver({
      styling: { get: () => this.styling, version: () => this.stylingVersion }, registry, store: this.store, limits: this.limits, policy: this.policy, caps: this.caps,
      onEventError: (d) => { this.eventDiags.push(d); this.changed(false); },
      gate: this.gate, dispatcher: this.dispatcher, origin: () => this.currentOrigin, onBlocked: (e, span) => this.blocked(e, span),
    });
    this.offGate = this.gate.subscribe((e) => this.onGate(e));
    this.resolver.setDocument(document);
  }

  // ------------------------------------------------------------------------------------------ @timer
  /** Cancels every running timer (revocation, lock). They are re-created by the next render if they are authorized again. */
  private stopTimers() { for (const r of this.timers.values()) { r.handle?.cancel(); r.handle = null; r.denied = 0; } }
  /** Reconciles the rendered `@timer` elements with the scheduler: start, retune, restart or cancel. Only rendered timers exist. */
  private syncTimers(nodes: RNode[]) {
    const seen = new Set<string>();
    const walk = (list: RNode[]) => { for (const n of list) { if (n.type !== 'element') continue; if (n.name === 'timer') this.syncTimer(n, seen); if (n.children.length) walk(n.children); } };
    walk(nodes);
    for (const [k, r] of this.timers) if (!seen.has(k)) { r.handle?.cancel(); this.timers.delete(k); }
  }
  private syncTimer(n: Extract<RNode, { type: 'element' }>, seen: Set<string>) {
    seen.add(n.key);
    const p = n.props;
    const oneShot = typeof p.after === 'number';
    const ms = oneShot ? Math.min(3_600_000, Math.max(0, p.after as number)) : 1000 / Math.min(60, Math.max(1, Number(p.fps) || 30));
    const sig = `${oneShot ? 'o' : 'i'}${Math.round(ms)}`;
    let r = this.timers.get(n.key);
    if (!r) { r = { sig, handle: null, fired: false, denied: -1 }; this.timers.set(n.key, r); }
    r.tick = typeof p.tick === 'function' ? (p.tick as (raw?: unknown) => void) : undefined;       // always the latest closures
    r.timeout = typeof p.timeout === 'function' ? (p.timeout as (raw?: unknown) => void) : undefined;
    if (r.sig !== sig) { r.handle?.cancel(); r.handle = null; r.sig = sig; r.fired = false; }
    if (p.enabled === false) { r.handle?.cancel(); r.handle = null; r.fired = false; return; }
    if (r.handle?.active || (oneShot && r.fired)) return;
    if (r.denied === this.gateVersion) return;                      // already refused under this authorization state
    const d = this.gate.check('timer', undefined, 'scheduler');
    if (d.effect !== 'allow') { r.denied = this.gateVersion; return; }
    const lease = this.meter.acquire('timers');
    if (!lease) { r.denied = this.gateVersion; this.noteOnce('timer-limit', 'Too many active timers for this document (or host); the timer was not started'); return; }
    const rec = r;
    const run = (delta: number, time: number) => {
      if (this.destroyed || !this.gate.can('timer')) { rec.handle?.cancel(); rec.handle = null; return; }
      const h = oneShot ? rec.timeout : rec.tick;
      if (oneShot) { rec.fired = true; rec.handle = null; }
      if (h) this.withOrigin('scheduler', () => h(rawUiEvent({ type: oneShot ? 'timeout' : 'tick', id: n.id, delta, time })));
    };
    r.handle = oneShot ? this.scheduler.after(this.owner, ms, run, { lease }) : this.scheduler.every(this.owner, ms, run, { lease });
  }
  private noteOnce(code: string, message: string) { if (!this.eventDiags.some((d) => d.code === code)) { this.eventDiags.push({ severity: 'warning', code, message, span: { start: { line: 1, col: 1 }, end: { line: 1, col: 1 } }, phase: 'runtime' }); } }
  /** Timers currently running (for monitors/tests). */
  get activeTimers(): number { let n = 0; for (const r of this.timers.values()) if (r.handle?.active) n++; return n; }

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
    this.gateVersion++;
    if (e.type === 'lock' || (e.type === 'revoked' && (p === 'timer' || p === 'events.local' || p === 'state.write'))) this.stopTimers();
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
  private changed(clear: boolean) {
    if (clear) this.eventDiags = [];
    this.last = null; this.tick++;
    // state is always applied immediately; notifying views is rate-limited by the governor (a timer or a flood cannot force unbounded renders)
    if (this.meter.consumeUpdate()) { this.listeners.forEach((l) => l()); return; }
    this.trailing ??= this.scheduler.after(this.owner, 50, () => { this.trailing = null; if (!this.destroyed) this.listeners.forEach((l) => l()); }, { internal: true });
  }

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
    if (this.timers.size || this.resolver.hasTimers) this.syncTimers(r.nodes);      // before the diagnostics are collected (limit notes)
    this.last = { nodes: r.nodes, theme: r.theme, sheet: r.sheet, stylingMode: r.stylingMode as DesignMode, animations: r.animations, targets: this.resolver.hasTimelines ? timelineTargets(r.nodes) : NO_TARGETS, stats: r.stats, diagnostics: ((ds) => (this.options.mode === 'strict' ? strictify(ds) : ds))([...this.store.diagnostics, ...r.diagnostics, ...this.eventDiags]), version: this.store.version };
    return this.last;
  }
  /** @see Resolver.nodeInfo */
  nodeInfo(key: string) { return this.resolver.nodeInfo(key); }
  subscribe(l: Listener): () => void { this.listeners.add(l); return () => this.listeners.delete(l); }
  getVersion(): number { return this.tick; }
  /**
   * Where this runtime may be rendered. Set by the host (never by a document): `static` (preview profile), `trusted` (the host vouches for the
   * content or runs it in-realm on purpose), `untrusted-in-realm` (profile untrusted/custom: NextMDView refuses to render it in the host DOM
   * unless the host opts out of isolation explicitly), `isolated-shell` (the sandboxed shell's mirror of a Worker runtime).
   */
  renderTrust: 'static' | 'trusted' | 'untrusted-in-realm' | 'isolated-shell' = 'trusted';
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
    if (ms > 0) req.timer = this.scheduler.after(this.owner, ms, () => this.timeout(requestId), { internal: true });
    this.reqs.set(requestId, req);
    if (r.into && this.store.hasState(r.into)) this.store.assign(r.into, [], { status: 'pending' });
    this.options.onEmit?.({ name: r.name, payload: r.payload, requestId, into: r.into, line: r.span.start.line, policy });
  }
  private abandon(id: string, reason: 'replaced' | 'cancelled' | 'timeout' | 'destroyed'): Req | undefined {
    const q = this.reqs.get(id);
    if (!q) return undefined;
    q.timer?.cancel();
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
    q.timer?.cancel();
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
    this.scheduler.dropOwner(this.owner); this.timers.clear(); this.trailing = null;
    this.meter.dispose();
    this.offGate();
    this.listeners.clear();
    for (const id of [...this.reqs.keys()]) this.abandon(id, 'destroyed');
    this.queues.clear();
    this.store.dispose(); this.resolver.dispose(); this.resources.dispose();
    this.last = null;
  }
}

function timelineTargets(nodes: RNode[]): ReadonlySet<string> {
  const out = new Set<string>();
  const walk = (l: RNode[]) => { for (const n of l) { if (n.type !== 'element') continue; if (n.name === 'animate' && typeof n.props.target === 'string') out.add(n.props.target); if (n.children.length) walk(n.children); } };
  walk(nodes);
  return out;
}
export function createRuntime(document: Document, registry: Registry, options?: RuntimeOptions): Runtime { return new Runtime(document, registry, options); }
