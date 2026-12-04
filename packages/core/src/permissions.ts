/**
 * Permission model (Phase 2.4). Five separate concepts:
 *  - capability  what the platform build supports (`Capabilities`, resolved by the host)
 *  - permission  authorization to use one capability (this file)
 *  - policy      the host's rule for a permission: allow | ask | deny (+ per-resource / per-event rules)
 *  - budget      how much a document may consume (limits, governor)
 *  - trust       the host's classification of the document's origin (never set by the document)
 *
 * Effective authorization = supported capability ∩ host policy ∩ granted permission ∩ lifecycle/lock state ∩ budgets.
 * An explicit host `deny` always wins. Nothing here is reachable from the NextMD interpreter: the document only ever sees `Gate.check`.
 */

export type PermissionId =
  | 'render' | 'state.write' | 'events.local' | 'events.external' | 'animation' | 'timer' | 'media.play'
  | 'resources.external' | 'resources.attachment' | 'overlay.viewport'
  | 'storage' | 'state.shared' | 'navigation' | 'clipboard.write';

export interface PermissionInfo {
  id: PermissionId;
  /** `reserved`: the name exists so documents/hosts can reference it, but no feature implements it: always denied. */
  status: 'available' | 'reserved';
  risk: 'none' | 'low' | 'medium' | 'high';
  /** Has side effects (blocked while locked / suspended / streaming / destroyed). `render` is the only pure one. */
  effect: boolean;
  doc: string;
}
const P = (id: PermissionId, status: PermissionInfo['status'], risk: PermissionInfo['risk'], effect: boolean, doc: string): [PermissionId, PermissionInfo] => [id, { id, status, risk, effect, doc }];
export const PERMISSION_INFO: Readonly<Record<PermissionId, PermissionInfo>> = Object.freeze(Object.fromEntries([
  P('render', 'available', 'none', false, 'Static rendering'),
  P('state.write', 'available', 'low', true, 'Change the document\'s own state (bindings, assignments)'),
  P('events.local', 'available', 'low', true, 'Run declarative local actions'),
  P('events.external', 'available', 'high', true, 'Emit events to the host application'),
  P('animation', 'available', 'low', true, 'Run animations and transitions'),
  P('timer', 'available', 'medium', true, 'Run timed events (@timer)'),
  P('media.play', 'available', 'medium', true, 'Play audio and video'),
  P('resources.external', 'available', 'high', true, 'Load resources from external origins (network requests)'),
  P('resources.attachment', 'available', 'medium', true, 'Resolve host attachments (attachment:// / asset://)'),
  P('overlay.viewport', 'available', 'high', true, 'Draw overlays outside the document box'),
  P('storage', 'reserved', 'medium', true, 'Reserved: host-mediated persistence (not implemented)'),
  P('state.shared', 'reserved', 'high', true, 'Reserved: state shared between documents/users (not implemented)'),
  P('navigation', 'reserved', 'high', true, 'Reserved: programmatic navigation requests (not implemented)'),
  P('clipboard.write', 'reserved', 'medium', true, 'Reserved: clipboard writes (not implemented)'),
])) as Record<PermissionId, PermissionInfo>;
export const ALL_PERMISSIONS = Object.keys(PERMISSION_INFO) as PermissionId[];
export const AVAILABLE_PERMISSIONS = ALL_PERMISSIONS.filter((p) => PERMISSION_INFO[p].status === 'available');
export const isPermissionId = (s: unknown): s is PermissionId => typeof s === 'string' && Object.hasOwn(PERMISSION_INFO, s);

export type Policy = 'allow' | 'ask' | 'deny';
/** A plain policy, or a policy with per-resource / per-event refinements (patterns: exact, `prefix*`, or an origin like `https://cdn.example.com`). */
export type PolicyRule = Policy | { default?: Policy; resources?: Record<string, Policy>; events?: Record<string, Policy> };

