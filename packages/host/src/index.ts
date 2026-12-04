import type { RNode, ResourceBroker } from '@nextmd/core';
import { dedupeDiagnostics, resolveCapabilities, type GrantOptions, type Grant, type PermissionId, type PermissionRequest, type CapabilityInput, type Capabilities, type ComponentSpec, type Diagnostic, type Registry, type ResourcePolicy, type ThemeMode } from '@nextmd/core';
import { createDefaultRegistry } from '@nextmd/components';
import { mergeStyling, type DesignSystemOption, type StylingConfig } from '@nextmd/core';
import { intersectCapabilities, Surface, SURFACE_LIMITS, type SurfaceConfig } from './surface';
import { IncrementalParser, printDocument, type ParseLimits } from '@nextmd/parser';
import { Governor, Scheduler, analyze, applyPatch, compile, compileAst, createRuntime, parsePatch, requestedOf, type Analysis, type RequestedPermission, type Compiled, type DocLimits, type EmitEvent, type GlobalLimits, type Limits, type Patch, type Runtime, type ResourceLimits, type ResourceResolver } from '@nextmd/runtime';
import { CONTRACT_VERSION, stateId, nodeId, type SnapshotMessage } from './contracts';
import { componentSchemas, inspectNode, type ComponentSchema, type StyleInspection } from './introspect';
import { accessibilityReport, type A11yOptions, type A11yReport } from './a11y';
import { describeCapabilities, type CatalogOptions } from './catalog';
import { fingerprint, SecurityController, type RequestHandler, type SecurityConfig, type SecurityState, type SecurityViolation, type PermissionInfoView } from './security';
import { DEFAULT_PAYLOAD_LIMITS, sanitizeData, type PayloadLimits } from './sanitize';

export { describeCapabilities, sanitizeData };
export * from './security';
export * from './surface';
export * from './introspect';
export * from './complete';
export * from './a11y';
export * from './contracts';
export { ResourceBroker, DEFAULT_RESOURCE_POLICY, checkResourceUrl } from '@nextmd/core';
export type { CatalogOptions };

/** Typed contract for one external event. Unknown/mistyped payloads are rejected before the host handler runs. */
export interface EventSchema {
  /** Field → expected JSON type. */
  fields?: Record<string, 'string' | 'number' | 'boolean' | 'object' | 'array' | 'any'>;
  required?: string[];
  /** Reject payloads with fields not listed in `fields`. Default true when `fields` is given. */
  closed?: boolean;
  /** Max serialized size for this event (≤ the global payload limit). */
  maxBytes?: number;
}
/** Which external events a document may emit. A list (names) or a map (name → schema). With a policy set, anything not listed is refused. */
export type EventPolicy = string[] | Record<string, EventSchema | true>;
/** locked: static preview (Interaction Lock). active: normal. suspended: kept in memory, paused. unmounted: its view is gone. destroyed: released. */
export type Lifecycle = 'locked' | 'active' | 'suspended' | 'unmounted' | 'destroyed';

/** Every budget the host controls. A document can never raise them. Unset values use safe defaults. */
export interface HostLimits extends Partial<Limits>, Partial<ParseLimits> {
  /** Max size of a patch text (chars). Default 20 000. */
  maxPatchBytes?: number;
  /** Max operations in one patch. Default 200. */
  maxPatchOps?: number;
  /** Patches accepted per second per instance. Default 10. */
  maxPatchesPerSecond?: number;
  /** Undo history length. Default 50. */
  maxHistory?: number;
  /** Resource resolution: size, timeout, concurrency, cache and image-pixel limits. */
  resources?: Partial<ResourceLimits>;
  /** This document's share of the governor (timers, animations, view updates per second). */
  governor?: Partial<DocLimits>;
}
const PARSE_KEYS = ['maxSourceLength', 'maxDepth', 'maxNodes', 'maxLineLength'] as const;
const parseLimitsOf = (l: HostLimits | undefined): Partial<ParseLimits> => { const o: Record<string, number> = {}; for (const k of PARSE_KEYS) if (l?.[k] !== undefined) o[k] = l[k]!; return o as Partial<ParseLimits>; };
export type { PayloadLimits };

