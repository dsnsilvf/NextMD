import { describe, expect, it } from 'vitest';
import { CapabilityBroker, ResourceBroker, checkResourceUrl, DEFAULT_RESOURCE_POLICY, validate, checkData, registerDefaultCapabilities } from '@nextmd/isolated';

const ctx = (state: 'active' | 'locked' | 'suspended' | 'destroyed' = 'active', id = 'i1') => ({ documentId: 'd', instanceId: id, lifecycle: () => state });
const cfg = { profile: 'untrusted', surface: { type: 'panel', width: 100, height: 100 } };

describe('protocol validation (property: hostile messages are rejected, valid ones accepted)', () => {
  const E = { inst: 'i1', lastSeq: 0 };
  const base = { v: 1, inst: 'i1', seq: 1 };
  it('accepts well-formed messages', () => {
    expect(validate({ ...base, t: 'init', source: 'x', config: cfg }, 'h2g', E).ok).toBe(true);
    expect(validate({ ...base, t: 'emit', requestId: '1', name: 'a.b', payload: { x: [1, 'y', null] } }, 'g2h', E).ok).toBe(true);
  });
  it.each([
    ['null', null], ['array', []], ['wrong version', { ...base, v: 2, t: 'ping', n: 1 }], ['wrong instance', { ...base, inst: 'x', t: 'ping', n: 1 }],
    ['replayed seq', { ...base, seq: 0, t: 'ping', n: 1 }], ['float seq', { ...base, seq: 1.5, t: 'ping', n: 1 }],
    ['unknown type', { ...base, t: 'exec' }], ['wrong direction', { ...base, t: 'emit', requestId: '1', name: 'a.b' }],
    ['bad config', { ...base, t: 'init', source: 'x', config: { ...cfg, profile: 'trusted' } }], ['NaN', { ...base, t: 'ping', n: NaN }],
    ['oversize', { ...base, t: 'patch', text: 'a'.repeat(300_000) }], ['function payload', { ...base, t: 'ping', n: () => 1 }],
  ])('rejects %s', (_n, msg) => { expect(validate(msg, 'h2g', E).ok).toBe(false); });
  it('rejects prototype pollution keys, class instances, deep and wide structures', () => {
    expect(checkData(JSON.parse('{"__proto__":{"a":1}}')).ok).toBe(false);
    expect(checkData(new Date()).ok).toBe(false);
    let deep: unknown = 1; for (let i = 0; i < 40; i++) deep = { a: deep };
    expect(checkData(deep).ok).toBe(false);
    expect(checkData(Array.from({ length: 5000 }, (_, i) => i)).ok).toBe(false);
  });
  it('fuzz (seeded): arbitrary values never throw and are never accepted unless structurally valid', () => {
    let s = 20261204; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
    const gen = (d = 0): unknown => { const r = rnd(); if (d > 4 || r < 0.2) return [1, 'x', null, true, NaN, undefined, -1, 1e999][Math.floor(rnd() * 8)]; if (r < 0.5) return Array.from({ length: Math.floor(rnd() * 4) }, () => gen(d + 1)); return Object.fromEntries(['v', 'inst', 'seq', 't', 'n', 'name', 'source', 'config', 'payload'].filter(() => rnd() < 0.5).map((k) => [k, gen(d + 1)])); };
    let accepted = 0;
    for (let i = 0; i < 5000; i++) { const m = gen(); const dir = i % 2 ? 'h2g' : 'g2h'; const v = validate(m, dir, E); if (v.ok) { accepted++; const o = m as { v: number; inst: string; seq: number }; expect(o.v).toBe(1); expect(o.inst).toBe('i1'); expect(o.seq).toBeGreaterThan(0); } }
    expect(accepted).toBeLessThan(5000);
  });
});

