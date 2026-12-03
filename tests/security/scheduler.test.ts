import { describe, expect, it } from 'vitest';
import { createHost } from '@nextmd/host';
import { Governor, Scheduler, type Driver, type Owner } from '@nextmd/runtime';

/** Deterministic clock: `advance(ms)` runs every wake-up that falls due, in order. */
function manual() {
  let t = 0; const q: { at: number; cb: () => void; id: number }[] = []; let id = 0;
  const driver: Driver = { now: () => t, schedule: (ms, cb) => { const e = { at: t + ms, cb, id: ++id }; q.push(e); return () => { const i = q.indexOf(e); if (i >= 0) q.splice(i, 1); }; } };
  const advance = (ms: number, step = 1) => { const end = t + ms; while (true) { q.sort((a, b) => a.at - b.at); const n = q[0]; if (!n || n.at > end) break; t = Math.max(t, n.at); q.shift(); n.cb(); } t = end; void step; };
  return { driver, advance, jump: (ms: number) => { t += ms; }, pending: () => q.length, now: () => t };
}
const owner = (id: string, sus = { v: false }): Owner & { sus: { v: boolean } } => ({ id, suspended: () => sus.v, sus });

describe('Scheduler', () => {
  it('one shared wake-up; intervals fire with delta in seconds; no catch-up after a stall', () => {
    const c = manual(); const s = new Scheduler({ driver: c.driver });
    const o = owner('a'); const deltas: number[] = [];
    s.every(o, 100, (d) => deltas.push(d));
    c.advance(350);
    expect(deltas.length).toBe(3); expect(deltas[0]).toBeCloseTo(0.1, 2);
    c.jump(10_000);                                      // the tab was frozen for 10 s
    c.advance(1);
    expect(deltas.length).toBe(4); expect(deltas[3]).toBe(0.25);   // one run, capped delta, no 100 replayed ticks
    c.advance(100);
    expect(deltas.length).toBe(5);
  });
  it('cannot run faster than the minimum interval', () => {
    const c = manual(); const s = new Scheduler({ driver: c.driver, minIntervalMs: 16 });
    let n = 0; s.every(owner('a'), 1, () => { n++; });
    c.advance(1000);
    expect(n).toBeLessThanOrEqual(63);
  });
  it('a suspended owner runs nothing, gets no time, and restarts its interval on resume without replay', () => {
    const c = manual(); const s = new Scheduler({ driver: c.driver });
    const o = owner('a'); const ds: number[] = [];
    s.every(o, 100, (d) => ds.push(d));
    c.advance(250); expect(ds.length).toBe(2);
    o.sus.v = true; s.suspendOwner(o);
    c.advance(5000); expect(ds.length).toBe(2);
    expect(c.pending()).toBe(0);                          // nothing is even armed
    o.sus.v = false; s.resumeOwner(o);
    c.advance(100); expect(ds.length).toBe(3); expect(ds[2]).toBeCloseTo(0.1, 2);
  });
  it('dropOwner cancels everything, one-shots run once, cancelled tasks never run', () => {
    const c = manual(); const s = new Scheduler({ driver: c.driver });
    const o = owner('a'); let a = 0, b = 0, d = 0;
    s.every(o, 20, () => { a++; }); s.after(o, 50, () => { b++; }); const h = s.every(o, 20, () => { d++; }); h.cancel();
    c.advance(200); expect(b).toBe(1); expect(d).toBe(0);
    s.dropOwner(o); const before = a; c.advance(500);
    expect(a).toBe(before); expect(s.size).toBe(0); expect(c.pending()).toBe(0);
  });
  it('time budget: a slow handler defers the others to the next pass; documents are served round-robin', () => {
    const c = manual(); let clock = 0;
    const d2: Driver = { now: () => c.now() + clock, schedule: c.driver.schedule };
    const s = new Scheduler({ driver: d2, budgetMs: 5 });
    const order: string[] = [];
    for (const id of ['a', 'b', 'c']) s.every(owner(id), 20, () => { order.push(id); clock += 6; });
    c.advance(20);
    expect(s.stats.deferred).toBeGreaterThan(0);
    c.advance(100);
    expect(new Set(order)).toEqual(new Set(['a', 'b', 'c']));
  });
  it('a throwing task does not break others and is dropped after repeated failures', () => {
    const c = manual(); const s = new Scheduler({ driver: c.driver }); let ok = 0, bad = 0;
    s.every(owner('a'), 20, () => { bad++; throw new Error('x'); }); s.every(owner('b'), 20, () => { ok++; });
    c.advance(400);
    expect(bad).toBe(5); expect(ok).toBeGreaterThan(10); expect(s.size).toBe(1);
  });
});

describe('Governor', () => {
  it('limits timers per document and globally; leases free the budget; refusals are counted', () => {
    const g = new Governor({ timers: 3 }, { timers: 2 });
    const a = g.register('a'), b = g.register('b');
    const l1 = a.acquire('timers'), l2 = a.acquire('timers');
    expect(l1 && l2).toBeTruthy(); expect(a.acquire('timers')).toBeNull();
    expect(b.acquire('timers')).toBeTruthy(); expect(b.acquire('timers')).toBeNull();    // global limit 3
    l1!.release(); l1!.release();                                                         // idempotent
    expect(b.acquire('timers')).toBeTruthy();
    expect(g.snapshot().global.timers).toBe(3);
    expect(a.usage().refused).toBe(1);
    a.dispose(); expect(g.snapshot().documents).toBe(1);
  });
  it('update token bucket: bursts pass, sustained floods are coalesced', () => {
    let t = 0; const g = new Governor({}, { updatesPerSecond: 10, updateBurst: 5 }, () => t);
    const m = g.register('a');
    const r = Array.from({ length: 8 }, () => m.consumeUpdate());
    expect(r.filter(Boolean)).toHaveLength(5);
    t += 1000; expect(m.consumeUpdate()).toBe(true);
    expect(m.usage().coalescedUpdates).toBe(3);
  });
});