/** What the host receives when the user triggers an external action. Always re-validate on your backend. */
export interface HostEvent { type: 'emit'; instanceId: string; name: string; payload: unknown; requestId: string; version: number; timestamp: number }
export interface SavedState { v: 1; id: string; version: number; state: Record<string, unknown> }
export interface ThemeHostOptions { mode?: ThemeMode; /** ignore the document's own `mode` */ lock?: boolean }
export interface InstanceOptions {
  source?: string;
  id?: string;
  /** Values for declared `@state` variables (host data). */
  initialData?: Record<string, unknown>;
  restore?: SavedState;
  capabilities?: CapabilityInput;
  /** `tolerant` (default): render what is valid. `strict`: any warning is an error and a document with errors is NOT rendered (see `instance.rejected`). */
  mode?: 'tolerant' | 'strict';
  theme?: ThemeHostOptions;
  onEvent?: (e: HostEvent) => void;
  onChange?: () => void;
  /** Allowlist (and optional schemas) for external events. Recommended for any untrusted document. Default: every name is allowed. */
  events?: EventPolicy;
  /** A pending external action was abandoned (replaced, cancelled, timed out, instance destroyed): abort the work if you can. */
  onCancel?: (requestId: string, reason: 'replaced' | 'cancelled' | 'timeout' | 'destroyed') => void;
  /** Default timeout for external actions (ms, 0 = none; default 30000). */
  actionTimeoutMs?: number;
  resolvers?: Record<string, ResourceResolver>;
  resources?: Partial<ResourcePolicy>;
  limits?: HostLimits;
  /** Events per second before further ones are dropped (default 20). */
  maxEventsPerSecond?: number;
  payloadLimits?: Partial<PayloadLimits>;
  /**
   * Security configuration (profile, permission policy, Interaction Lock). HOST-ONLY: nothing in a document can read or change it.
   * Without it the instance behaves as before Phase 2.4 (profile "trusted", unlocked, no events allowlist = every name allowed): fine for
   * documents you wrote yourself, NOT for user-shared content. Hosts rendering content from other people must set `profile: "untrusted"`.
   */
  security?: SecurityConfig;
  /** The host's trusted UI receives permission requests here. Without a handler requests are logged and treated as denied. */
  onPermissionRequest?: RequestHandler;
  /** Blocked operations (denied permission, lock, origin…) are reported here, coalesced per second. */
  onSecurityViolation?: (v: SecurityViolation) => void;
  /** Test environments only: count DOM events that are not `isTrusted` as user gestures. */
  trustSyntheticEvents?: boolean;
  /** Visual customization policy (documents' themes, variants, reactive styles, protected tokens…). Merged with the host's and the surface's: it can only narrow. */
  styling?: StylingConfig;
  /** The design system (and how it combines with the renderer's defaults). */
  designSystem?: DesignSystemOption;
  /** Where this document is rendered (inline message, panel, application…). */
  surface?: Surface;
  /**
   * How the host vouches for rendering this instance in ITS OWN DOM. `static` = preview only; `trusted` = the host trusts the content (explicit decision).
   * Omitted: derived from the profile (preview → static, trusted/legacy → trusted, untrusted/custom → `NextMDView` will refuse until the content is rendered
   * through `@nextmd/isolated`). A document can never set this.
   */
  renderMode?: 'static' | 'trusted';
}
/** One policy engine for every mode: external http(s) media is fetched ONLY by the host's ResourceBroker and handed to the renderer as a `blob:` URL (the user's browser never contacts the third party). */
export function brokerResolver(broker: ResourceBroker, instanceId: () => string): ResourceResolver {
  return async (ref) => {
    const kind = ref.kind; const { mime, bytes } = await broker.get(instanceId(), ref.url, kind, ref.signal);
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    return { url, mime, size: bytes.byteLength, revoke: () => URL.revokeObjectURL(url) };
  };
}
export interface HostLegacy { /** @deprecated Restores the pre-2.4 unconfigured behaviour (everything allowed, unlocked). Insecure for content from other people; only for documents you wrote. Logs a warning once. */ legacyUnrestricted?: boolean }
export interface HostOptions extends HostLegacy, Omit<InstanceOptions, 'source' | 'id' | 'initialData' | 'restore' | 'onChange' | 'surface'> {
  registry?: Registry;
  /** When set, `https:`/`http:` media of every instance is resolved through this broker (same policy as isolated mode). */
  resourceBroker?: ResourceBroker;
  /** Shared time authority for every document of this host. Default: a new Scheduler on the real clock. */
  scheduler?: Scheduler;
  /** Global and default per-document resource limits (timers, animations, document count, view updates). */
  governor?: { global?: Partial<GlobalLimits>; perDocument?: Partial<DocLimits> } | Governor;
}
/** Host → surface → instance styling, as one policy that can only narrow. A design system given as option wins over the one in `styling`. */
function resolveStyling(host: HostOptions, surface: Surface | undefined, opts: InstanceOptions): StylingConfig {
  const ds = (o: { designSystem?: DesignSystemOption; styling?: StylingConfig } | undefined): StylingConfig | undefined => (o?.designSystem ? { designSystem: o.designSystem.source, mode: o.designSystem.mode } : undefined);
  return mergeStyling(host.styling, ds(host), surface?.config.styling, ds(surface?.config), opts.styling, ds(opts));
}
/** Numeric limits combine by minimum: a surface can make a document's budget smaller, never larger. */
function applyLimits(base: HostLimits, ...over: (Partial<Limits> | undefined)[]): HostLimits {
  const out: Record<string, unknown> = { ...base };
  for (const o of over) if (o) for (const [k, v] of Object.entries(o)) if (typeof v === 'number') { const cur = out[k]; out[k] = typeof cur === 'number' ? Math.min(cur, v) : v; }
  return out as HostLimits;
}
export interface ApplyResult { ok: boolean; version: number; diagnostics: Diagnostic[] }

