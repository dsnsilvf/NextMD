import {
  AVAILABLE_PERMISSIONS, PERMISSION_INFO, PermissionManager,
  type AuditEntry, type Decision, type Gate, type GateEvent, type Grant, type GrantOptions, type Origin, type PermissionId, type PermissionRequest,
  type Policy, type PolicyRule, type Reason, type Scope,
} from '@nextmd/core';

export type SecurityProfileName = 'preview' | 'untrusted' | 'trusted' | 'custom';
/**
 * Interaction Lock modes.
 *  - `unlocked`  starts unlocked.
 *  - `locked`    starts locked (a safe static preview); the host unlocks it (typically after a user gesture on its own UI). `initial` is an alias.
 *  - `manual`    starts locked and nothing built-in offers to unlock: only an explicit `unlock()` from host code does.
 *  - `policy`    `lockPolicy(ctx)` decides, at creation and whenever `reevaluateLock()` is called.
 * Unlocking never grants privileged permissions: it only stops the lock from blocking what the policy/grants already allow.
 */
export type LockMode = 'initial' | 'locked' | 'unlocked' | 'manual' | 'policy';

export interface DocumentContext {
  docId: string;
  /** Where the document came from (channel / server / URL…). Host-supplied, never read from the document. */
  origin?: string;
  /** Author identity as the host knows it. Host-supplied, never read from the document. */
  author?: { id?: string; name?: string };
  /** The user/viewer on whose behalf grants are made. */
  user?: string;
  session?: string;
}
export interface SecurityConfig {
  profile?: SecurityProfileName;
  /** Policy for permissions the profile does not mention. Default: the profile's (deny for custom). */
  defaultPolicy?: Policy;
  /** Per-permission policy; overrides the profile. */
  permissions?: Partial<Record<PermissionId, PolicyRule>>;
  interactionLock?: LockMode;
  lockPolicy?: (ctx: DocumentContext & { profile: SecurityProfileName; fingerprint: string }) => boolean;
  /** What happens when a patch makes the document need more than it had when grants were made. Default `reanalyze`. */
  patches?: 'reanalyze' | 'reject-escalation';
  context?: Omit<DocumentContext, 'docId'>;
  /** Permission-prompt rate limits (see PermissionManager). */
  requests?: { maxPerMinute?: number; denyCooldownMs?: number; maxDenials?: number };
  auditLimit?: number;
  /** Injectable clock (tests). */
  now?: () => number;
}

interface ProfileDef { policy: Partial<Record<PermissionId, Policy>>; defaultPolicy: Policy; lock: LockMode; frozen: boolean; budgetScale: number }
const ALL_DENY = Object.fromEntries(AVAILABLE_PERMISSIONS.map((p) => [p, 'deny'])) as Partial<Record<PermissionId, Policy>>;   // preview only (frozen: no grants exist)
export const PROFILES: Readonly<Record<SecurityProfileName, ProfileDef>> = Object.freeze({
  // Static, read-only: nothing with effects, no grants possible.
  preview: { policy: { ...ALL_DENY, render: 'allow' }, defaultPolicy: 'deny', lock: 'locked', frozen: true, budgetScale: 0.5 },
  // Unknown author: starts locked; local interactivity once unlocked; timing/animation/media/attachments need authorization; everything outward is denied.
  untrusted: { policy: { render: 'allow', 'state.write': 'allow', 'events.local': 'allow', animation: 'ask', timer: 'ask', 'media.play': 'ask', 'resources.attachment': 'ask' }, defaultPolicy: 'deny', lock: 'initial', frozen: false, budgetScale: 0.5 },
  // Known author: local interactivity and mediated outward operations (external events still need an allowlist, URLs still pass the resource policy).
  trusted: { policy: { render: 'allow', 'state.write': 'allow', 'events.local': 'allow', animation: 'allow', timer: 'allow', 'media.play': 'allow', 'events.external': 'allow', 'resources.external': 'allow', 'resources.attachment': 'allow', 'overlay.viewport': 'ask' }, defaultPolicy: 'deny', lock: 'unlocked', frozen: false, budgetScale: 1 },
  custom: { policy: { render: 'allow' }, defaultPolicy: 'deny', lock: 'initial', frozen: false, budgetScale: 1 },
});