/** Where an action/effect came from. Only `gesture` carries user-gesture privileges; automatic origins never acquire them. */
export type Origin = 'gesture' | 'synthetic' | 'reactive' | 'lifecycle' | 'scheduler' | 'animation' | 'host-response' | 'streaming' | 'patch' | 'host';
export interface Scope { resource?: string; event?: string }

export type Reason =
  | 'allowed' | 'granted' | 'policy-allow'
  | 'denied-by-policy' | 'not-granted' | 'ask-pending' | 'ask-suppressed' | 'scope-mismatch'
  | 'locked' | 'suspended' | 'unmounted' | 'streaming' | 'destroyed' | 'needs-gesture' | 'unavailable' | 'capability-missing' | 'budget' | 'blocked-origin';
export interface Decision { effect: 'allow' | 'ask' | 'deny'; permission: PermissionId; reason: Reason; grantId?: string }

export interface Grant {
  id: string;
  permission: PermissionId;
  /** Restricts the grant to these resources / events (patterns). Absent = the whole permission. */
  resources?: string[];
  events?: string[];
  at: number;
  expiresAt?: number;
  /** Remaining uses (one-shot authorizations). */
  uses?: number;
  /** Session the grant belongs to (a host can drop a whole session). */
  session?: string;
  by?: string;
  /** Document revision and requirement keys the user saw when granting: used to invalidate the grant when a patch changes what it covers. */
  revision?: number;
  basis?: string[];
}
export interface GrantOptions {
  resources?: string[]; events?: string[]; ttlMs?: number; uses?: number; session?: string; by?: string;
  /** Document revision and requirement keys the grant was made for. Hosts normally leave these to `Instance.grant`, which fills them in. */
  revision?: number; basis?: string[];
  /** Not bound to what the document needs: survives any patch (host decision; use for permissions that do not depend on document content). */
  blanket?: boolean;
}

export interface AuditEntry { seq: number; t: number; kind: string; permission?: PermissionId; scope?: Scope; reason?: string; detail?: string }

/** What the host's trusted UI receives. Text fields that came from the document are data, never markup, and never trusted. */
export interface PermissionRequestItem { permission: PermissionId; risk: PermissionInfo['risk']; scope?: Scope; /** static scopes the analysis found (granted when approved, unless `broad`) */ events?: string[]; resources?: string[]; /** the document also does this with targets only known at runtime */ dynamic?: boolean; basis?: string[]; /** technical reason produced by the runtime */ why: string; /** justification text written by the document, UNTRUSTED */ documentNote?: string }
export interface PermissionRequest {
  id: string;
  createdAt: number;
  docId: string;
  items: PermissionRequestItem[];
  /** Approve (all items, or the listed permissions). Grants are scoped to the requested resource/event unless `broad`. */
  approve(opts?: GrantOptions & { permissions?: PermissionId[]; broad?: boolean }): void;
  deny(opts?: { remember?: boolean }): void;
  readonly open: boolean;
}

/** The only object the runtime and renderers hold. It can ask questions; it cannot change decisions. */
export interface Gate {
  check(permission: PermissionId, scope?: Scope, origin?: Origin): Decision;
  /** Side-effect free query (no audit, no request, no use consumed): "would this be allowed right now?" */
  can(permission: PermissionId, scope?: Scope): boolean;
  readonly locked: boolean;
  subscribe(l: (e: GateEvent) => void): () => void;
}
export type GateEvent = { type: 'granted' | 'revoked' | 'policy' | 'lock' | 'unlock' | 'state'; permission?: PermissionId };
/** Used when nothing configured a gate (direct runtime use, tests): everything is allowed — hosts always install a real gate. */
export const OPEN_GATE: Gate = Object.freeze({
  check: (permission: PermissionId) => ({ effect: 'allow' as const, permission, reason: 'allowed' as const }),
  can: () => true, locked: false, subscribe: () => () => undefined,
});