describe('Capability Broker', () => {
  const mk = () => { const audit: string[] = []; const b = new CapabilityBroker((a) => audit.push(`${a.capability}:${a.scope}:${a.outcome}`)); const calls: unknown[] = []; registerDefaultCapabilities(b, new ResourceBroker(), (e) => { calls.push(e.name); return 'ok'; }); return { b, audit, calls }; };
  it('is deny-by-default, scoped, and revocable; hard deny beats grants', async () => {
    const { b, calls } = mk();
    expect((await b.request(ctx(), 'events.emit', { name: 'a.b', payload: {} })).ok).toBe(false);
    b.grant('events.emit', 'a.b', 'i1');
    expect((await b.request(ctx(), 'events.emit', { name: 'a.b', payload: {} })).ok).toBe(true);
    expect((await b.request(ctx(), 'events.emit', { name: 'a.c', payload: {} })).ok).toBe(false);          // other scope
    expect((await b.request(ctx('active', 'i2'), 'events.emit', { name: 'a.b', payload: {} })).ok).toBe(false); // other instance
    b.revoke('events.emit', 'a.b', 'i1');
    expect((await b.request(ctx(), 'events.emit', { name: 'a.b', payload: {} })).ok).toBe(false);
    b.grant('events.emit'); b.deny('events.emit', 'a.b');
    expect((await b.request(ctx(), 'events.emit', { name: 'a.b', payload: {} })).ok).toBe(false);
    expect(calls).toEqual(['a.b']);
  });
  it('validates params, unknown names (incl. prototype names), lifecycle, rate and audits everything', async () => {
    const { b, audit } = mk(); b.grant('events.emit');
    const codes = async (name: string, p: unknown, st: 'active' | 'locked' | 'suspended' | 'destroyed' = 'active') => { const r = await b.request(ctx(st), name, p); return r.ok ? 'ok' : r.error.code; };
    expect(await codes('constructor', {})).toBe('unknown'); expect(await codes('__proto__', {})).toBe('unknown');
    expect(await codes('events.emit', { name: '<x>' })).toBe('invalid');
    expect(await codes('events.emit', { name: 'a.b' }, 'locked')).toBe('lifecycle');
    expect(await codes('events.emit', { name: 'a.b' }, 'destroyed')).toBe('lifecycle');
    let ok = 0, rate = 0; for (let i = 0; i < 40; i++) { const c = await codes('events.emit', { name: 'a.b' }); if (c === 'ok') ok++; if (c === 'rate') rate++; }
    expect(ok).toBe(20); expect(rate).toBe(20);
    expect(audit.length).toBeGreaterThan(40);
  });
  it('revokeAll cancels in-flight work', async () => {
    const b = new CapabilityBroker(); let aborted = false;
    b.register({ name: 'x.slow', validate: () => null, handler: (_c, _p, sig: AbortSignal) => new Promise((_r, rej) => sig.addEventListener('abort', () => { aborted = true; rej(new Error('abort')); })) });
    b.grant('x.slow'); const p = b.request(ctx(), 'x.slow', {}); b.revokeAll('i1');
    const r = await p; expect(aborted).toBe(true); expect(r.ok).toBe(false);
  });
});

describe('Resource Broker', () => {
  const P = { ...DEFAULT_RESOURCE_POLICY };
  it.each([['logo.png'], ['/api/x'], ['//evil.test/x.png'], ['http://a.test/x.png'], ['https://user:pw@a.test/x'], ['https://127.0.0.1/x'], ['https://10.0.0.5/x'], ['https://[::1]/x'], ['https://localhost/x'], ['javascript:alert(1)'], ['data:image/png;base64,AAAA'], ['file:///etc/passwd'], ['https://169.254.169.254/latest']])('denies %s', (u) => { expect(checkResourceUrl(u, P).ok).toBe(false); });
  it('allows public https and honours an origin allowlist', () => {
    expect(checkResourceUrl('https://cdn.example/x.png', P).ok).toBe(true);
    expect(checkResourceUrl('https://other.example/x.png', { ...P, origins: ['https://cdn.example'] }).ok).toBe(false);
  });
  const mkFetch = (res: Partial<{ status: number; type: string; ct: string; len: string; body: Uint8Array }>): typeof fetch => (async () => ({ ok: (res.status ?? 200) < 300, status: res.status ?? 200, type: res.type ?? 'basic', headers: { get: (k: string) => (k === 'content-type' ? res.ct ?? 'image/png' : k === 'content-length' ? res.len ?? null : null) }, body: { getReader: () => { let done = false; return { read: async () => (done ? { done: true, value: undefined } : ((done = true), { done: false, value: res.body ?? new Uint8Array([1, 2, 3]) })) }; } } })) as never;
  it('enforces content type, size, redirects and per-instance count', async () => {
    const get = (f: typeof fetch, p = P) => new ResourceBroker(p, f).get('i', 'https://cdn.example/x', 'image');
    expect((await get(mkFetch({}))).mime).toBe('image/png');
    await expect(get(mkFetch({ ct: 'text/html' }))).rejects.toThrow(/content type/);
    await expect(get(mkFetch({ len: '99999999' }))).rejects.toThrow(/too large/);
    await expect(get(mkFetch({ body: new Uint8Array(5000) }), { ...P, maxBytes: 100 })).rejects.toThrow(/too large/);
    await expect(get(mkFetch({ status: 302 }))).rejects.toThrow(/redirect/);
    await expect(get(mkFetch({ type: 'opaqueredirect', status: 0 }))).rejects.toThrow(/redirect/);
    const rb = new ResourceBroker({ ...P, maxCount: 2 }, mkFetch({ })); await rb.get('i', 'https://cdn.example/a', 'image'); await rb.get('i', 'https://cdn.example/b', 'image');
    await expect(rb.get('i', 'https://cdn.example/c', 'image')).rejects.toThrow(/count/);
  });
});
