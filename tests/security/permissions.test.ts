import { describe, expect, it } from 'vitest';
import { AVAILABLE_PERMISSIONS, PermissionManager, matchPattern, type PermissionRequest } from '@nextmd/core';

let t = 1000;
const mk = (policy: ConstructorParameters<typeof PermissionManager>[0]['policy'] = {}, extra: Partial<ConstructorParameters<typeof PermissionManager>[0]> = {}) =>
  new PermissionManager({ docId: 'd', available: new Set(AVAILABLE_PERMISSIONS), policy, defaultPolicy: 'ask', now: () => t, ...extra });

describe('PermissionManager decisions', () => {
  it('render is always allowed; reserved permissions can never be granted', () => {
    const m = mk({ storage: 'allow', navigation: 'allow' });
    expect(m.decide('render').effect).toBe('allow');
    expect(m.decide('storage')).toMatchObject({ effect: 'deny', reason: 'unavailable' });
    expect(m.grant('navigation')).toBeNull();
    expect(m.decide('navigation').effect).toBe('deny');
  });
  it('default policy applies; grant turns ask into allow; revoke is immediate', () => {
    const m = mk();
    expect(m.decide('state.write').effect).toBe('ask');
    m.grant('state.write');
    expect(m.decide('state.write')).toMatchObject({ effect: 'allow', reason: 'granted' });
    m.revoke('state.write');
    expect(m.decide('state.write').effect).toBe('ask');
  });
  it('an explicit deny wins over a grant, and over a more specific allow rule', () => {
    const m = mk({ 'events.external': { default: 'allow', events: { 'pay.*': 'deny', 'pay.ok': 'allow' } } });
    expect(m.decide('events.external', { event: 'chat.send' }).effect).toBe('allow');
    expect(m.decide('events.external', { event: 'pay.ok' }).effect).toBe('deny');
    const d = mk({ timer: 'deny' });
    expect(d.grant('timer')).toBeNull();
    d.setPolicy('timer', 'allow'); d.grant('timer'); d.setPolicy('timer', 'deny');
    expect(d.decide('timer').effect).toBe('deny');
  });
  it('grants can be scoped to a resource or event', () => {
    const m = mk();
    m.grant('resources.external', { resources: ['https://cdn.example.com'] });
    expect(m.decide('resources.external', { resource: 'https://cdn.example.com/a.png' }).effect).toBe('allow');
    expect(m.decide('resources.external', { resource: 'https://evil.example.net/a.png' }).effect).toBe('ask');
    expect(m.decide('resources.external').effect).toBe('ask');
  });
  it('expiry, one-shot uses and sweep', () => {
    const m = mk();
    m.grant('timer', { ttlMs: 100 });
    expect(m.decide('timer').effect).toBe('allow');
    expect(m.nextExpiry()).toBe(t + 100);
    t += 101;
    expect(m.decide('timer').effect).toBe('ask');
    expect(m.sweep()).toEqual(['timer']);
    m.grant('media.play', { uses: 1 });
    const d = m.decide('media.play'); expect(d.effect).toBe('allow'); m.consume(d);
    expect(m.decide('media.play').effect).toBe('ask');
  });
  it('permissions the platform does not support are denied even if granted', () => {
    const m = new PermissionManager({ docId: 'd', available: new Set(['render']), policy: { timer: 'allow' }, defaultPolicy: 'allow' });
    expect(m.decide('timer')).toMatchObject({ effect: 'deny', reason: 'capability-missing' });
    expect(m.grant('timer')).toBeNull();
  });
  it('revokeAll by session only drops that session', () => {
    const m = mk();
    m.grant('timer', { session: 's1' }); m.grant('animation', { session: 's2' });
    m.revokeAll({ session: 's1' });
    expect(m.decide('timer').effect).toBe('ask'); expect(m.decide('animation').effect).toBe('allow');
    m.revokeAll();
    expect(m.list()).toEqual([]);
  });
  it('audit log is bounded and records grant/revoke', () => {
    const m = mk({}, { auditLimit: 5 });
    for (let i = 0; i < 20; i++) { m.grant('timer'); m.revoke('timer'); }
    const a = m.auditLog(); expect(a.length).toBe(5); expect(a.at(-1)!.kind).toBe('revoke');
  });
  it('subscribers are told about grants and revocations; a throwing listener does not break others', () => {
    const m = mk(); const seen: string[] = [];
    m.subscribe(() => { throw new Error('x'); });
    m.subscribe((e) => seen.push(`${e.type}:${e.permission}`));
    m.grant('timer'); m.revoke('timer');
    expect(seen).toEqual(['granted:timer', 'revoked:timer']);
  });
});

