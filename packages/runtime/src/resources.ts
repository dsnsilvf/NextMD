import { checkUrl, OPEN_GATE, type Gate, type ResourcePolicy } from '@nextmd/core';

export type ResourceKind = 'image' | 'video' | 'audio';
/** A resolved resource. `revoke` runs exactly once when the manager drops it (cache eviction, clear, dispose, abort): use it for `URL.revokeObjectURL`. */
export type ResolvedResource = string | { url: string; mime?: string; size?: number; revoke?: () => void };
export interface ResourceRef {
  url: string; scheme: string; kind: ResourceKind;
  /** Aborted when the resource is no longer wanted (view unmounted, timeout, cleared, disposed): stop the work and free what you allocated. */
  signal: AbortSignal;
}
/** Host-provided resolver. The runtime never touches network/filesystem itself. */
export type ResourceResolver = (ref: ResourceRef) => ResolvedResource | null | undefined | Promise<ResolvedResource | null | undefined>;
export type ResourceState = { status: 'ready'; url: string } | { status: 'pending' } | { status: 'error'; reason: string };
export interface ResourceLimits {
  /** Max declared size of a resolved resource (resolver-reported). */
  maxBytes: number;
  /** An asynchronous resolution that takes longer is aborted and reported as an error. 0 = no timeout. */
  timeoutMs: number;
  /** Resolutions running at the same time; the rest wait in a queue. */
  maxConcurrent: number;
  /** Queued + running resolutions; beyond this new references fail immediately. */
  maxPending: number;
  /** Cached results kept (oldest evicted, and revoked). */
  maxEntries: number;
  /** Max decoded pixels of an image (width × height); enforced by the renderer after decoding. */
  maxPixels: number;
}
export const DEFAULT_RESOURCE_LIMITS: ResourceLimits = { maxBytes: 10_000_000, timeoutMs: 15_000, maxConcurrent: 6, maxPending: 100, maxEntries: 300, maxPixels: 25_000_000 };

/** A scheme-less reference (`/api/x`, `logo.png`) is resolved by the browser against the HOST application's origin, with its cookies: it is network access, not inline data. */
const classOf = (scheme: string): ResourceClass => (scheme === '' || scheme === 'http' || scheme === 'https' ? 'external' : scheme === 'attachment' || scheme === 'asset' ? 'attachment' : 'inline');
const MIME_PREFIX: Record<ResourceKind, string> = { image: 'image/', video: 'video/', audio: 'audio/' };

/** external: network URLs (resources.external). attachment: host-resolved (resources.attachment). inline: data: URIs (no access to anything outside the document). */
export type ResourceClass = 'external' | 'attachment' | 'inline';
interface Entry { state: ResourceState; revoke?: () => void; ctl?: AbortController; timer?: ReturnType<typeof setTimeout>; refs: number; cls?: ResourceClass }
interface Job { k: string; url: string; scheme: string; kind: ResourceKind; resolver: ResourceResolver }

/** Resolves `https://`, `attachment://`, `asset://` and `data:` references under the host's policy, with bounded concurrency, timeouts, cancellation and revocation. */
export class ResourceManager {
  private entries = new Map<string, Entry>();
  private queue: Job[] = [];
  private running = 0;
  private waiters = new Map<string, Promise<ResourceState>>();
  private listeners = new Set<() => void>();
  private _version = 0;
  private _paused = false;
  private disposed = false;
  readonly limits: ResourceLimits;
  /** Counters for diagnostics/tests. */
  readonly stats = { started: 0, aborted: 0, revoked: 0, timeouts: 0, rejected: 0, denied: 0 };
  private gate: Gate = OPEN_GATE;
  /** Authorization for loads. Nothing is requested from a resolver, and no URL is handed to the renderer, unless the gate allows it. */
  setGate(g: Gate) { this.gate = g; }
  /** Tells watchers to look again (authorization changed: a denied resource may now load). */
  refresh() { this.notify(); }
  /** Drops (aborting / revoking) every entry of the given classes, e.g. when the permission is revoked or the document is locked. */
  dropClasses(classes: ResourceClass[]) {
    this.queue = this.queue.filter((q) => !classes.includes(classOf(q.scheme)));
    for (const [k, e] of [...this.entries]) if (e.cls && classes.includes(e.cls)) this.drop(k, e);
    this.notify();
    this.pump();
  }
  constructor(private policy: ResourcePolicy, private resolvers: Record<string, ResourceResolver> = {}, limits: Partial<ResourceLimits> = {}) {
    this.limits = { ...DEFAULT_RESOURCE_LIMITS, ...limits };
  }