// ---------------------------------------------------------------------------------------------------------- matching
export function matchPattern(pattern: string, value: string): boolean {
  if (pattern === '*') return true;
  if (pattern.endsWith('*')) return value.startsWith(pattern.slice(0, -1));
  return value === pattern || (!pattern.includes('?') && value.startsWith(pattern + '/'));   // an origin pattern covers its paths
}
const matchAny = (patterns: string[] | undefined, value: string | undefined) => !patterns || (value !== undefined && patterns.some((p) => matchPattern(p, value)));

export interface ManagerOptions {
  docId: string;
  available: ReadonlySet<PermissionId>;
  policy: Partial<Record<PermissionId, PolicyRule>>;
  defaultPolicy: Policy;
  now?: () => number;
  auditLimit?: number;
  onRequest?: (r: PermissionRequest) => void;
  onAudit?: (e: AuditEntry) => void;
  /** Max permission prompts per minute; a denied permission is not asked again for `denyCooldownMs`; after `maxDenials` denials it is denied for the session. */
  maxRequestsPerMinute?: number; denyCooldownMs?: number; maxDenials?: number;
}

let reqSeq = 0, grantSeq = 0;

/** Per-document permission state. Host-side only (never handed to the document). */
const askKey = (p: PermissionId, scope: Scope | undefined): string => `${p}|${scope?.resource ?? ''}|${scope?.event ?? ''}`;

export class PermissionManager {
  private grants: Grant[] = [];
  private policy: Partial<Record<PermissionId, PolicyRule>>;
  private listeners = new Set<(e: GateEvent) => void>();
  private audit: AuditEntry[] = [];
  private auditSeq = 0;
  private pendingAsk = new Map<string, PermissionRequestItem>();
  private flushScheduled = false;
  private denials = new Map<string, { count: number; until: number }>();
  private askStamps: number[] = [];
  private openRequests = new Set<string>();
  /** keys (permission|resource|event) already shown in an open request: asking for the same thing again must not stack prompts */
  private openKeys = new Map<string, Set<string>>();
  /** Permissions the host revoked: even when the policy says `allow`, they need a new explicit grant. */
  private revoked = new Set<PermissionId>();
  readonly now: () => number;
  constructor(private o: ManagerOptions) {
    this.policy = { ...o.policy };
    this.now = o.now ?? (() => Date.now());
  }

  // -------- policy
  policyOf(p: PermissionId): PolicyRule { return this.policy[p] ?? this.o.defaultPolicy; }
  /** The host wrote an explicit `deny` for it (nothing overrides that). */
  isHardDenied(p: PermissionId): boolean { return this.ruleFor(p).hard; }
  setPolicy(p: PermissionId, rule: PolicyRule): void { this.policy[p] = rule; this.revoked.delete(p); this.log('policy', { permission: p, detail: JSON.stringify(rule) }); this.emit({ type: 'policy', permission: p }); }
  setOnRequest(f: ManagerOptions['onRequest']): void { this.o.onRequest = f; }
  setOnAudit(f: ManagerOptions['onAudit']): void { this.o.onAudit = f; }

  /**
   * `hard` = the host wrote an explicit `deny` for this permission (or a matching scoped rule): nothing can override it, grants included.
   * A `deny` that merely comes from `defaultPolicy` is soft: "not allowed unless the host grants it".
   */
  private ruleFor(p: PermissionId, scope?: Scope): { policy: Policy; hard: boolean } {
    const explicit = this.policy[p];
    const rule = explicit ?? this.o.defaultPolicy;
    if (typeof rule === 'string') return { policy: rule, hard: explicit !== undefined && rule === 'deny' };
    let out: Policy = rule.default ?? this.o.defaultPolicy;
    let hard = rule.default === 'deny';
    const hits: Policy[] = [];
    if (scope?.resource && rule.resources) for (const [pat, pol] of Object.entries(rule.resources)) if (matchPattern(pat, scope.resource)) hits.push(pol);
    if (scope?.event && rule.events) for (const [pat, pol] of Object.entries(rule.events)) if (matchPattern(pat, scope.event)) hits.push(pol);
    if (hits.includes('deny')) return { policy: 'deny', hard: true };       // explicit deny always prevails
    if (hits.includes('allow')) { out = 'allow'; hard = false; } else if (hits.includes('ask')) { out = 'ask'; hard = false; }
    return { policy: out, hard: hard && out === 'deny' };
  }