describe('PermissionManager requests', () => {
  const flush = () => new Promise<void>((r) => queueMicrotask(r));
  it('coalesces asks into one request; approve grants scoped to the requested resource', async () => {
    const reqs: PermissionRequest[] = [];
    const m = mk({}, { onRequest: (r) => reqs.push(r) });
    m.ask('resources.external', { resource: 'https://a.example.com/x' }, 'image');
    m.ask('resources.external', { resource: 'https://a.example.com/x' }, 'image');
    m.ask('timer', undefined, 'tick', 'Totally safe <script>');
    await flush();
    expect(reqs.length).toBe(1);
    expect(reqs[0]!.items.map((i) => i.permission).sort()).toEqual(['resources.external', 'timer']);
    reqs[0]!.approve();
    expect(m.decide('resources.external', { resource: 'https://a.example.com/x' }).effect).toBe('allow');
    expect(m.decide('resources.external', { resource: 'https://b.example.com/x' }).effect).toBe('ask');
    expect(reqs[0]!.open).toBe(false);
  });
  it('denial cooldown, max denials and per-minute rate limit stop request spam', async () => {
    const reqs: PermissionRequest[] = [];
    const m = mk({}, { onRequest: (r) => reqs.push(r), denyCooldownMs: 1000, maxDenials: 2, maxRequestsPerMinute: 100 });
    expect(m.ask('timer', undefined, 'a')).toBe('queued'); await flush(); reqs[0]!.deny();
    expect(m.ask('timer', undefined, 'a')).toBe('suppressed');
    t += 1001;
    expect(m.ask('timer', undefined, 'a')).toBe('queued'); await flush(); reqs[1]!.deny();
    t += 5000;
    expect(m.ask('timer', undefined, 'a')).toBe('suppressed');   // 2 denials: no more prompts this session
    const m2 = mk({}, { onRequest: (r) => reqs.push(r), maxRequestsPerMinute: 2 });
    let queued = 0;
    for (const p of ['timer', 'animation', 'media.play'] as const) { if (m2.ask(p, undefined, 'x') === 'queued') queued++; await flush(); reqs.at(-1)!.deny(); t += 1; }
    expect(queued).toBe(3 - 1);
  });
  it('a throwing host UI does not break the manager', async () => {
    const m = mk({}, { onRequest: () => { throw new Error('ui'); } });
    m.ask('timer', undefined, 'x'); await flush();
    expect(m.decide('timer').effect).toBe('ask');
  });
  it('reconcile drops grants whose basis no longer covers the new requirements', () => {
    const m = mk();
    m.grant('events.external', { basis: ['a'], revision: 1 });
    m.grant('timer', { basis: ['x'], revision: 1 });
    m.grant('animation');   // blanket host grant: untouched
    const dropped = m.reconcile({ 'events.external': ['a', 'b'], timer: ['x'] }, new Set(), 2);
    expect(dropped).toEqual(['events.external']);
    expect(m.decide('events.external').effect).toBe('ask');
    expect(m.decide('timer').effect).toBe('allow');
    expect(m.decide('animation').effect).toBe('allow');
  });
});

describe('matchPattern', () => {
  it('exact, prefix and origin patterns', () => {
    expect(matchPattern('*', 'x')).toBe(true);
    expect(matchPattern('chat.*', 'chat.send')).toBe(true);
    expect(matchPattern('chat.*', 'pay.send')).toBe(false);
    expect(matchPattern('https://a.com', 'https://a.com/x')).toBe(true);
    expect(matchPattern('https://a.com', 'https://a.com.evil.net/x')).toBe(false);
    expect(matchPattern('https://a.com', 'https://a.comx/x')).toBe(false);
  });
});