function checkSchema(payload: unknown, s: EventSchema): string | null {
  if (!s.fields && !s.required) return null;
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return 'payload must be an object';
  const o = payload as Record<string, unknown>;
  for (const k of s.required ?? []) if (!Object.hasOwn(o, k) || o[k] === null || o[k] === undefined) return `missing field "${k}"`;
  const fields = s.fields ?? {};
  for (const [k, v] of Object.entries(o)) {
    if (!Object.hasOwn(fields, k)) { if (s.closed ?? !!s.fields) return `unexpected field "${k}"`; continue; }
    const t = fields[k]!;
    const ok = t === 'any' || (t === 'array' ? Array.isArray(v) : t === 'object' ? v !== null && typeof v === 'object' && !Array.isArray(v) : typeof v === t) || v === null;
    if (!ok) return `field "${k}" must be ${t}`;
  }
  return null;
}

let seq = 0;
let legacyWarned = false;
function warnLegacyOnce() { if (legacyWarned) return; legacyWarned = true; try { console.warn('[nextmd] legacyUnrestricted is deprecated and unsafe for content from other people (everything allowed, unlocked). Configure `security.profile`, or render third-party documents with @nextmd/isolated. It will be removed in a future major version.'); } catch { /* no console */ } }

/** One isolated document: own state, identity, component scope, theme, permissions and lifecycle. */
export class Instance {
  readonly id: string;
  readonly runtime: Runtime;
  readonly registry: Registry;
  readonly capabilities: Capabilities;
  readonly theme: ThemeHostOptions;
  readonly mode: 'tolerant' | 'strict';
  private hl: HostLimits;
  readonly surface?: Surface;
  private offSurface?: () => void;
  private stylingNow: StylingConfig = {};
  readonly parseLimits: Partial<ParseLimits>;
  private patchStamps: number[] = [];
  version = 0;
  compiled: Compiled;
  private history: { version: number; compiled: Compiled; text: string | null }[] = [];
  /** Exact source text while the document is exactly what was supplied (constructor / update); null once a patch or stream changed it. */
  private text: string | null = null;
  private pending: Record<string, unknown> = {};
  private streamDiags: Diagnostic[] = [];
  private stamps: number[] = [];
  private destroyed = false;
  /** Host-side authority (permissions, lock, audit). Never handed to the document or the renderer: they only get `runtime.gate`. */
  readonly security: SecurityController;
  private analysis: Analysis;
  private lastAnalysis = 0;
  private analysisStale = false;
  private secDiags: Diagnostic[] = [];
  private requested = (): PermissionId[] => requestedOf(this.analysis).map((r) => r.permission);