export interface SecurityViolation {
  type: 'permission-denied' | 'lock-blocked' | 'event-blocked' | 'resource-blocked' | 'escalation' | 'budget' | 'injection' | 'origin-blocked';
  permission?: PermissionId;
  reason: string;
  detail?: string;
  docId: string;
  time: number;
  /** How many identical violations were folded into this one (reports are coalesced per second). */
  count: number;
}
export interface PermissionInfoView { permission: PermissionId; available: boolean; risk: string; policy: Policy | 'scoped'; granted: boolean; requested: boolean; grants: Grant[]; effective: 'allow' | 'ask' | 'deny'; reason: Reason }
export interface SecurityState {
  profile: SecurityProfileName;
  /** `false`: the host passed no `security` option: legacy trusted behaviour. Hosts handling user content must set `profile`. */
  configured: boolean;
  lock: { mode: LockMode; locked: boolean; lockable: boolean };
  /** locked < active; suspended / unmounted / destroyed are progressively more restrictive (see docs/security/lifecycle.md) */
  lifecycle: 'locked' | 'active' | 'suspended' | 'unmounted' | 'destroyed';
  grants: Grant[];
  openRequests: number;
  violations: { total: number; byReason: Record<string, number>; recent: SecurityViolation[] };
  audit: AuditEntry[];
}
export type RequestHandler = (req: PermissionRequest, info: RequestContext) => void;
export interface RequestContext extends DocumentContext { profile: SecurityProfileName; version: number; fingerprint: string; requested: PermissionId[] }