  // -------- decision
  /** Pure decision (no request, no use consumed, no audit). */
  decide(p: PermissionId, scope?: Scope): Decision {
    const info = PERMISSION_INFO[p];
    if (info.status === 'reserved') return { effect: 'deny', permission: p, reason: 'unavailable' };
    if (!this.o.available.has(p)) return { effect: 'deny', permission: p, reason: 'capability-missing' };
    if (p === 'render') return { effect: 'allow', permission: p, reason: 'allowed' };
    const { policy: pol, hard } = this.ruleFor(p, scope);
    if (hard) return { effect: 'deny', permission: p, reason: 'denied-by-policy' };
    const g = this.findGrant(p, scope);
    if (g) return { effect: 'allow', permission: p, reason: 'granted', grantId: g.id };
    if (pol === 'allow' && !this.revoked.has(p)) return { effect: 'allow', permission: p, reason: 'policy-allow' };
    if (pol === 'deny' || pol === 'allow') return { effect: 'deny', permission: p, reason: 'not-granted' };
    return { effect: 'ask', permission: p, reason: 'not-granted' };
  }
  private findGrant(p: PermissionId, scope?: Scope): Grant | undefined {
    const t = this.now();
    for (const g of this.grants) {
      if (g.permission !== p) continue;
      if (g.expiresAt !== undefined && g.expiresAt <= t) continue;
      if (g.uses !== undefined && g.uses <= 0) continue;
      if (g.resources && !matchAny(g.resources, scope?.resource)) continue;
      if (g.events && !matchAny(g.events, scope?.event)) continue;
      return g;
    }
    return undefined;
  }
  /** Marks one use of a (one-shot) grant. */
  consume(d: Decision): void {
    if (!d.grantId) return;
    const g = this.grants.find((x) => x.id === d.grantId);
    if (g && g.uses !== undefined) { g.uses--; if (g.uses <= 0) { this.grants = this.grants.filter((x) => x !== g); this.log('expire', { permission: g.permission, reason: 'uses exhausted' }); this.emit({ type: 'revoked', permission: g.permission }); } }
  }