  constructor(private opts: InstanceOptions, private host: HostOptions & { registry: Registry; scheduler: Scheduler; governor: Governor; release?: (id: string) => void }) {
    this.id = opts.id ?? `nmd-${++seq}`;
    this.registry = host.registry.clone();
    const surface = opts.surface;
    const docCaps = resolveCapabilities(opts.capabilities ?? host.capabilities ?? 'full');
    // The surface decides what the document may use; a document (or the instance options) can narrow that but never widen it.
    this.capabilities = surface ? resolveCapabilities(intersectCapabilities(docCaps, surface.capabilities)) : docCaps;
    this.surface = surface;
    this.theme = { ...host.theme, ...opts.theme };
    this.mode = opts.mode ?? host.mode ?? 'tolerant';
    this.hl = { ...host.limits, ...opts.limits };
    if (surface) this.hl = applyLimits(this.hl, SURFACE_LIMITS[surface.type], surface.config.limits);
    this.parseLimits = parseLimitsOf(this.hl);
    this.text = opts.source ?? '';
    this.compiled = compile(opts.source ?? '', this.registry, { capabilities: capsInput(this.capabilities), mode: this.mode, limits: this.parseLimits });
    this.analysis = analyze(this.compiled.document, this.registry);
    this.secDiags = secDiagsOf(this.analysis);
    // Secure by default (2.6): without any `security` option the document is treated as `untrusted`. Hosts that rely on the pre-2.4 behaviour must say so explicitly (`legacyUnrestricted: true`).
    const sec = opts.security || host.security ? { ...host.security, ...opts.security } : host.legacyUnrestricted ? undefined : { profile: 'untrusted' as const };
    this.security = new SecurityController(sec, {
      docId: this.id,
      lifecycle: () => ({ streaming: !!this.runtime?.streaming, suspended: !!this.runtime?.suspended, destroyed: this.destroyed, mounted: this.runtime ? this.runtime.mounted : true, stale: this.analysisStale }),
      version: () => this.version, fp: () => fingerprint(this.exportSource()), requested: () => this.requested(),
      keysFor: (p) => this.analysis.keys[p] ?? [],
      scopesFor: (p) => { const r = requestedOf(this.analysis).find((x) => x.permission === p); return { events: r?.events ?? [], resources: r?.resources ?? [], dynamic: !!r?.dynamic, note: r?.note }; },
      onViolation: (v) => (this.opts.onSecurityViolation ?? this.host.onSecurityViolation)?.(v),
      onRequest: (r, info) => (this.opts.onPermissionRequest ?? this.host.onPermissionRequest)?.(r, info),
    });
    this.runtime = createRuntime(this.shown(this.compiled), this.registry, {
      capabilities: capsInput(this.capabilities), mode: this.mode,
      id: this.id, scheduler: host.scheduler, meter: host.governor.register(this.id, this.hl.governor),
      styling: (this.stylingNow = resolveStyling(host, surface, opts)), surface: surface?.info(),
      gate: this.security.gate, trustSyntheticEvents: opts.trustSyntheticEvents ?? host.trustSyntheticEvents,
      limits: this.hl,
      resources: { ...host.resources, ...opts.resources },
      resolvers: { ...(host.resourceBroker ? { https: brokerResolver(host.resourceBroker, () => this.id), http: brokerResolver(host.resourceBroker, () => this.id) } : {}), ...host.resolvers, ...opts.resolvers },
      resourceLimits: this.hl.resources,
      onEmit: (e) => this.onEmit(e),
      onCancel: (id, why) => (this.opts.onCancel ?? this.host.onCancel)?.(id, why),
      actionTimeoutMs: this.opts.actionTimeoutMs ?? this.host.actionTimeoutMs,
    });
    this.runtime.renderTrust = opts.renderMode === 'static' || this.security.profile === 'preview' ? 'static' : opts.renderMode === 'trusted' || host.legacyUnrestricted || this.security.profile === 'trusted' ? 'trusted' : 'untrusted-in-realm';
    if (host.legacyUnrestricted && !opts.security && !host.security) warnLegacyOnce();
    if (surface) this.offSurface = surface.subscribe(() => { this.runtime.setSurface(surface.info()); });
    this.runtime.subscribe(() => opts.onChange?.());
    this.pending = { ...(opts.restore?.state ?? {}), ...(opts.initialData ?? {}) };
    this.applyPending();
  }

  /** In strict mode a document with errors is rejected: nothing of it is rendered (diagnostics stay available). */
  get rejected(): boolean { return this.mode === 'strict' && !this.compiled.ok && !this.runtime.streaming; }
  private shown(c: Compiled) { return this.mode === 'strict' && !c.ok ? { ...c.document, children: [] } : c.document; }
  private applyPending() {
    for (const k of Object.keys(this.pending)) {
      if (!this.runtime.store.hasState(k)) continue;
      try { this.runtime.store.set(k, sanitizeData(this.pending[k], { ...DEFAULT_PAYLOAD_LIMITS, ...this.opts.payloadLimits })); } catch { /* host data rejected: keep the declared initial value */ }
      delete this.pending[k];
    }
  }

