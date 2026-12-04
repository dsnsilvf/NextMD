import { describe, expect, it } from 'vitest';
import { createHost, type HostEvent, type InstanceOptions, type SecurityViolation } from '@nextmd/host';

const SRC = [
  '@state n = 0', '@state r = idle()', '@state t = "a"',
  '@button("inc", click=n = n + 1)',
  '@button("send", click=emit("chat.send", { m: t }, "r"))',
  '@button("pay", click=emit("pay.now", { amount: 1 }, "r"))',
  '@input("txt", bind=t)',
].join('\n');
const find = (ns: any[], pred: (n: any) => boolean): any => { for (const n of ns) { if (pred(n)) return n; const r = find(n.children ?? [], pred); if (r) return r; } };
const press = (inst: any, label: string) => find(inst.runtime.render().nodes, (n) => n.name === 'button' && n.props.text === label).props.click();
const mk = (opts: Partial<InstanceOptions> = {}, src = SRC, legacy = false) => {
  const events: HostEvent[] = []; const violations: SecurityViolation[] = [];
  const inst = createHost(legacy ? { legacyUnrestricted: true } : {}).create({ source: src, onEvent: (e) => events.push(e), onSecurityViolation: (v) => violations.push(v), ...opts });
  return { inst, events, violations, n: () => inst.runtime.snapshot().state.n as number };
};

describe('Interaction Lock', () => {
  it('a locked document runs no action, writes no state, emits nothing — and nothing is queued for later', () => {
    const { inst, events, n } = mk({ security: { profile: 'trusted', interactionLock: 'locked', permissions: { 'events.external': 'allow' } }, events: ['chat.send'] });
    expect(inst.getSecurityState().lock.locked).toBe(true);
    press(inst, 'inc'); press(inst, 'send');
    expect(n()).toBe(0); expect(events).toHaveLength(0);
    const b = find(inst.runtime.render().nodes, (x) => x.name === 'input');
    b.props.bind.set('zzz'); expect(inst.runtime.snapshot().state.t).toBe('a');
    inst.unlock();
    expect(n()).toBe(0);                                  // blocked operations are never replayed after unlock
    expect(events).toHaveLength(0);
    press(inst, 'inc'); expect(n()).toBe(1);
  });
  it('unlocking does not grant privileged permissions (untrusted: external events stay denied)', () => {
    const { inst, events, n } = mk({ security: { profile: 'untrusted' }, events: ['chat.send'] });
    expect(inst.getSecurityState().lock.locked).toBe(true);
    inst.unlock();
    press(inst, 'inc'); expect(n()).toBe(1);              // local state per profile policy
    press(inst, 'send'); expect(events).toHaveLength(0);
    expect(inst.getSecurityState().violations.byReason['not-granted']).toBeGreaterThan(0);
  });
  it('re-locking cancels pending external requests', () => {
    const cancels: string[] = [];
    const { inst, events } = mk({ security: { profile: 'trusted' }, events: ['chat.send'], onCancel: (_, why) => cancels.push(why) });
    press(inst, 'send'); expect(events).toHaveLength(1); expect(inst.runtime.pendingRequests).toBe(1);
    inst.lock();
    expect(inst.runtime.pendingRequests).toBe(0); expect(cancels).toEqual(['cancelled']);
    expect(inst.respond(events[0]!.requestId, { data: 1 })).toBe(false);   // late answer discarded
  });
  it('preview is permanently locked and cannot be granted anything', () => {
    const { inst, n } = mk({ security: { profile: 'preview', permissions: { 'state.write': 'allow' } } });
    expect(inst.unlock()).toBe(false);
    expect(inst.grant('state.write')).toBeNull();
    press(inst, 'inc'); expect(n()).toBe(0);
    expect(inst.getSecurityState().lock).toMatchObject({ locked: true, lockable: false });
  });
  it('policy mode asks the host function', () => {
    let locked = true;
    const { inst, n } = mk({ security: { profile: 'trusted', interactionLock: 'policy', lockPolicy: () => locked } });
    press(inst, 'inc'); expect(n()).toBe(0);
    locked = false; inst.security.reevaluateLock();
    press(inst, 'inc'); expect(n()).toBe(1);
  });
});

