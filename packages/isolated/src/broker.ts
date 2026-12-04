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

/** Resource Broker policy + fetcher. Relative, protocol-relative and scheme-less references never reach the host origin. */
export interface ResourcePolicyV2 {
  schemes: string[];                 // default ['https']
  origins?: string[];                // exact origins ("https://cdn.example"); omitted = any public https host
  maxBytes: number; maxCount: number; timeoutMs: number;
  mime: Record<'image' | 'video' | 'audio', RegExp[]>;
  allowPrivateAddresses?: boolean;
}
export const DEFAULT_RESOURCE_POLICY: ResourcePolicyV2 = {
  schemes: ['https'], maxBytes: 4 * 1024 * 1024, maxCount: 64, timeoutMs: 8000,
  mime: { image: [/^image\/(png|jpe?g|gif|webp|avif)$/], video: [/^video\/(mp4|webm)$/], audio: [/^audio\/(mpeg|ogg|wav|webm)$/] },
};
const PRIVATE = /^(localhost|.*\.localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1?\]?$|\[?f[cd][0-9a-f]{2}:|\[?fe80:)/i;

export function checkResourceUrl(raw: string, p: ResourcePolicyV2): { ok: true; url: URL } | { ok: false; reason: string } {
  if (/^\s*\/\//.test(raw)) return { ok: false, reason: 'protocol-relative reference' };
  let u: URL; try { u = new URL(raw); } catch { return { ok: false, reason: 'not an absolute URL' }; }
  const scheme = u.protocol.slice(0, -1);
  if (!p.schemes.includes(scheme)) return { ok: false, reason: `scheme ${scheme} not allowed` };
  if (u.username || u.password) return { ok: false, reason: 'credentials in URL' };
  if (p.origins && !p.origins.includes(u.origin)) return { ok: false, reason: 'origin not allowed' };
  if (!p.allowPrivateAddresses && PRIVATE.test(u.hostname)) return { ok: false, reason: 'private address' };
  return { ok: true, url: u };
}

export class ResourceBroker {
  private counts = new Map<string, number>();
  constructor(private policy: ResourcePolicyV2 = DEFAULT_RESOURCE_POLICY, private fetcher: typeof fetch = (...a) => fetch(...a)) {}
  release(instanceId: string) { this.counts.delete(instanceId); }
  async get(instanceId: string, rawUrl: string, kind: 'image' | 'video' | 'audio', signal?: AbortSignal): Promise<{ mime: string; bytes: ArrayBuffer }> {
    const p = this.policy, c = checkResourceUrl(rawUrl, p);
    if (!c.ok) throw new Error(c.reason);
    const n = (this.counts.get(instanceId) ?? 0) + 1;
    if (n > p.maxCount) throw new Error('resource count limit');
    this.counts.set(instanceId, n);
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), p.timeoutMs);
    signal?.addEventListener('abort', () => ctl.abort(), { once: true });
    try {
      const res = await this.fetcher(c.url.href, { credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'manual', cache: 'no-store', mode: 'cors', signal: ctl.signal });
      if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) throw new Error('redirects are not followed');
      if (!res.ok) throw new Error(`status ${res.status}`);
      const mime = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
      if (!p.mime[kind].some((r) => r.test(mime))) throw new Error(`content type ${mime || 'unknown'} not allowed`);
      const declared = Number(res.headers.get('content-length') ?? 0);
      if (declared > p.maxBytes) throw new Error('resource too large');
      const reader = res.body?.getReader(); const chunks: Uint8Array[] = []; let total = 0;
      if (!reader) throw new Error('no body');
      for (;;) { const { done, value } = await reader.read(); if (done) break; total += value.byteLength; if (total > p.maxBytes) { ctl.abort(); throw new Error('resource too large'); } chunks.push(value); }
      const out = new Uint8Array(total); let o = 0; for (const ch of chunks) { out.set(ch, o); o += ch.byteLength; }
      return { mime, bytes: out.buffer };
    } finally { clearTimeout(timer); }
  }
}