  private onEmit(e: EmitEvent) {
    const refuse = (code: string, message: string) => { this.runtime.reject(e.requestId, code, message); };
    if (this.destroyed) return;
    if (this.lifecycle === 'suspended' || this.lifecycle === 'unmounted') return refuse('suspended', 'document is not active');
    const policy = this.opts.events ?? this.host.events;
    let schema: EventSchema | undefined;
    // Deny by default: with an explicit `security` configuration, no allowlist means no external event (legacy instances keep "everything allowed").
    if (!policy && this.security.configured) return refuse('event-not-allowed', 'no external events are allowed (the host configured no events allowlist)');
    if (policy) {
      const entry = Array.isArray(policy) ? (policy.includes(e.name) ? true : undefined) : Object.hasOwn(policy, e.name) ? policy[e.name] : undefined;
      if (entry === undefined) return refuse('event-not-allowed', `"${e.name}" is not an allowed event`);
      if (entry !== true) schema = entry;
    }
    const now = Date.now();
    this.stamps = this.stamps.filter((t) => now - t < 1000);
    if (this.stamps.length >= (this.opts.maxEventsPerSecond ?? 20)) return refuse('rate-limited', 'too many events');
    let payload: unknown;
    const limits = { ...DEFAULT_PAYLOAD_LIMITS, ...this.opts.payloadLimits };
    if (schema?.maxBytes !== undefined) limits.maxBytes = Math.min(limits.maxBytes, schema.maxBytes);
    try { payload = sanitizeData(e.payload, limits); } catch (err) { return refuse('payload-rejected', err instanceof Error ? err.message : 'invalid payload'); }
    if (schema) { const bad = checkSchema(payload, schema); if (bad) return refuse('payload-invalid', bad); }
    this.stamps.push(now);
    const handler = this.opts.onEvent ?? this.host.onEvent;
    handler?.({ type: 'emit', instanceId: this.id, name: e.name, payload, requestId: e.requestId, version: this.version, timestamp: now });
  }

  /** `active`: normal. `suspended`: kept in memory but off-screen/paused — no external events, animations and media paused, no new resource loads. `destroyed`: released. (An unmounted view is a host decision: `suspend()` it, or `getState()` + `destroy()` to restore later.) */
  get lifecycle(): Lifecycle { return this.destroyed ? 'destroyed' : !this.runtime.mounted ? 'unmounted' : this.runtime.suspended ? 'suspended' : this.security.locked ? 'locked' : 'active'; }
  // ---- security SDK (host-only)
  getPermissions(): PermissionInfoView[] { return this.security.permissions(new Set(this.requested())); }
  /** What the document declared (`@permissions`) and what the static analysis found it uses, with scopes. Untrusted text (`note`) is data: show it as text only. */
  getRequestedPermissions(): RequestedPermission[] { return requestedOf(this.analysis); }
  /** The raw analysis (requirements with spans, undeclared/unused, dynamic operations). */
  get capabilityAnalysis(): Analysis { return this.analysis; }
  getSecurityState(): SecurityState { return this.security.state(); }
  lock(): void { this.security.lock(); }
  unlock(): boolean { return this.security.unlock(); }
  grant(permission: PermissionId, options?: GrantOptions): Grant | null { return this.security.grant(permission, options); }
  revoke(permission: PermissionId, options?: { deny?: boolean; reason?: string }): boolean { return this.security.revoke(permission, options); }
  revokeAll(): void { this.security.revokeAll(); }
  /** Opens a request for what the document needs (delivered to `onPermissionRequest`). */
  requestPermissions(only?: PermissionId[]): PermissionRequest | null { return this.security.requestPermissions(only); }
  suspend(): void { this.runtime.setSuspended(true); }
  resume(): void { this.runtime.setSuspended(false); }

  get diagnostics(): Diagnostic[] { return dedupeDiagnostics([...this.compiled.diagnostics, ...this.secDiags, ...this.streamDiags, ...this.runtime.render().diagnostics]); }
  render() { return this.runtime.render(); }
  subscribe(l: () => void) { return this.runtime.subscribe(l); }
  /** Answer an external action (loading → success/error is reflected in the `into` state variable). */
  respond(requestId: string, res: { data?: unknown; error?: string }) { return this.runtime.respond(requestId, res); }
  /** Abandon a pending external action; its state returns to `{status:"idle"}` and a late answer is discarded. */
  cancel(requestId: string) { return this.runtime.cancel(requestId); }
  setState(patch: Record<string, unknown>) { for (const [k, v] of Object.entries(patch)) if (this.runtime.store.hasState(k)) this.runtime.store.set(k, sanitizeData(v)); }
  getState(): SavedState {
    // A request that was pending cannot be answered after a restore: persist it as idle.
    const state = { ...this.runtime.snapshot().state };
    for (const [k, v] of Object.entries(state)) if (v && typeof v === 'object' && (v as { status?: unknown }).status === 'pending') state[k] = { status: 'idle' };
    return { v: 1, id: this.id, version: this.version, state };
  }