/** FNV-1a 32-bit over the text; enough to tell revisions apart in a UI (not a security hash). */
export function fingerprint(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

export interface ControllerEnv {
  docId: string;
  lifecycle: () => { streaming: boolean; suspended: boolean; destroyed: boolean; mounted: boolean; /** chunks arrived since the last capability analysis */ stale: boolean };
  version: () => number;
  fp: () => string;
  requested: () => PermissionId[];
  /** requirement keys the current document has for a permission (what a grant is bound to) */
  keysFor: (p: PermissionId) => string[];
  /** static scopes and dynamic flag found by the analysis, for requests */
  scopesFor: (p: PermissionId) => { events: string[]; resources: string[]; dynamic: boolean; note?: string };
  onViolation?: (v: SecurityViolation) => void;
  onRequest?: RequestHandler;
}

/** Host-side authority for one document. The runtime and the renderer only ever receive `gate` (read-only questions). */
export class SecurityController {
  readonly profile: SecurityProfileName;
  readonly configured: boolean;
  readonly manager: PermissionManager;
  readonly mode: LockMode;
  private lockedFlag: boolean;
  private frozen: boolean;
  private def: ProfileDef;
  private listeners = new Set<(e: GateEvent) => void>();
  private viol = { total: 0, byReason: {} as Record<string, number>, recent: [] as SecurityViolation[] };
  private fold = new Map<string, { v: SecurityViolation; t: number }>();
  readonly gate: Gate;
  readonly now: () => number;

  constructor(readonly config: SecurityConfig | undefined, private env: ControllerEnv) {
    this.configured = config !== undefined;
    this.profile = config?.profile ?? 'trusted';
    this.def = PROFILES[this.profile];
    this.frozen = this.def.frozen;
    this.now = config?.now ?? (() => Date.now());
    // No `security` option = pre-2.4 behaviour: every available permission is allowed (documented risk; user-shared content needs a profile).
    const policy: Partial<Record<PermissionId, PolicyRule>> = this.configured ? { ...this.def.policy, ...(this.frozen ? {} : config?.permissions) } : {};
    this.mode = this.configured ? (config!.interactionLock ?? this.def.lock) : 'unlocked';
    this.lockedFlag = this.frozen ? true : this.initialLock();
    this.manager = new PermissionManager({
      docId: env.docId,
      available: new Set(AVAILABLE_PERMISSIONS),
      policy, defaultPolicy: this.configured ? (config?.defaultPolicy ?? this.def.defaultPolicy) : 'allow',
      now: this.now, auditLimit: config?.auditLimit,
      onRequest: (r) => this.deliver(r),
      maxRequestsPerMinute: config?.requests?.maxPerMinute, denyCooldownMs: config?.requests?.denyCooldownMs, maxDenials: config?.requests?.maxDenials,
    });
    this.manager.subscribe((e) => this.emit(e));
    const self = this;
    this.gate = Object.freeze({
      check: (p: PermissionId, scope?: Scope, origin?: Origin) => self.check(p, scope, origin),
      can: (p: PermissionId, scope?: Scope) => self.can(p, scope),
      get locked() { return self.lockedFlag; },
      subscribe: (l: (e: GateEvent) => void) => self.subscribe(l),
    });
  }

  private ctx(): DocumentContext { return { docId: this.env.docId, ...this.config?.context }; }
  private initialLock(): boolean {
    switch (this.mode) {
      case 'unlocked': return false;
      case 'policy': return this.config?.lockPolicy ? this.safeLockPolicy() : true;
      default: return true;
    }
  }
  private safeLockPolicy(): boolean { try { return !!this.config!.lockPolicy!({ ...this.ctx(), profile: this.profile, fingerprint: this.env.fp() }); } catch { return true; } }
  /** `policy` mode: ask the host's policy again (e.g. after a patch, a role change). */
  reevaluateLock(): void { if (this.mode === 'policy' && !this.frozen) this.setLocked(this.safeLockPolicy()); }

  // ---------------------------------------------------------------------- lock
  get locked(): boolean { return this.lockedFlag; }
  get lockable(): boolean { return !this.frozen; }
  lock(): void { this.setLocked(true); }
  unlock(): boolean {
    if (this.frozen) { this.manager.log('deny', { reason: 'unlock refused: preview profile is permanently locked' }); return false; }
    this.setLocked(false); return true;
  }
  private setLocked(v: boolean) {
    if (this.lockedFlag === v) return;
    this.lockedFlag = v;
    this.manager.log(v ? 'lock' : 'unlock');
    this.emit({ type: v ? 'lock' : 'unlock' });
  }

  // ---------------------------------------------------------------------- decisions
  /** Pure: would this be allowed right now (no audit, no prompt, no use consumed)? */
  can(p: PermissionId, scope?: Scope): boolean { return this.evaluate(p, scope).effect === 'allow'; }

  private evaluate(p: PermissionId, scope?: Scope, origin: Origin = 'host'): Decision {
    const info = PERMISSION_INFO[p];
    const lc = this.env.lifecycle();
    if (lc.destroyed) return { effect: 'deny', permission: p, reason: 'destroyed' };
    if (!info.effect) return this.manager.decide(p, scope);
    // A locked document is a static preview. Host attachments (already mediated by the host's resolver and policy) are the one exception.
    if (this.lockedFlag && p !== 'resources.attachment') return { effect: 'deny', permission: p, reason: 'locked' };
    if (lc.suspended) return { effect: 'deny', permission: p, reason: 'suspended' };
    if (!lc.mounted) return { effect: 'deny', permission: p, reason: 'unmounted' };
    // while text is still arriving, grants cannot be trusted to cover what has been received since the last analysis
    if (lc.streaming && lc.stale && (p === 'resources.external' || p === 'resources.attachment')) return { effect: 'deny', permission: p, reason: 'streaming' };
    if (lc.streaming && (p === 'events.external' || p === 'timer' || origin === 'lifecycle')) return { effect: 'deny', permission: p, reason: 'streaming' };
    // Only `gesture` carries user-gesture privileges (prompts, viewport overlays). Synthetic events (untrusted by the browser) count as automatic.
    if (p === 'overlay.viewport' && origin !== 'gesture') return { effect: 'deny', permission: p, reason: 'needs-gesture' };
    if ((origin === 'streaming' || origin === 'patch') && p !== 'state.write') return { effect: 'deny', permission: p, reason: 'blocked-origin' };
    return this.manager.decide(p, scope);
  }

  /** The runtime/renderer entry point. Records denials, consumes one-shot grants and (for user gestures only) asks the host UI. */
  check(p: PermissionId, scope?: Scope, origin: Origin = 'host'): Decision {
    const d = this.evaluate(p, scope, origin);
    if (d.effect === 'allow') { if (d.grantId) this.manager.consume(d); return d; }
    if (d.effect === 'ask') {
      // Prompts are only ever started by a real user gesture: a document cannot spam the user from load/timers/lifecycle.
      if (origin === 'gesture' && this.manager.ask(p, scope, why(p, scope)) === 'queued') return { ...d, reason: 'ask-pending' };
      this.violation(p, d.reason === 'not-granted' ? 'ask-suppressed' : d.reason, scope, origin);
      return { ...d, reason: 'ask-suppressed' };
    }
    this.violation(p, d.reason, scope, origin);
    return d;
  }

  // ---------------------------------------------------------------------- SDK surface
  grant(p: PermissionId, o: GrantOptions = {}): Grant | null {
    if (this.frozen) { this.manager.log('deny', { permission: p, reason: 'grant refused: preview profile' }); return null; }
    const ctx = this.config?.context;
    // Bound to what the document needs right now: a patch that needs more invalidates it (unless the host says `blanket`).
    const bound = o.blanket ? {} : { basis: o.basis ?? this.env.keysFor(p), revision: o.revision ?? this.env.version() };
    return this.manager.grant(p, { session: ctx?.session, by: ctx?.user, ...bound, ...o });
  }
  revoke(p: PermissionId, o?: { deny?: boolean; reason?: string }): boolean { return this.manager.revoke(p, o); }
  revokeAll(): void { this.manager.revokeAll(); }

  permissions(requested: ReadonlySet<PermissionId> = new Set(this.env.requested())): PermissionInfoView[] {
    return AVAILABLE_PERMISSIONS.concat(Object.keys(PERMISSION_INFO).filter((p) => PERMISSION_INFO[p as PermissionId].status === 'reserved') as PermissionId[]).map((p) => {
      const d = this.evaluate(p);
      const rule = this.manager.policyOf(p);
      return {
        permission: p, available: PERMISSION_INFO[p].status === 'available', risk: PERMISSION_INFO[p].risk,
        policy: typeof rule === 'string' ? rule : 'scoped', granted: this.manager.list().some((g) => g.permission === p), requested: requested.has(p),
        grants: this.manager.list().filter((g) => g.permission === p), effective: d.effect, reason: d.reason,
      };
    });
  }
  state(): SecurityState {
    const lc = this.env.lifecycle();
    return {
      profile: this.profile, configured: this.configured,
      lock: { mode: this.mode, locked: this.lockedFlag, lockable: !this.frozen },
      lifecycle: lc.destroyed ? 'destroyed' : !lc.mounted ? 'unmounted' : lc.suspended ? 'suspended' : this.lockedFlag ? 'locked' : 'active',
      grants: this.manager.list(), openRequests: this.manager.openRequestCount,
      violations: { total: this.viol.total, byReason: { ...this.viol.byReason }, recent: [...this.viol.recent] },
      audit: this.manager.auditLog().slice(-50),
    };
  }
  /** Asks the host UI to review the permissions the document needs (e.g. when the user presses "review permissions"). */
  requestPermissions(only?: PermissionId[]): PermissionRequest | null {
    if (this.frozen) return null;
    const items = (only ?? this.env.requested()).filter((p) => PERMISSION_INFO[p].status === 'available' && p !== 'render')
      .map((p) => { const sc = this.env.scopesFor(p); return { permission: p, risk: PERMISSION_INFO[p].risk, why: `The document uses "${p}": ${PERMISSION_INFO[p].doc}`, events: sc.events, resources: sc.resources, dynamic: sc.dynamic, documentNote: sc.note?.slice(0, 200), basis: this.env.keysFor(p) }; });
    return this.manager.requestNow(items);
  }
  /** Called after the document changed: grants made for different requirements are dropped. Returns what was invalidated. */
  reconcile(req: Record<string, string[]>): PermissionId[] { return this.manager.reconcile(req, this.env.version()); }

  // ---------------------------------------------------------------------- plumbing
  private deliver(r: PermissionRequest) {
    const h = this.env.onRequest;
    if (!h) { this.manager.log('request', { reason: 'no host handler: treated as denied' }); return; }
    h(r, { ...this.ctx(), profile: this.profile, version: this.env.version(), fingerprint: this.env.fp(), requested: this.env.requested() });
  }
  subscribe(l: (e: GateEvent) => void): () => void { this.listeners.add(l); return () => this.listeners.delete(l); }
  private emit(e: GateEvent) { for (const l of [...this.listeners]) { try { l(e); } catch { /* a faulty listener must not stop revocation */ } } }

  /** Records and reports a blocked operation. Identical reports within one second fold into a single entry with a count. */
  violation(permission: PermissionId | undefined, reason: string, scope?: Scope, origin?: Origin, type?: SecurityViolation['type'], detail?: string): void {
    const t = this.now();
    this.viol.total++;
    this.viol.byReason[reason] = (this.viol.byReason[reason] ?? 0) + 1;
    const key = `${permission ?? ''}|${reason}|${scope?.event ?? ''}|${scope?.resource ?? ''}`;
    const prev = this.fold.get(key);
    if (prev && t - prev.t < 1000) { prev.v.count++; return; }
    const v: SecurityViolation = { type: type ?? (reason === 'locked' ? 'lock-blocked' : reason === 'blocked-origin' || reason === 'needs-gesture' ? 'origin-blocked' : 'permission-denied'), permission, reason, detail: detail ?? [scope?.event, scope?.resource, origin].filter(Boolean).join(' '), docId: this.env.docId, time: t, count: 1 };
    this.fold.set(key, { v, t });
    if (this.fold.size > 64) this.fold.delete(this.fold.keys().next().value!);
    this.viol.recent.push(v); if (this.viol.recent.length > 50) this.viol.recent.shift();
    try { this.env.onViolation?.(v); } catch { /* ignore */ }
  }
  dispose(): void { this.listeners.clear(); this.manager.dispose(); this.fold.clear(); }
}

const why = (p: PermissionId, s?: Scope) => `The document tried to use "${p}"${s?.event ? ` (event ${s.event})` : ''}${s?.resource ? ` (${s.resource})` : ''}: ${PERMISSION_INFO[p].doc}`;