describe('@timer', () => {
  const mk = (src: string, extra: object = {}) => {
    const c = manual(); const scheduler = new Scheduler({ driver: c.driver });
    const nm = createHost({ scheduler, ...(extra as object) });
    const inst = nm.create({ source: src, security: { profile: 'trusted', ...((extra as any).security ?? {}) } });
    return { c, nm, inst, st: (k: string) => inst.runtime.snapshot().state[k] as any };
  };
  const SRC = '@state angle = 0\n@state ticks = 0\n@timer(fps=10, tick=angle += 90 * event.delta)\n@timer(fps=5, tick=ticks++)';
  it('ticks with delta in seconds; nothing runs until the document is rendered', () => {
    const { c, inst, st } = mk(SRC);
    c.advance(1000); expect(st('ticks')).toBe(0);
    inst.render();
    c.advance(1000);
    expect(st('ticks')).toBe(5);
    expect(st('angle')).toBeCloseTo(90, 0);
    expect(inst.runtime.activeTimers).toBe(2);
  });
  it('is not started while locked or unauthorized; unlocking starts it fresh (nothing replayed)', () => {
    const { c, inst, st } = mk(SRC, { security: { interactionLock: 'locked' } });
    inst.render(); c.advance(1000); expect(st('ticks')).toBe(0); expect(inst.runtime.activeTimers).toBe(0);
    inst.unlock(); inst.render(); c.advance(1000);
    expect(st('ticks')).toBe(5);
    const u = mk(SRC, { security: { profile: 'untrusted', interactionLock: 'unlocked' } });
    u.inst.render(); u.c.advance(1000); expect(u.st('ticks')).toBe(0);                     // timer: ask → not granted
    u.inst.grant('timer'); u.inst.render(); u.c.advance(1000); expect(u.st('ticks')).toBe(5);
  });
  it('revoking the permission, locking or destroying stops timers immediately', () => {
    const a = mk(SRC); a.inst.render(); a.c.advance(400);
    const n = a.st('ticks'); a.inst.revoke('timer', { deny: true });
    expect(a.inst.runtime.activeTimers).toBe(0); a.c.advance(2000); expect(a.st('ticks')).toBe(n);
    const b = mk(SRC); b.inst.render(); b.c.advance(400); b.inst.lock();
    const m = b.st('ticks'); b.c.advance(2000); expect(b.st('ticks')).toBe(m);
    const d = mk(SRC); d.inst.render(); d.inst.destroy();
    expect(d.nm.scheduler.size).toBe(0); expect(d.c.pending()).toBe(0);
  });
  it('suspended documents get no ticks and no catch-up on resume', () => {
    const { c, inst, st } = mk(SRC); inst.render(); c.advance(400);
    inst.suspend(); const n = st('ticks'); c.advance(10_000); expect(st('ticks')).toBe(n);
    inst.resume(); c.advance(200); expect(st('ticks')).toBeLessThanOrEqual(n + 2);
  });
  it('`enabled` controls playback from state; `after` is a one-shot that fires once', () => {
    const { c, inst, st } = mk('@state on = true\n@state n = 0\n@state done = 0\n@timer(fps=10, tick=n++, enabled=on)\n@timer(after=300, timeout=done++)');
    inst.render(); c.advance(1000); expect(st('done')).toBe(1); const a = st('n'); expect(a).toBe(10);
    inst.runtime.store.set('on', false); inst.render(); c.advance(1000); expect(st('n')).toBe(a);
    inst.runtime.store.set('on', true); inst.render(); c.advance(1000); expect(st('n')).toBe(a + 10); expect(st('done')).toBe(1);
  });
  it('per-document and global limits refuse extra timers (with a diagnostic)', () => {
    const src = ['@state n = 0', ...Array.from({ length: 12 }, () => '@timer(fps=10, tick=n++)')].join('\n');
    const { inst } = mk(src);
    inst.render();
    expect(inst.runtime.activeTimers).toBe(8);
    expect(inst.diagnostics.some((d) => d.code === 'timer-limit')).toBe(true);
    const g = mk(src, { governor: { global: { timers: 10 }, perDocument: { timers: 8 } } });
    g.inst.render(); const g2 = g.nm.create({ source: src, security: { profile: 'trusted' } }); g2.render();
    expect(g.inst.runtime.activeTimers + g2.runtime.activeTimers).toBe(10);
  });
  it('a tiny interval is clamped to the scheduler minimum and cannot flood the document', () => {
    const { c, inst, st } = mk('@state n = 0\n@timer(fps=1000, tick=n++)');
    inst.render(); c.advance(1000);
    expect(st('n')).toBeLessThanOrEqual(63);
  });
  it('two documents share one scheduler: both tick, and one destroyed leaves the other running', () => {
    const c = manual(); const nm = createHost({ scheduler: new Scheduler({ driver: c.driver }) });
    const mkd = () => nm.create({ source: '@state n = 0\n@timer(fps=10, tick=n++)', security: { profile: 'trusted' } });
    const a = mkd(), b = mkd(); a.render(); b.render();
    c.advance(1000); expect(a.runtime.snapshot().state.n).toBe(10); expect(b.runtime.snapshot().state.n).toBe(10);
    a.destroy(); c.advance(1000); expect(b.runtime.snapshot().state.n).toBe(20); expect(nm.scheduler.size).toBe(1);
  });
});