  // -------- grants
  grant(p: PermissionId, o: GrantOptions = {}): Grant | null {
    if (PERMISSION_INFO[p].status === 'reserved' || !this.o.available.has(p)) { this.log('deny', { permission: p, reason: 'grant refused: permission unavailable' }); return null; }
    if (p === 'render') return null;
    if (this.ruleFor(p).hard && !o.resources && !o.events) { this.log('deny', { permission: p, reason: 'grant refused: denied by host policy' }); return null; }
    const t = this.now();
    const g: Grant = { id: `g${++grantSeq}`, permission: p, at: t, resources: o.resources, events: o.events, expiresAt: o.ttlMs !== undefined ? t + o.ttlMs : undefined, uses: o.uses, session: o.session, by: o.by, revision: o.revision, basis: o.basis };
    this.grants.push(g);
    this.revoked.delete(p);
    this.denials.delete(p);
    this.log('grant', { permission: p, scope: { resource: o.resources?.join(','), event: o.events?.join(',') }, detail: `ttl=${o.ttlMs ?? '-'} uses=${o.uses ?? '-'}` });
    this.emit({ type: 'granted', permission: p });
    return g;
  }
  /** Immediate effect: every grant for the permission is removed (the gate stops allowing it on the very next check). `deny: true` also sets the policy to deny. */
  revoke(p: PermissionId, o: { deny?: boolean; reason?: string } = {}): boolean {
    const had = this.grants.some((g) => g.permission === p);
    this.grants = this.grants.filter((g) => g.permission !== p);
    if (o.deny) this.policy[p] = 'deny';
    this.revoked.add(p);
    this.log('revoke', { permission: p, reason: o.reason });
    this.emit({ type: 'revoked', permission: p });
    return had;
  }
  revokeAll(o: { session?: string } = {}): void {
    const ps = new Set(this.grants.filter((g) => !o.session || g.session === o.session).map((g) => g.permission));
    this.grants = this.grants.filter((g) => o.session && g.session !== o.session);
    if (!o.session) for (const p of AVAILABLE_PERMISSIONS) if (p !== 'render') this.revoked.add(p);
    this.log('revoke', { reason: o.session ? `session ${o.session}` : 'all' });
    for (const p of o.session ? ps : AVAILABLE_PERMISSIONS.filter((x) => x !== 'render')) this.emit({ type: 'revoked', permission: p });
  }
  /** Removes grants whose expiry passed; returns the permissions affected. Call from the scheduler at `nextExpiry()`. */
  sweep(): PermissionId[] {
    const t = this.now(), gone = this.grants.filter((g) => g.expiresAt !== undefined && g.expiresAt <= t);
    if (!gone.length) return [];
    this.grants = this.grants.filter((g) => !gone.includes(g));
    for (const g of gone) { this.log('expire', { permission: g.permission }); this.emit({ type: 'revoked', permission: g.permission }); }
    return gone.map((g) => g.permission);
  }
  nextExpiry(): number | undefined { let m: number | undefined; for (const g of this.grants) if (g.expiresAt !== undefined && (m === undefined || g.expiresAt < m)) m = g.expiresAt; return m; }
  list(): Grant[] { const t = this.now(); return this.grants.filter((g) => (g.expiresAt === undefined || g.expiresAt > t) && (g.uses === undefined || g.uses > 0)).map((g) => ({ ...g })); }

  /**
   * After a patch/update: `req` maps permission → requirement keys of the NEW document. A grant is kept only when it is verifiably
   * still equivalent (its recorded basis covers everything the new document needs for that permission); otherwise it is invalidated.
   */
  reconcile(req: Record<string, string[]>, revision?: number): PermissionId[] {
    const dropped: PermissionId[] = [];
    this.grants = this.grants.filter((g) => {
      if (g.basis === undefined && g.revision === undefined) return true;              // host-created blanket grant without a basis: host's call
      const need = req[g.permission] ?? [];
      const covered = g.basis ? need.every((k) => g.basis!.includes(k)) : true;
      if (covered) return true;
      this.log('invalidate', { permission: g.permission, reason: `revision ${revision ?? '?'} needs more than the grant covered` });
      dropped.push(g.permission);
      return false;
    });
    for (const p of new Set(dropped)) this.emit({ type: 'revoked', permission: p });
    return dropped;
  }