  /** Re-runs the capability analysis for a new revision and drops every grant whose basis no longer covers what the document needs. */
  private reanalyze(c: Compiled) {
    const before = this.analysis;
    this.analysis = analyze(c.document, this.registry);
    this.analysisStale = false;
    this.lastAnalysis = Date.now();
    this.secDiags = secDiagsOf(this.analysis);
    const dropped = this.security.reconcile(this.analysis.keys);
    for (const p of dropped) this.security.violation(p, 'escalation', undefined, 'patch', 'escalation', 'a new revision needs more than was authorized: the grant was invalidated');
    void before;
    this.security.reevaluateLock();
  }

  /** Replaces the whole document (state of unchanged declarations is kept). */
  update(source: string): void {
    this.setCompiled(compile(source, this.registry, { capabilities: capsInput(this.capabilities), mode: this.mode, limits: this.parseLimits }), source);
  }
  /**
   * The document as source text. Authoritative representation: the compiled AST. While nothing but `update()`/construction touched
   * it, this is the exact text supplied (comments and formatting intact); after a patch or a stream it is the canonical print of
   * the AST (comments, blank lines and original formatting are not kept — see docs/spec.md "Source authority").
   */
  exportSource(): string { return this.text ?? printDocument(this.compiled.ast); }
  private setCompiled(c: Compiled, text: string | null = null, record = true) {
    if (this.destroyed) return;
    if (record) this.history.push({ version: this.version, compiled: this.compiled, text: this.text });
    this.text = text;
    if (this.history.length > (this.hl.maxHistory ?? 50)) this.history.shift();
    this.compiled = c; this.version++;
    this.reanalyze(c);            // grants are re-validated BEFORE the new document can run
    this.runtime.update(this.shown(c));
    this.applyPending();
  }

  /** Applies a textual or structured patch atomically. `@patch(base=N)` conflicts when N ≠ current version. */
  applyPatch(patch: string | Patch): ApplyResult {
    if (this.destroyed) return { ok: false, version: this.version, diagnostics: [{ severity: 'error', code: 'destroyed', message: 'The document was destroyed', span: ZERO, phase: 'runtime' }] };
    if (!this.capabilities.features.has('patches')) return { ok: false, version: this.version, diagnostics: [{ severity: 'error', code: 'capability-denied', message: 'Patches are not enabled for this instance', span: ZERO, phase: 'semantic' }] };
    const tooMany = (code: string, message: string): ApplyResult => ({ ok: false, version: this.version, diagnostics: [{ severity: 'error', code, message, span: { start: { line: 1, col: 1 }, end: { line: 1, col: 1 } }, phase: 'runtime' }] });
    if (typeof patch === 'string' && patch.length > (this.hl.maxPatchBytes ?? 20_000)) return tooMany('limit-patch-size', `Patch exceeds ${this.hl.maxPatchBytes ?? 20_000} characters`);
    const now = Date.now();
    this.patchStamps = this.patchStamps.filter((t) => now - t < 1000);
    if (this.patchStamps.length >= (this.hl.maxPatchesPerSecond ?? 10)) return tooMany('limit-patch-rate', 'Too many patches per second');
    this.patchStamps.push(now);
    const parsed = typeof patch === 'string' ? parsePatch(patch, { maxOps: this.hl.maxPatchOps }) : { patches: [patch], diagnostics: [] };
    if (parsed.diagnostics.some((d) => d.severity === 'error') || !parsed.patches.length) return { ok: false, version: this.version, diagnostics: parsed.diagnostics };
    const snapshot = { compiled: this.compiled, version: this.version };
    let cur = this.compiled;
    for (const p of parsed.patches) {
      if (p.base !== undefined && p.base !== this.version) {
        return { ok: false, version: this.version, diagnostics: [{ severity: 'error', code: 'patch-conflict', message: `Patch is based on version ${p.base} but the document is at ${this.version}`, span: p.span, phase: 'semantic' }] };
      }
      const r = applyPatch(cur.ast, cur, p, this.registry, capsInput(this.capabilities));
      if (!r.ok) { this.compiled = snapshot.compiled; return { ok: false, version: this.version, diagnostics: r.diagnostics }; }
      cur = r.compiled!;
    }
    if (this.security.config?.patches === 'reject-escalation') {
      const next = analyze(cur.document, this.registry);
      const old = new Set(Object.values(this.analysis.keys).flat());
      const added = Object.values(next.keys).flat().filter((k) => !old.has(k) && !k.startsWith('overlay.viewport:'));
      if (added.length) {
        this.security.violation(undefined, 'escalation', undefined, 'patch', 'escalation', `patch rejected: it adds ${added.slice(0, 5).join(', ')}`);
        return { ok: false, version: this.version, diagnostics: [{ severity: 'error', code: 'patch-escalation', message: `Patch rejected: it needs capabilities the document did not have (${added.slice(0, 5).join(', ')})`, span: ZERO, phase: 'semantic' }] };
      }
    }
    this.setCompiled(cur);
    return { ok: true, version: this.version, diagnostics: [] };
  }
  /** Reverts the last applied patch/update. */
  undo(): boolean {
    const h = this.history.pop();
    if (!h) return false;
    this.compiled = h.compiled; this.text = h.text; this.version++;
    this.reanalyze(h.compiled);
    this.runtime.update(this.shown(h.compiled));
    return true;
  }
  get canUndo() { return this.history.length > 0; }

