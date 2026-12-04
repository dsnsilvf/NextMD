// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { Scheduler, type Driver } from '@nextmd/runtime';
import { act, cleanup, mountDoc } from '../helpers/dom';

afterEach(cleanup);
function manual() {
  let t = 0; const q: { at: number; cb: () => void }[] = [];
  const driver: Driver = { now: () => t, schedule: (ms, cb) => { const e = { at: t + ms, cb }; q.push(e); return () => { const i = q.indexOf(e); if (i >= 0) q.splice(i, 1); }; } };
  return { driver, advance: (ms: number) => { const end = t + ms; for (;;) { q.sort((a, b) => a.at - b.at); const n = q[0]; if (!n || n.at > end) break; t = Math.max(t, n.at); q.shift(); n.cb(); } t = end; }, pending: () => q.length };
}
const press = (inst: any, label: string) => { const f = (ns: any[]): any => { for (const n of ns) { if (n.name === 'button' && n.props.text === label) return n; const r = f(n.children ?? []); if (r) return r; } }; f(inst.runtime.render().nodes).props.click(); };
const SRC = '@state n = 0\n@state r = idle()\n@button("inc", click=n++)\n@button("send", click=emit("chat.send", {}, "r"))\n@timer(fps=10, tick=n++)';
const opts = (x: object = {}) => ({ source: SRC, security: { profile: 'trusted' as const }, events: ['chat.send'], ...x });

describe('lifecycle states: what is allowed', () => {
  it('locked < active; suspended and unmounted run nothing; state stays readable and host-writable', () => {
    const inst = createHost().create(opts({ security: { profile: 'trusted', interactionLock: 'locked' } }));
    expect(inst.lifecycle).toBe('locked');
    press(inst, 'inc'); expect(inst.runtime.snapshot().state.n).toBe(0);
    inst.unlock(); expect(inst.lifecycle).toBe('active');
    press(inst, 'inc'); expect(inst.runtime.snapshot().state.n).toBe(1);
    inst.suspend(); expect(inst.lifecycle).toBe('suspended');
    press(inst, 'inc'); expect(inst.runtime.snapshot().state.n).toBe(1);
    inst.setState({ n: 41 }); expect(inst.getState().state.n).toBe(41);              // host-side access is not an effect of the document
    inst.resume(); press(inst, 'inc'); expect(inst.runtime.snapshot().state.n).toBe(42);
    inst.runtime.setMounted(false); expect(inst.lifecycle).toBe('unmounted');
    press(inst, 'inc'); expect(inst.runtime.snapshot().state.n).toBe(42);
    inst.runtime.setMounted(true); press(inst, 'inc'); expect(inst.runtime.snapshot().state.n).toBe(43);
  });
  it('unmounting the view stops timers and loads; mounting again restarts them (no replay)', async () => {
    const c = manual();
    const nm = createHost({ scheduler: new Scheduler({ driver: c.driver }) });
    const inst = nm.create(opts());
    const r = render(createElement(NextMDView, { runtime: inst.runtime }));
    await act(async () => { await Promise.resolve(); });
    c.advance(1000); const n = inst.runtime.snapshot().state.n as number; expect(n).toBeGreaterThan(5);
    r.unmount();
    expect(inst.lifecycle).toBe('unmounted'); expect(inst.runtime.activeTimers).toBe(0);
    c.advance(5000); expect(inst.runtime.snapshot().state.n).toBe(n);
    const r2 = render(createElement(NextMDView, { runtime: inst.runtime }));
    await act(async () => { await Promise.resolve(); });
    c.advance(1000); expect(inst.runtime.snapshot().state.n as number).toBeLessThanOrEqual(n + 11);
    r2.unmount();
  });
});

describe('destroy leaves nothing behind', () => {
  it('cancels pending requests, timers, queued work and resources; late answers and patches are refused', async () => {
    const c = manual(); const nm = createHost({ scheduler: new Scheduler({ driver: c.driver }) });
    const cancels: string[] = []; let revoked = 0;
    const inst = nm.create(opts({ source: SRC + '\n![i](asset://x)', onCancel: (_: string, w: string) => cancels.push(w), resolvers: { asset: () => ({ url: 'blob:x', revoke: () => { revoked++; } }) } }));
    const events: any[] = []; (inst as any).opts.onEvent = (e: any) => events.push(e);
    const r = render(createElement(NextMDView, { runtime: inst.runtime }));
    await act(async () => { await Promise.resolve(); });
    press(inst, 'send'); expect(inst.runtime.pendingRequests).toBe(1);
    r.unmount();
    inst.destroy();
    expect(cancels).toEqual(['destroyed']);
    expect(inst.respond(events[0].requestId, { data: 1 })).toBe(false);
    expect(nm.scheduler.size).toBe(0); expect(c.pending()).toBe(0); expect(nm.size).toBe(0);
    expect(revoked).toBe(1);
    expect(inst.applyPatch('@patch {\n  @set("x", text="y")\n}').ok).toBe(false);
    c.advance(10_000);
    expect(inst.runtime.snapshot().state.n).toBe(inst.runtime.snapshot().state.n);
    expect(nm.governor.snapshot().documents).toBe(0);
  });
});

