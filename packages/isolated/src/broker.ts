/** Capability Broker: the only way an isolated document causes anything privileged. Deny-by-default, scoped, rate-limited, audited. */
export type Lifecycle = 'active' | 'suspended' | 'locked' | 'destroyed';
export interface CapContext { documentId: string; instanceId: string; userId?: string; lifecycle: () => Lifecycle }
export interface CapError { code: 'unknown' | 'denied' | 'invalid' | 'rate' | 'lifecycle' | 'cancelled' | 'failed'; message: string }
export type CapResult<R = unknown> = { ok: true; data: R } | { ok: false; error: CapError };
export interface CapabilityDef<P = unknown, R = unknown> {
  name: string;
  /** Returns an error message when `params` are invalid. Runs BEFORE authorization is consulted for scope. */
  validate(params: unknown): string | null;
  /** Scope string a grant must cover (e.g. an event name or an origin). Default "*". */
  scopeOf?(params: P): string;
  /** Max calls per second per instance (default 20). */
  ratePerSecond?: number;
  handler(ctx: CapContext, params: P, signal: AbortSignal): R | Promise<R>;
}
export interface AuditEntry { ts: number; documentId: string; instanceId: string; capability: string; scope: string; outcome: 'ok' | CapError['code'] }

export class CapabilityBroker {
  private defs = new Map<string, CapabilityDef>();
  private grants = new Map<string, Set<string>>();     // key: instanceId|* → "cap:scope"
  private denies = new Set<string>();                    // hard denies ("cap:scope", all instances)
  private windows = new Map<string, number[]>();
  private inflight = new Map<string, Set<AbortController>>();
  constructor(private audit?: (e: AuditEntry) => void, private now: () => number = () => Date.now()) {}

  register<P, R>(def: CapabilityDef<P, R>): this {
    if (!/^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)+$/.test(def.name)) throw new Error(`invalid capability name ${def.name}`);
    this.defs.set(def.name, def as CapabilityDef); return this;
  }
  has(name: string) { return this.defs.has(name); }
  names() { return [...this.defs.keys()]; }
  /** Grants `name` for `scope` ("*" = any scope) to one instance, or to every instance when `instanceId` is omitted. */
  grant(name: string, scope = '*', instanceId = '*') { let s = this.grants.get(instanceId); if (!s) this.grants.set(instanceId, s = new Set()); s.add(`${name}:${scope}`); }
  revoke(name: string, scope = '*', instanceId = '*') { this.grants.get(instanceId)?.delete(`${name}:${scope}`); }
  /** Hard deny: wins over every grant. */
  deny(name: string, scope = '*') { this.denies.add(`${name}:${scope}`); }
  revokeAll(instanceId: string) { this.grants.delete(instanceId); this.cancel(instanceId); this.windows.delete(instanceId); }
  cancel(instanceId: string) { for (const c of this.inflight.get(instanceId) ?? []) c.abort(); this.inflight.delete(instanceId); }

  private allowed(inst: string, name: string, scope: string): boolean {
    if (this.denies.has(`${name}:*`) || this.denies.has(`${name}:${scope}`)) return false;
    for (const k of [inst, '*']) { const s = this.grants.get(k); if (s && (s.has(`${name}:*`) || s.has(`${name}:${scope}`))) return true; }
    return false;
  }
  async request(ctx: CapContext, name: string, params: unknown): Promise<CapResult> {
    const done = (r: CapResult, scope: string, outcome: AuditEntry['outcome']): CapResult => { this.audit?.({ ts: this.now(), documentId: ctx.documentId, instanceId: ctx.instanceId, capability: name, scope, outcome }); return r; };
    const fail = (code: CapError['code'], message: string, scope = '*') => done({ ok: false, error: { code, message } }, scope, code);
    const def = Object.hasOwn(Object.fromEntries(this.defs), name) ? this.defs.get(name) : undefined;
    if (!def) return fail('unknown', `unknown capability`);
    if (ctx.lifecycle() !== 'active') return fail('lifecycle', `instance is ${ctx.lifecycle()}`);
    const bad = def.validate(params); if (bad) return fail('invalid', bad);
    const scope = def.scopeOf?.(params as never) ?? '*';
    if (!this.allowed(ctx.instanceId, name, scope)) return fail('denied', 'capability not granted', scope);
    const t = this.now(), w = (this.windows.get(ctx.instanceId + name) ?? []).filter((x) => t - x < 1000);
    if (w.length >= (def.ratePerSecond ?? 20)) { this.windows.set(ctx.instanceId + name, w); return fail('rate', 'rate limit', scope); }
    w.push(t); this.windows.set(ctx.instanceId + name, w);
    const ctl = new AbortController(); let set = this.inflight.get(ctx.instanceId); if (!set) this.inflight.set(ctx.instanceId, set = new Set()); set.add(ctl);
    try {
      const data = await def.handler(ctx, params as never, ctl.signal);
      if (ctl.signal.aborted) return fail('cancelled', 'cancelled', scope);
      return done({ ok: true, data }, scope, 'ok');
    } catch (e) { return fail(ctl.signal.aborted ? 'cancelled' : 'failed', e instanceof Error ? e.message.slice(0, 200) : 'failed', scope); }
    finally { set.delete(ctl); }
  }
}

export { DEFAULT_RESOURCE_POLICY, ResourceBroker, checkResourceUrl, type ResourcePolicyV2 } from '@nextmd/core';