  /** Progressive input (LLM tokens). Renders what is complete as soon as possible; the final result equals a normal parse. */
  createStream(): DocumentStream { return new DocumentStream(this); }

  /** @internal */ _setStreamed(c: Compiled, streaming: boolean) {
    this.runtime.streaming = streaming;
    const t = Date.now();
    if (!streaming || t - this.lastAnalysis > 120) this.reanalyze(c);       // progressive re-evaluation while streaming (throttled), always at the end
    else this.analysisStale = true;                                          // …and until it runs, resource loads from bound grants wait
    this.text = null; this.compiled = c; this.runtime.update(streaming ? c.document : this.shown(c)); this.applyPending();
    if (!streaming) { this.version++; }
  }
  /** @internal */ get _caps() { return this.capabilities; }
  /** @internal */ get _registry() { return this.registry; }
  /** Replaces the styling configuration of this document (design system, mode, policy) without touching its state, identity or focus. */
  setStyling(cfg: StylingConfig | { designSystem?: DesignSystemOption }): void {
    const c = cfg as StylingConfig & { designSystem?: unknown };
    const ds = c.designSystem && typeof c.designSystem === 'object' && 'source' in (c.designSystem as object) ? c.designSystem as DesignSystemOption : undefined;
    this.opts = { ...this.opts, ...(ds ? { designSystem: ds } : {}), styling: ds ? this.opts.styling : c };
    this.runtime.setStyling(this.stylingNow = resolveStyling(this.host, this.surface, this.opts));
  }
  /** The effective visual policy and design system in force for this document. */
  getStyling(): Readonly<StylingConfig> { return this.stylingNow; }
  /** Phase 3.0 boundary: the instance state as a versioned snapshot envelope (all state is `local` in 2.6). */
  snapshot(runtimeId = 'rt-1'): SnapshotMessage {
    const st = this.getState(); const docId = this.id;
    return { contract: CONTRACT_VERSION, kind: 'snapshot', ref: { documentId: docId, runtimeId, instanceId: this.id, revision: st.version }, seq: 0, payload: { state: Object.fromEntries(Object.entries(st.state).map(([k, v]) => [k, { value: v, scope: 'local' as const }])) } };
  }
  /** Stable identifiers for this document's nodes and state variables. */
  identities(): { document: string; instance: string; states: Record<string, string>; nodes: Record<string, string> } {
    const ids: Record<string, string> = {}; const walk = (ns: RNode[]) => { for (const n of ns) if (n.type === 'element') { if (n.id) ids[n.id] = nodeId(this.id, n.id); walk(n.children); } }; walk(this.runtime.render().nodes);
    return { document: this.id, instance: this.id, states: Object.fromEntries(Object.keys(this.getState().state).map((k) => [k, stateId(this.id, k)])), nodes: ids };
  }
  /** Author-level inspection of one node (by `id=` or key): schema, accepted/unknown props, effective style and the origin layer of each declaration. */
  inspectStyle(nodeId: string): StyleInspection {
    // Origin tracing costs time, so it is a transient diagnostic pass (views re-render once before and once after).
    const cfg = this.runtime.getStyling(); this.runtime.setStyling({ ...cfg, trace: true });
    try {
      const r = this.runtime.render(); const out = inspectNode(r.nodes, nodeId, this.registry, r.theme as never);
      const info = out.found && out.key ? this.runtime.nodeInfo(out.key) : undefined; const L = this.runtime.limits;
      if (info) out.reactive = { dependsOn: info.deps, budget: { steps: info.steps, nodes: info.nodes, limits: { maxSteps: L.maxSteps, maxNodes: L.maxNodes, maxOperations: L.maxOperations } } };
      return out;
    } finally { this.runtime.setStyling(cfg); }
  }
  /** HOST-level inspection: author view + effective policy, security state, mode, limits and lifecycle. Never hand this to the document or to other users. */
  inspectPrivileged(nodeId?: string) { return { style: nodeId ? this.inspectStyle(nodeId) : undefined, styling: this.stylingNow, security: this.getSecurityState(), surface: this.surface?.info(), lifecycle: this.lifecycle, limits: this.hl }; }
  /** Static accessibility diagnostics (contrast of static colors, accessible names). Not a conformance statement. */
  accessibilityReport(opts?: A11yOptions): A11yReport { return accessibilityReport(this.runtime.render().nodes, opts); }
  /** Inspection snapshot: surface, effective styling policy and document theme/style names. No document content is returned. */
  inspect() { return { surface: this.surface?.info(), styling: this.stylingNow, themes: Object.keys(this.runtime.render().sheet.themes) }; }
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.offSurface?.();
    this.runtime.destroy();
    this.security.dispose();
    this.history = [];
    this.host.release?.(this.id);       // the NextMD registry must not keep a destroyed instance alive (found by the create/destroy cycle benchmark)
  }
  get isDestroyed() { return this.destroyed; }
}