  /** Changes whenever a resource settles or is dropped. Pair with `subscribe` (useSyncExternalStore). */
  get version() { return this._version; }
  subscribe = (l: () => void): (() => void) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  private notify() { this._version++; this.listeners.forEach((l) => l()); }
  get pendingCount() { return this.running + this.queue.length; }
  get size() { return this.entries.size; }

  private key(url: string, kind: ResourceKind) { return `${kind}|${url}`; }
  private validate(r: ResolvedResource | null | undefined, kind: ResourceKind): { state: ResourceState; revoke?: () => void } {
    if (r === null || r === undefined) return { state: { status: 'error', reason: 'resource not found' } };
    const o = typeof r === 'string' ? { url: r } as { url: string; mime?: string; size?: number; revoke?: () => void } : r;
    const bad = (reason: string) => ({ state: { status: 'error', reason } as ResourceState, revoke: o.revoke });   // a rejected resource is still revoked
    if (o.size !== undefined && o.size > this.limits.maxBytes) return bad(`resource exceeds ${this.limits.maxBytes} bytes`);
    if (o.mime !== undefined && !o.mime.startsWith(MIME_PREFIX[kind])) return bad(`unexpected content type ${o.mime}`);
    // the host is trusted regarding *where* a resource lives, but never for dangerous schemes
    const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(o.url)?.[1]?.toLowerCase();
    if (scheme && !['http', 'https', 'blob'].includes(scheme) && !(scheme === 'data' && checkUrl(o.url, 'media', this.policy).ok)) return bad(`resolver returned a disallowed URL scheme "${scheme}"`);
    return { state: { status: 'ready', url: o.url }, revoke: o.revoke };
  }
  private run(revoke: (() => void) | undefined) { if (!revoke) return; this.stats.revoked++; try { revoke(); } catch { /* a failing revoke must not break the document */ } }
  private drop(k: string, e: Entry) {
    if (e.timer) clearTimeout(e.timer);
    if (e.ctl && e.state.status === 'pending') { this.stats.aborted++; e.ctl.abort(); }
    this.run(e.revoke); e.revoke = undefined;
    this.entries.delete(k);
  }
  private set(k: string, state: ResourceState, revoke?: () => void) {
    const e = this.entries.get(k) ?? { state, refs: 0 };
    e.state = state; e.revoke = revoke; e.ctl = undefined; if (e.timer) { clearTimeout(e.timer); e.timer = undefined; }
    this.entries.delete(k); this.entries.set(k, e);                    // most recently used last
    // bounded cache: evict the oldest settled entries that nothing is watching
    if (this.entries.size > this.limits.maxEntries) {
      for (const [ek, ev] of this.entries) {
        if (this.entries.size <= this.limits.maxEntries) break;
        if (ek !== k && ev.state.status !== 'pending' && ev.refs === 0) this.drop(ek, ev);
      }
    }
    return e;
  }

  /** Synchronous view: ready when cached or resolvable synchronously; otherwise starts resolution (unless paused) and reports pending. */
  peek(url: string, kind: ResourceKind): ResourceState {
    const k = this.key(url, kind);
    const hit = this.entries.get(k);
    if (hit) return hit.state;
    if (this.disposed) return { status: 'error', reason: 'document destroyed' };
    const chk = checkUrl(url, 'media', this.policy);
    if (!chk.ok) return this.set(k, { status: 'error', reason: chk.reason }).state;
    const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(chk.url)?.[1]?.toLowerCase() ?? '';
    const cls = classOf(scheme);
    if (cls !== 'inline') {
      // Authorization BEFORE anything is requested: no resolver call, no queue entry, no cached error (a later grant must be able to load it).
      const d = this.gate.check(cls === 'external' ? 'resources.external' : 'resources.attachment', { resource: chk.url }, 'reactive');
      if (d.effect !== 'allow') { this.stats.denied++; return { status: 'error', reason: `not permitted (${d.reason})` }; }
    }
    const resolver = this.resolvers[scheme];
    if (!resolver) {
      if (scheme === 'attachment' || scheme === 'asset') return this.set(k, { status: 'error', reason: `no resolver registered for ${scheme}://` }).state;
      const v = this.validate(chk.url, kind); const e = this.set(k, v.state, v.revoke); e.cls = cls; return e.state;
    }
    if (this._paused) return { status: 'pending' };
    if (this.pendingCount >= this.limits.maxPending) { this.stats.rejected++; return { status: 'error', reason: 'too many pending resources' }; }
    this.entries.set(k, { state: { status: 'pending' }, refs: 0, cls });
    this.queue.push({ k, url: chk.url, scheme, kind, resolver });
    this.pump();
    return this.entries.get(k)?.state ?? { status: 'pending' };
  }