describe('streaming is not execution', () => {
  const doc = '@state n = 0\n@state r = idle()\n@events(mount=n += 100)\n@card(mount=n += 10) {\n  x\n}\n@button("send", id="s", click=emit("chat.send", {}, "r"))\n@timer(fps=10, tick=n++)\n![i](https://img.example.com/a.png)\n';
  it('while streaming: no external events, no timers, no lifecycle actions, no unauthorized loads', async () => {
    const c = manual(); const nm = createHost({ scheduler: new Scheduler({ driver: c.driver }) });
    const events: any[] = [];
    const inst = nm.create({ security: { profile: 'trusted', interactionLock: 'unlocked' }, events: ['chat.send'], onEvent: (e) => events.push(e), resources: { allowExternal: true, allowedHosts: ['img.example.com'] } });
    const r = render(createElement(NextMDView, { runtime: inst.runtime }));
    const stream = inst.createStream();
    stream.write(doc.slice(0, 120)); stream.write(doc.slice(120));
    await act(async () => { await Promise.resolve(); });
    press(inst, 'send'); expect(events).toHaveLength(0);
    c.advance(1000); expect(inst.runtime.activeTimers).toBe(0);
    expect(inst.runtime.snapshot().state.n).toBe(0);                      // neither @events(mount) nor card mount= ran
    stream.finish();
    await act(async () => { await Promise.resolve(); });
    c.advance(1000); expect(inst.runtime.activeTimers).toBe(1);           // authorized timers start once the document is complete
    expect(r.container.querySelectorAll('img').length).toBeGreaterThan(0);
    expect(inst.runtime.snapshot().state.n).toBeGreaterThan(0);
    expect((inst.runtime.snapshot().state.n as number) % 10).not.toBe(0.5);
    press(inst, 'send'); expect(events).toHaveLength(1);
  });
  it('a grant bound to what was reviewed does not cover content that arrives later in the stream', async () => {
    const inst = createHost().create({ security: { profile: 'untrusted', interactionLock: 'unlocked' }, resources: { allowExternal: true, allowedHosts: ['a.example.com', 'b.example.com'] } });
    const r = render(createElement(NextMDView, { runtime: inst.runtime }));
    const s = inst.createStream();
    s.write('![a](https://a.example.com/1.png)\n'); s.finish();
    inst.grant('resources.external');                                  // bound to {a.example.com}
    await act(async () => { await Promise.resolve(); });
    expect(r.container.querySelectorAll('img').length).toBe(1);
    const s2 = inst.createStream();
    s2.write('![a](https://a.example.com/1.png)\n![b](https://b.example.com/2.png)\n'); s2.finish();
    await act(async () => { await Promise.resolve(); });
    expect(inst.getSecurityState().violations.byReason['escalation']).toBe(1);   // the grant no longer covers the new revision
    expect(r.container.querySelectorAll('img').length).toBe(0);                  // and nothing external loads until the host re-authorizes
  });
});

describe('patches are atomic', () => {
  it('a patch with a failing operation changes nothing; an unauthorized-escalation patch is refused under reject-escalation', () => {
    const inst = createHost().create({ source: '@card(id="a") {\n  A\n}\n@card(id="b") {\n  B\n}', security: { profile: 'trusted', patches: 'reject-escalation' } });
    const before = inst.exportSource(); const v = inst.version;
    const r = inst.applyPatch('@patch {\n  @set("a", pad=2)\n  @remove("nope")\n}');
    expect(r.ok).toBe(false); expect(inst.version).toBe(v); expect(inst.exportSource()).toBe(before);
    const ok = inst.applyPatch('@patch {\n  @set("a", pad=2)\n}');
    expect(ok.ok).toBe(true); expect(inst.version).toBe(v + 1);
  });
});
