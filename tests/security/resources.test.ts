import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_POLICY, checkUrl, isPrivateHost } from '@nextmd/core';
import { ResourceManager, type ResourceRef } from '@nextmd/runtime';

const pol = (o = {}) => ({ ...DEFAULT_POLICY, ...o });
const tick = () => new Promise((r) => setTimeout(r, 0));
const deferred = () => { let res!: (v: unknown) => void; const p = new Promise<any>((r) => { res = r; }); return { p, res }; };

describe('origin control', () => {
  it('allowExternal never means "my own machine or network": private/loopback/link-local names are blocked unless listed', () => {
    const external = pol({ allowExternal: true });
    for (const u of ['http://localhost/x.png', 'http://127.0.0.1/x.png', 'http://[::1]/x.png', 'http://192.168.0.1/x.png', 'http://10.0.0.5/x.png', 'http://172.20.1.1/x.png', 'http://169.254.169.254/latest/meta-data', 'http://2130706433/x.png', 'http://0x7f.1/x.png', 'http://printer.local/x.png', 'http://intranet/x.png', 'http://[::ffff:127.0.0.1]/x.png', 'http://[fd00::1]/x.png', 'http://100.64.0.1/x.png'])
      expect(checkUrl(u, 'media', external).ok, u).toBe(false);
    expect(checkUrl('https://cdn.example.com/x.png', 'media', external).ok).toBe(true);
    expect(checkUrl('http://localhost:3000/x.png', 'media', pol({ allowExternal: true, allowedHosts: ['localhost'] })).ok).toBe(true);
    expect(isPrivateHost('8.8.8.8')).toBe(false);
  });
  it('external resources stay blocked by default; data: only base64 raster, within the byte limit', () => {
    expect(checkUrl('https://example.com/x.png', 'media', pol()).ok).toBe(false);
    expect(checkUrl('data:image/svg+xml;base64,PHN2Zz4=', 'media', pol()).ok).toBe(false);
    expect(checkUrl('data:image/png;base64,' + 'A'.repeat(400_000), 'media', pol()).ok).toBe(false);
    expect(checkUrl('data:text/html;base64,PGI+', 'media', pol()).ok).toBe(false);
    expect(checkUrl('attachment://a/../b', 'media', pol()).ok).toBe(false);
  });
});