  private pump() {
    while (!this._paused && !this.disposed && this.running < this.limits.maxConcurrent && this.queue.length) this.start(this.queue.shift()!);
  }
  private start(j: Job) {
    const e = this.entries.get(j.k);
    if (!e || e.state.status !== 'pending') return;                      // dropped while queued
    const ctl = new AbortController();
    e.ctl = ctl;
    this.running++; this.stats.started++;
    let done = false;
    const finish = (r: ResolvedResource | null | undefined, err?: unknown, timeout = false) => {
      if (done) return; done = true; this.running--;
      const cur = this.entries.get(j.k);
      const stale = !cur || cur !== e || ctl.signal.aborted && !timeout;
      if (stale) { // nobody wants it any more: free what the resolver allocated
        if (r && typeof r === 'object') this.run(r.revoke);
      } else if (timeout) { this.stats.timeouts++; this.set(j.k, { status: 'error', reason: `timed out after ${this.limits.timeoutMs} ms` }); }
      else if (err !== undefined) this.set(j.k, { status: 'error', reason: err instanceof Error ? err.message : 'resolver failed' });
      else { const v = this.validate(r, j.kind); this.set(j.k, v.state, v.revoke); }
      if (!stale || timeout) this.notify();
      this.pump();
    };
    if (this.limits.timeoutMs > 0) e.timer = setTimeout(() => { ctl.abort(); finish(undefined, undefined, true); }, this.limits.timeoutMs);
    let out: ReturnType<ResourceResolver>;
    try { out = j.resolver({ url: j.url, scheme: j.scheme, kind: j.kind, signal: ctl.signal }); } catch (err) { finish(undefined, err ?? new Error('resolver failed')); return; }
    if (out instanceof Promise) out.then((r) => finish(r), (err: unknown) => finish(undefined, err ?? new Error('resolver failed')));
    else finish(out);
  }

  async resolve(url: string, kind: ResourceKind): Promise<ResourceState> {
    const s = this.peek(url, kind);
    if (s.status !== 'pending') return s;
    const k = this.key(url, kind);
    let w = this.waiters.get(k);
    if (!w) {
      w = new Promise<ResourceState>((res) => {
        const off = this.subscribe(() => {
          const e = this.entries.get(k);
          if (!e) { off(); this.waiters.delete(k); res({ status: 'error', reason: 'cancelled' }); }
          else if (e.state.status !== 'pending') { off(); this.waiters.delete(k); res(e.state); }
        });
      });
      this.waiters.set(k, w);
    }
    return w;
  }

  /** A view needs this resource. The returned function releases it; a still-pending resource nobody watches any more is aborted. */
  watch(url: string, kind: ResourceKind): () => void {
    const k = this.key(url, kind);
    const e = this.entries.get(k);
    if (e) e.refs++;
    let released = false;
    return () => {
      if (released) return; released = true;
      const cur = this.entries.get(k);
      if (!cur) return;
      cur.refs = Math.max(0, cur.refs - 1);
      if (cur.refs === 0 && cur.state.status === 'pending') { this.queue = this.queue.filter((q) => q.k !== k); this.drop(k, cur); this.notify(); this.pump(); }
    };
  }

  /** Pauses starting new resolutions (suspended documents). Running ones finish; queued ones wait for `setPaused(false)`. */
  setPaused(p: boolean) { if (this._paused === p) return; this._paused = p; if (!p) { this.pump(); this.notify(); } }
  get paused() { return this._paused; }

  /** Aborts everything in flight, revokes every URL and forgets all results (e.g. when attachments change). */
  clear() {
    this.queue = [];
    for (const [k, e] of [...this.entries]) this.drop(k, e);
    this.notify();
  }
  dispose() {
    this.disposed = true;
    this.clear();
    this.resolvers = {};
    this.listeners.clear();
    this.waiters.clear();
  }
}