describe('deny by default', () => {
  it('with an explicit security config, no events allowlist means no external events; legacy (no config) is unchanged', () => {
    const a = mk({ security: { profile: 'trusted' } }); press(a.inst, 'send');
    expect(a.events).toHaveLength(0); expect(a.inst.runtime.snapshot().state.r).toEqual({ status: 'error', error: 'event-not-allowed' });
    const legacy = mk({}, SRC, true); press(legacy.inst, 'pay'); expect(legacy.events).toHaveLength(1);   // explicit legacyUnrestricted host
    expect(legacy.inst.getSecurityState().configured).toBe(false);
    const dflt = mk(); expect(dflt.inst.getSecurityState().configured).toBe(true);   // 2.6: default is configured and untrusted
    expect(dflt.inst.getSecurityState().profile).toBe('untrusted');
  });
  it('trusted + allowlist: only listed events pass; the permission can be narrowed by event pattern', () => {
    const { inst, events } = mk({ security: { profile: 'trusted', permissions: { 'events.external': { default: 'deny', events: { 'chat.*': 'allow' } } } }, events: ['chat.send', 'pay.now'] });
    press(inst, 'send'); press(inst, 'pay');
    expect(events.map((e) => e.name)).toEqual(['chat.send']);
  });
  it('explicit host deny beats grants and cannot be granted around', () => {
    const { inst, events } = mk({ security: { profile: 'custom', interactionLock: 'unlocked', permissions: { 'events.local': 'allow', 'events.external': 'deny' } }, events: ['chat.send'] });
    expect(inst.grant('events.external')).toBeNull();
    press(inst, 'send'); expect(events).toHaveLength(0);
  });
  it('the document cannot change its own permissions: @permissions declares, never grants', () => {
    const { inst, n } = mk({ security: { profile: 'untrusted' } }, '@permissions {\n  state.write\n  events.external\n}\n' + SRC);
    inst.unlock();
    expect(inst.getPermissions().find((p) => p.permission === 'events.external')!.effective).toBe('deny');
    press(inst, 'inc'); expect(n()).toBe(1);
  });
});

describe('grants and revocation', () => {
  it('grant/revoke take effect on the very next operation; scoped and expiring grants', () => {
    let now = 1000;
    const { inst, events } = mk({ security: { profile: 'custom', interactionLock: 'unlocked', permissions: { 'events.local': 'allow' }, now: () => now }, events: ['chat.send', 'pay.now'] });
    press(inst, 'send'); expect(events).toHaveLength(0);
    inst.grant('events.external', { events: ['chat.send'], ttlMs: 50 });
    press(inst, 'send'); expect(events).toHaveLength(1);
    press(inst, 'pay'); expect(events).toHaveLength(1);         // scoped to chat.send
    now += 100; press(inst, 'send'); expect(events).toHaveLength(1);   // expired
    inst.respond(events[0]!.requestId, { data: 1 });
    inst.grant('events.external'); press(inst, 'pay'); expect(events).toHaveLength(2);
    inst.revoke('events.external'); inst.respond(events[1]!.requestId, { data: 1 }); press(inst, 'pay'); expect(events).toHaveLength(2);
  });
  it('revoking while a request is pending abandons it and discards the late answer', () => {
    const cancels: string[] = [];
    const { inst, events } = mk({ security: { profile: 'trusted' }, events: ['chat.send'], onCancel: (_, w) => cancels.push(w) });
    press(inst, 'send');
    inst.revoke('events.external', { deny: true });
    expect(cancels).toEqual(['cancelled']);
    expect(inst.respond(events[0]!.requestId, { data: 1 })).toBe(false);
    press(inst, 'send'); expect(events).toHaveLength(1);
  });
  it('queued requests are re-authorized when they finally start', () => {
    const src = '@state r = idle()\n@button("go", click=emit("chat.send", 1, "r", { policy: "queue" }))';
    const { inst, events } = mk({ security: { profile: 'trusted' }, events: ['chat.send'], maxEventsPerSecond: 100 }, src);
    press(inst, 'go'); press(inst, 'go');             // 1 pending + 1 queued
    expect(events).toHaveLength(1);
    inst.security.manager.setPolicy('events.external', 'deny');   // host changes policy without a grant to revoke
    inst.respond(events[0]!.requestId, { data: 1 });
    expect(events).toHaveLength(1);                   // the queued one was not started
    expect(inst.runtime.snapshot().state.r).toEqual({ status: 'error', error: 'blocked' });
  });
  it('permission requests are started only by a user gesture and are rate limited', async () => {
    const reqs: any[] = [];
    const { inst } = mk({ security: { profile: 'untrusted', interactionLock: 'unlocked', permissions: { timer: 'ask' } }, onPermissionRequest: (r) => reqs.push(r) });
    inst.runtime.withOrigin('lifecycle', () => inst.runtime.gate.check('timer', undefined, 'lifecycle'));
    await Promise.resolve();
    expect(reqs).toHaveLength(0);                     // automatic origin: no prompt
    inst.runtime.gate.check('timer', undefined, 'gesture');
    await Promise.resolve();
    expect(reqs).toHaveLength(1);
    expect(reqs[0].items[0].permission).toBe('timer');
  });
});

describe('violations are reported', () => {
  it('coalesced per second, with reason and permission', () => {
    const { inst, violations } = mk({ security: { profile: 'untrusted', interactionLock: 'unlocked' }, events: ['chat.send'] });
    for (let i = 0; i < 5; i++) press(inst, 'send');
    expect(violations).toHaveLength(1);
    expect(violations[0]).toMatchObject({ permission: 'events.external', reason: 'not-granted' });
    expect(inst.getSecurityState().violations.total).toBe(5);
  });
});