describe('ResourceManager: bounded, cancellable, revocable', () => {
  const mk = (resolvers: Record<string, (r: ResourceRef) => any>, limits = {}) => new ResourceManager(pol(), resolvers, limits);

  it('async resolution settles through subscribe(); the same reference is resolved once', async () => {
    const d = deferred(); const calls = vi.fn(() => d.p);
    const m = mk({ asset: calls });
    const seen = vi.fn(); m.subscribe(seen);
    expect(m.peek('asset://x', 'image')).toEqual({ status: 'pending' });
    expect(m.peek('asset://x', 'image')).toEqual({ status: 'pending' });
    expect(calls).toHaveBeenCalledTimes(1);
    d.res('https://ok/x.png'); await tick();
    expect(m.peek('asset://x', 'image')).toEqual({ status: 'ready', url: 'https://ok/x.png' });
    expect(seen).toHaveBeenCalled();
  });
  it('MIME, size and scheme are enforced on what the resolver returns', async () => {
    const m = mk({ asset: (r) => (r.url.endsWith('mime') ? { url: 'https://a/x', mime: 'text/html' } : r.url.endsWith('big') ? { url: 'https://a/x', size: 99_999_999 } : r.url.endsWith('js') ? 'javascript:alert(1)' : 'https://a/ok.png') });
    expect(m.peek('asset://mime', 'image')).toMatchObject({ status: 'error' });
    expect(m.peek('asset://big', 'image')).toMatchObject({ status: 'error', reason: expect.stringContaining('exceeds') });
    expect(m.peek('asset://js', 'image')).toMatchObject({ status: 'error', reason: expect.stringContaining('disallowed') });
    expect(m.peek('asset://ok', 'image').status).toBe('ready');
  });
  it('timeouts abort the resolver (signal) and report an error', async () => {
    let sig!: AbortSignal;
    const m = mk({ asset: (r) => { sig = r.signal; return new Promise(() => undefined); } }, { timeoutMs: 20 });
    m.peek('asset://slow', 'image');
    await new Promise((r) => setTimeout(r, 60));
    expect(sig.aborted).toBe(true);
    expect(m.peek('asset://slow', 'image')).toMatchObject({ status: 'error', reason: expect.stringContaining('timed out') });
    expect(m.stats.timeouts).toBe(1); expect(m.pendingCount).toBe(0);
  });
  it('concurrency is capped and the queue is bounded', async () => {
    const ds = Array.from({ length: 10 }, () => deferred()); let i = 0;
    const m = mk({ asset: () => ds[i++]!.p }, { maxConcurrent: 2, maxPending: 5 });
    for (let k = 0; k < 5; k++) m.peek(`asset://${k}`, 'image');
    expect(m.stats.started).toBe(2);
    expect(m.peek('asset://6', 'image')).toMatchObject({ status: 'error', reason: expect.stringContaining('too many') });
    ds[0]!.res('https://a/0.png'); await tick();
    expect(m.stats.started).toBe(3);                                    // next queued one started
  });
  it('releasing a watched pending resource aborts it; revoke runs once per dropped resource (clear, dispose, eviction, late result)', async () => {
    let sig!: AbortSignal; const never = new Promise<any>(() => undefined);
    const m = mk({ asset: (r) => { sig = r.signal; return never; } });
    m.peek('asset://p', 'image'); const release = m.watch('asset://p', 'image');
    release(); release();
    expect(sig.aborted).toBe(true); expect(m.stats.aborted).toBe(1);

    const revoke = vi.fn();
    const m2 = mk({ asset: () => ({ url: 'blob:https://x/1', mime: 'image/png', revoke }) });
    m2.peek('asset://a', 'image'); m2.clear(); m2.clear();
    expect(revoke).toHaveBeenCalledTimes(1);

    const r3 = vi.fn(); const m3 = mk({ asset: (r) => ({ url: `blob:https://x/${r.url.length}`, revoke: r3 }) }, { maxEntries: 2 });
    for (const k of ['a', 'b', 'c', 'd']) m3.peek(`asset://${k}`, 'image');
    expect(m3.size).toBeLessThanOrEqual(2); expect(r3).toHaveBeenCalledTimes(2);   // oldest evicted → revoked
    m3.dispose(); expect(r3).toHaveBeenCalledTimes(4);

    const r4 = vi.fn(); const d = deferred(); const m4 = mk({ asset: () => d.p });
    m4.peek('asset://late', 'image'); m4.dispose(); d.res({ url: 'blob:https://x/late', revoke: r4 }); await tick();
    expect(r4).toHaveBeenCalledTimes(1);                                // result arrived after destroy: freed immediately, never shown
    expect(m4.peek('asset://late', 'image')).toMatchObject({ status: 'error' });
  });
  it('a paused manager (suspended document) starts nothing new and resumes later', async () => {
    const calls = vi.fn(() => 'https://a/x.png');
    const m = mk({ asset: calls });
    m.setPaused(true);
    expect(m.peek('asset://x', 'image')).toEqual({ status: 'pending' }); expect(calls).not.toHaveBeenCalled();
    m.setPaused(false);
    expect(m.peek('asset://x', 'image').status).toBe('ready'); expect(calls).toHaveBeenCalledTimes(1);
  });
  it('a resolver that throws or rejects is an error state, not an exception', async () => {
    const m = mk({ asset: (r) => { if (r.url.endsWith('t')) throw new Error('boom'); return Promise.reject(new Error('nope')); } });
    expect(m.peek('asset://t', 'image')).toMatchObject({ status: 'error', reason: 'boom' });
    m.peek('asset://r', 'image'); await tick();
    expect(m.peek('asset://r', 'image')).toMatchObject({ status: 'error', reason: 'nope' });
  });
});
