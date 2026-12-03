import { checkUrl, type ResourcePolicy } from '@nextmd/core';

export type ResourceKind = 'image' | 'video' | 'audio';
export type ResolvedResource = string | { url: string; mime?: string; size?: number };
export interface ResourceRef { url: string; scheme: string; kind: ResourceKind }
/** Host-provided resolver. The runtime never touches network/filesystem itself. */
export type ResourceResolver = (ref: ResourceRef) => ResolvedResource | null | undefined | Promise<ResolvedResource | null | undefined>;
export type ResourceState = { status: 'ready'; url: string } | { status: 'pending' } | { status: 'error'; reason: string };
export interface ResourceLimits { maxBytes: number }

const MIME_PREFIX: Record<ResourceKind, string> = { image: 'image/', video: 'video/', audio: 'audio/' };

/** Resolves `https://`, `attachment://`, `asset://` and `data:` references under the host's policy. */
export class ResourceManager {
  private cache = new Map<string, ResourceState>();
  private pending = new Map<string, Promise<ResourceState>>();
  constructor(private policy: ResourcePolicy, private resolvers: Record<string, ResourceResolver> = {}, private limits: ResourceLimits = { maxBytes: 10_000_000 }) {}

  private key(url: string, kind: ResourceKind) { return `${kind}|${url}`; }
  private final(r: ResolvedResource | null | undefined, kind: ResourceKind): ResourceState {
    if (r === null || r === undefined) return { status: 'error', reason: 'resource not found' };
    const o = typeof r === 'string' ? { url: r } : r;
    if (o.size !== undefined && o.size > this.limits.maxBytes) return { status: 'error', reason: `resource exceeds ${this.limits.maxBytes} bytes` };
    if (o.mime !== undefined && !o.mime.startsWith(MIME_PREFIX[kind])) return { status: 'error', reason: `unexpected content type ${o.mime}` };
    // the host is trusted regarding *where* a resource lives, but never for dangerous schemes
    const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(o.url)?.[1]?.toLowerCase();
    if (scheme && !['http', 'https', 'blob'].includes(scheme) && !(scheme === 'data' && checkUrl(o.url, 'media', this.policy).ok)) return { status: 'error', reason: `resolver returned a disallowed URL scheme "${scheme}"` };
    return { status: 'ready', url: o.url };
  }

  /** Synchronous view: ready when cached or resolvable synchronously; otherwise starts resolution and reports pending. */
  peek(url: string, kind: ResourceKind): ResourceState {
    const k = this.key(url, kind);
    const hit = this.cache.get(k);
    if (hit) return hit;
    const chk = checkUrl(url, 'media', this.policy);
    if (!chk.ok) return this.cache.set(k, { status: 'error', reason: chk.reason }).get(k)!;
    const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(chk.url)?.[1]?.toLowerCase() ?? '';
    const resolver = this.resolvers[scheme];
    if (!resolver) {
      if (scheme === 'attachment' || scheme === 'asset') return this.cache.set(k, { status: 'error', reason: `no resolver registered for ${scheme}://` }).get(k)!;
      return this.cache.set(k, this.final(chk.url, kind)).get(k)!;
    }
    let out: ReturnType<ResourceResolver>;
    try { out = resolver({ url: chk.url, scheme, kind }); } catch (e) { return this.cache.set(k, { status: 'error', reason: e instanceof Error ? e.message : 'resolver failed' }).get(k)!; }
    if (out instanceof Promise) {
      if (!this.pending.has(k)) this.pending.set(k, out.then((r) => this.final(r, kind), (e: unknown) => ({ status: 'error', reason: e instanceof Error ? e.message : 'resolver failed' }) as ResourceState).then((s) => { this.cache.set(k, s); this.pending.delete(k); return s; }));
      return { status: 'pending' };
    }
    return this.cache.set(k, this.final(out, kind)).get(k)!;
  }
  async resolve(url: string, kind: ResourceKind): Promise<ResourceState> {
    const s = this.peek(url, kind);
    return s.status === 'pending' ? this.pending.get(this.key(url, kind)) ?? s : s;
  }
  /** Drops cached results (e.g. when attachments change). */
  clear() { this.cache.clear(); }
  dispose() { this.cache.clear(); this.pending.clear(); this.resolvers = {}; }
}