  // -------- asking (host UI)
  /** Records that an effect wanted `p` while the decision was `ask`. Coalesced into one request per microtask; rate- and denial-limited. */
  ask(p: PermissionId, scope: Scope | undefined, why: string, documentNote?: string): 'queued' | 'suppressed' {
    const t = this.now();
    const d = this.denials.get(p);
    if (d && (d.count >= (this.o.maxDenials ?? 3) || d.until > t)) return 'suppressed';
    this.askStamps = this.askStamps.filter((s) => t - s < 60_000);
    if (this.askStamps.length >= (this.o.maxRequestsPerMinute ?? 6)) return 'suppressed';
    const key = askKey(p, scope);
    if (this.pendingAsk.has(key) || this.openRequests.size > 3) return 'suppressed';
    for (const ks of this.openKeys.values()) if (ks.has(key)) return 'suppressed';
    this.pendingAsk.set(key, { permission: p, risk: PERMISSION_INFO[p].risk, scope, why, documentNote: documentNote?.slice(0, 200) });
    if (!this.flushScheduled) { this.flushScheduled = true; queueMicrotask(() => this.flush()); }
    return 'queued';
  }
  private flush() {
    this.flushScheduled = false;
    const items = [...this.pendingAsk.values()]; this.pendingAsk.clear();
    if (!items.length) return;
    if (!this.o.onRequest) { this.log('request', { reason: 'no request handler', detail: items.map((i) => i.permission).join(',') }); return; }
    this.askStamps.push(this.now());
    this.makeRequest(items);
  }
  /** Builds (and delivers) a request for explicit items, e.g. the permissions a document declared. */
  requestNow(items: PermissionRequestItem[]): PermissionRequest | null {
    // everything the host's policy has not already allowed or hard-denied (a soft deny — "not unless granted" — can be requested)
    const live = items.filter((i) => this.decide(i.permission, i.scope).effect !== 'allow' && !this.isHardDenied(i.permission));
    if (!live.length || !this.o.onRequest) return null;
    return this.makeRequest(live);
  }
  private makeRequest(items: PermissionRequestItem[]): PermissionRequest {
    const id = `req${++reqSeq}`;
    let open = true;
    const self = this;
    const req: PermissionRequest = {
      id, createdAt: this.now(), docId: this.o.docId, items,
      get open() { return open; },
      approve(opts = {}) {
        if (!open) return; open = false; self.openRequests.delete(id); self.openKeys.delete(id);
        const only = opts.permissions ? new Set(opts.permissions) : null;
        for (const it of items) {
          if (only && !only.has(it.permission)) continue;
          const o: GrantOptions = { ...opts };
          delete (o as { permissions?: unknown }).permissions; delete (o as { broad?: unknown }).broad;
          if (!opts.broad) {
            if (it.scope?.resource && !o.resources) o.resources = [it.scope.resource]; else if (it.resources?.length && !o.resources) o.resources = it.resources;
            if (it.scope?.event && !o.events) o.events = [it.scope.event]; else if (it.events?.length && !o.events) o.events = it.events;
          }
          if (o.basis === undefined && !o.blanket) o.basis = it.basis;
          self.grant(it.permission, o);
        }
        self.log('approve', { detail: id });
      },
      deny(opts = {}) {
        if (!open) return; open = false; self.openRequests.delete(id); self.openKeys.delete(id);
        const t = self.now();
        for (const it of items) { const d = self.denials.get(it.permission) ?? { count: 0, until: 0 }; d.count++; d.until = t + (self.o.denyCooldownMs ?? 30_000); self.denials.set(it.permission, d); if (opts.remember) self.policy[it.permission] = 'deny'; }
        self.log('reject', { detail: id });
      },
    };
    this.openRequests.add(id);
    this.openKeys.set(id, new Set(items.map((i) => askKey(i.permission, i.scope))));
    this.log('request', { detail: items.map((i) => i.permission).join(',') });
    try { this.o.onRequest!(req); } catch { /* a faulty host UI must not break the document */ }
    return req;
  }
  resetDenials(): void { this.denials.clear(); }
  get openRequestCount(): number { return this.openRequests.size; }

  // -------- audit / events
  log(kind: string, e: { permission?: PermissionId; scope?: Scope; reason?: string; detail?: string } = {}): void {
    const entry: AuditEntry = { seq: ++this.auditSeq, t: this.now(), kind, ...e };
    this.audit.push(entry);
    if (this.audit.length > (this.o.auditLimit ?? 200)) this.audit.shift();
    try { this.o.onAudit?.(entry); } catch { /* ignore */ }
  }
  auditLog(): AuditEntry[] { return [...this.audit]; }
  subscribe(l: (e: GateEvent) => void): () => void { this.listeners.add(l); return () => this.listeners.delete(l); }
  emit(e: GateEvent): void { for (const l of [...this.listeners]) { try { l(e); } catch { /* ignore */ } } }
  dispose(): void { this.listeners.clear(); this.grants = []; this.pendingAsk.clear(); this.openRequests.clear(); this.openKeys.clear(); }
}