const secDiagsOf = (a: Analysis): Diagnostic[] => a.diagnostics.map((d) => ({ severity: d.severity, code: d.code, message: d.message, span: d.span, phase: 'semantic' as const }));
const ZERO = { start: { line: 1, col: 1 }, end: { line: 1, col: 1 } };
const capsInput = (c: Capabilities): CapabilityInput => ({ allow: [...c.features] });

export class DocumentStream {
  private parser: IncrementalParser;
  private finished = false;
  constructor(readonly instance: Instance) { this.parser = new IncrementalParser({ limits: instance.parseLimits }); instance.runtime.streaming = true; }
  /** Feed a chunk of any size/boundary. Never triggers external actions. */
  write(chunk: string): void {
    if (this.finished || this.instance.isDestroyed) return;
    const r = this.parser.write(chunk);
    this.instance._setStreamed(compileAst(r.document, r.diagnostics, this.instance._registry, capsInput(this.instance._caps)), true);
  }
  finish(): Compiled {
    if (!this.finished) {
      this.finished = true;
      const r = this.parser.finish();
      this.instance._setStreamed(compileAst(r.document, r.diagnostics, this.instance._registry, capsInput(this.instance._caps), this.instance.mode), false);
    }
    return this.instance.compiled;
  }
  /** Stops receiving; keeps what was rendered. */
  abort(): void { this.finished = true; this.instance.runtime.streaming = false; }
}

export class NextMD {
  readonly registry: Registry;
  private instances = new Map<string, Instance>();
  readonly scheduler: Scheduler;
  readonly governor: Governor;
  constructor(private options: HostOptions = {}) {
    this.registry = options.registry ?? createDefaultRegistry();
    this.scheduler = options.scheduler ?? new Scheduler();
    const g = options.governor;
    this.governor = g instanceof Governor ? g : new Governor(g?.global, g?.perDocument);
  }
  /** A rendering area (inline message, panel, application, canvas…) with its own capabilities, limits and visual policy. Pass it to `create({ surface })`. */
  createSurface(config: SurfaceConfig): Surface { return new Surface(config); }
  /** Registers an additional component (schema); pair it with a renderer in your UI layer. */
  registerComponent(spec: ComponentSpec): this { this.registry.register(spec); return this; }
  registerResolver(scheme: string, r: ResourceResolver): this { (this.options.resolvers ??= {})[scheme] = r; return this; }
  create(opts: InstanceOptions = {}): Instance {
    const inst = new Instance(opts, { ...this.options, registry: this.registry, scheduler: this.scheduler, governor: this.governor, release: (id) => { this.instances.delete(id); } });
    this.instances.set(inst.id, inst);
    return inst;
  }
  get(id: string) { return this.instances.get(id); }
  destroy(id: string) { this.instances.get(id)?.destroy(); this.instances.delete(id); }
  destroyAll() { this.instances.forEach((i) => i.destroy()); this.instances.clear(); }
  get size() { return this.instances.size; }
  /** Machine-readable component schemas (props, types, states, slots, events) for Studio/AI tooling. */
  schemas(category?: string): ComponentSchema[] { return componentSchemas(this.registry, category); }
  /** Compact catalog of what this host supports, for the AI's system prompt. */
  catalog(caps?: CapabilityInput, opts?: CatalogOptions): string { return describeCapabilities(this.registry, resolveCapabilities(caps ?? this.options.capabilities ?? 'full'), opts); }
}
export function createNextMD(options?: HostOptions): NextMD { return new NextMD(options); }
/** Phase 2.4 name for the SDK entry point. Same function. */
export const createHost = createNextMD;
