// @vitest-environment happy-dom
/**
 * Adversarial regression tests for Phase 2.4. Every vulnerability found while building the permission layer has a test here that fails
 * without its fix (marked VULN-n); the rest pin the properties the design depends on. Local, controlled environment only: nothing here
 * talks to a network or to any third-party system (`resolvers` are in-memory functions).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost, type HostEvent } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { Scheduler, type Driver } from '@nextmd/runtime';
import { act, cleanup, mountDoc } from '../helpers/dom';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const EXT = { allowExternal: true, allowedHosts: ['img.example.com', 'cdn.example.com', 'v.example.com'] };
const state = (m: { inst: any }, k: string) => m.inst.runtime.snapshot().state[k] as any;
function manual() {
  let t = 0; const q: { at: number; cb: () => void }[] = [];
  const driver: Driver = { now: () => t, schedule: (ms, cb) => { const e = { at: t + ms, cb }; q.push(e); return () => { const i = q.indexOf(e); if (i >= 0) q.splice(i, 1); }; } };
  return { driver, advance: (ms: number) => { const end = t + ms; for (;;) { q.sort((a, b) => a.at - b.at); const n = q[0]; if (!n || n.at > end) break; t = Math.max(t, n.at); q.shift(); n.cb(); } t = end; }, pending: () => q.length };
}

describe('VULN-1: every network-loading component goes through the ResourceManager (and therefore the gate)', () => {
  it('@avatar(src=https://…) in a locked / unauthorized document makes no request and draws no <img>', () => {
    const seen: string[] = [];
    const src = '@avatar("Ana", src="https://img.example.com/track.png")';
    const locked = mountDoc(src, { security: { profile: 'trusted', interactionLock: 'locked' }, resources: EXT, resolvers: { https: (r) => { seen.push(r.url); return r.url; } } });
    expect(locked.container.querySelectorAll('img').length).toBe(0);
    const untrusted = mountDoc(src, { security: { profile: 'untrusted', interactionLock: 'unlocked' }, resources: EXT, resolvers: { https: (r) => { seen.push(r.url); return r.url; } } });
    expect(untrusted.container.querySelectorAll('img').length).toBe(0);
    expect(seen).toEqual([]);
    act(() => { untrusted.inst.grant('resources.external', { resources: ['https://img.example.com'] }); });
    expect(untrusted.container.querySelectorAll('img').length).toBe(1);
    expect(untrusted.container.querySelector('img')!.getAttribute('referrerpolicy')).toBe('no-referrer');
  });
  it('no component draws an <img>/<video>/<audio> whose URL did not come from the manager', () => {
    const doc = '![m](https://img.example.com/a.png)\n@image("https://img.example.com/b.png")\n@avatar("A", src="https://img.example.com/c.png")\n@video("https://v.example.com/d.mp4")\n@audio("https://v.example.com/e.mp3")';
    const m = mountDoc(doc, { security: { profile: 'untrusted', interactionLock: 'unlocked' }, resources: EXT });
    expect(m.container.querySelectorAll('img,video,audio,source,iframe,object,embed').length).toBe(0);
  });
});

describe('VULN-3: scheme-less references are network access to the HOST origin, not inline data', () => {
  it('@image("/api/logout") / @avatar(src="x.png") / ![](/a.png) need resources.external; locked or un-granted documents never put them in the DOM', () => {
    const doc = '@image("/api/logout")\n@avatar("A", src="logo.png")\n![m](/steal.png)\n@video("/v.mp4")';
    for (const cfg of [{ profile: 'untrusted', interactionLock: 'unlocked' }, { profile: 'trusted', interactionLock: 'locked' }, { profile: 'preview' }] as const) {
      const m = mountDoc(doc, { security: cfg as never, resources: EXT });
      expect(m.container.querySelectorAll('img,video,audio,source').length, JSON.stringify(cfg)).toBe(0);
      cleanup();
    }
    const ok = mountDoc('@image("/logo.png")', { security: { profile: 'trusted' }, resources: EXT });
    expect(ok.container.querySelectorAll('img').length).toBe(1);        // the host that trusts the document keeps working documents working
  });
});

describe('VULN-2: names looked up in plain objects cannot reach Object.prototype', () => {
  it('animate=constructor / easing="constructor" never become a definition or a CSS/WAAPI value', async () => {
    (Element.prototype as any).animate = function (_f: unknown, o: any) { expect(typeof o.easing).toBe('string'); return { finished: Promise.resolve(), cancel() {} }; };
    const m = mountDoc('@card(id="x", animate=constructor, ease="ease") {\n  a\n}\n@card(id="y", animate=toString) {\n  b\n}\n@timeline(t) {\n  @animate("x", opacity=[0, 1], easing="constructor")\n}', { security: { profile: 'trusted' } });
    await act(async () => { await Promise.resolve(); });
    const el = Array.from(m.container.querySelectorAll<HTMLElement>('[data-nmd-deco]'));
    for (const e of el) { expect(e.style.animation).toBe(''); expect(e.className).not.toMatch(/nmd-anim/); }
    delete (Element.prototype as any).animate;
  });
  it('an @animation named like an Object.prototype member is an ordinary own entry', () => {
    const m = mountDoc('@animation(constructor, duration=100) {\n  @keyframe(0, opacity=0)\n}\n@card(animate=constructor) {\n  a\n}', { security: { profile: 'trusted' } });
    const defs = m.inst.runtime.render().animations;
    expect(Object.hasOwn(defs, 'constructor')).toBe(true);
    expect(Object.getPrototypeOf(defs.constructor!)).toBe(Object.prototype);
  });
});

describe('self-authorization and the interpreter', () => {
  it('a document cannot name, reach or call anything of the host: gate, runtime, security, grant, instance, window', () => {
    const attempts = ['gate', 'runtime', 'security', 'grant', 'instance', 'window', 'document', 'globalThis', 'self', 'inst', 'permissions', 'manager', 'event.target', 'event.constructor', 'event.__proto__', 'event.toString', 'this', 'constructor.constructor'];
    const src = '@state r = 0\n' + attempts.map((a, i) => `@button("b${i}", click=r = ${a})`).join('\n');
    const m = mountDoc(src, { security: { profile: 'trusted' } });
    const find = (ns: any[], t: string): any => { for (const n of ns) { if (n.name === 'button' && n.props.text === t) return n; const r = find(n.children ?? [], t); if (r) return r; } };
    for (let i = 0; i < attempts.length; i++) {
      find(m.inst.runtime.render().nodes, `b${i}`).props.click();
      const v = state(m, 'r');                                         // only plain data can ever come out of the interpreter
      expect(v === null || ['number', 'string', 'boolean'].includes(typeof v), `${attempts[i]} -> ${typeof v}`).toBe(true);
    }
    expect(m.inst.getPermissions().filter((p) => p.granted)).toEqual([]);
  });
  it('@permissions can never grant, in any position, and a patch inserting one changes only the request', () => {
    const m = mountDoc('@permissions {\n  events.external: "x"\n  resources.external\n  overlay.viewport\n}\n@card(id="c") {\n  a\n}', { security: { profile: 'untrusted', interactionLock: 'unlocked' }, events: ['x'] });
    const eff = () => m.inst.getPermissions().filter((p) => p.effective === 'allow').map((p) => p.permission).sort();
    const before = eff();
    m.inst.applyPatch('@patch {\n  @insert(after="c") {\n    @permissions {\n      timer\n      media.play\n    }\n  }\n}');
    expect(eff()).toEqual(before);
    expect(m.inst.getRequestedPermissions().map((p) => p.permission)).toEqual(expect.arrayContaining(['events.external', 'resources.external']));
  });
  it('host-only trust: the document cannot change profile, lock or policy by any content', () => {
    const m = mountDoc('@theme {\n  security: trusted\n}\n@state profile = "trusted"\n@state locked = false\n@events(mount=locked = false)\n@permissions {\n  state.write\n}', { security: { profile: 'untrusted' } });
    expect(m.inst.getSecurityState().profile).toBe('untrusted');
    expect(m.inst.getSecurityState().lock.locked).toBe(true);
  });
});

describe('Interaction Lock cannot be bypassed', () => {
  const SRC = '@state n = 0\n@state t = "a"\n@state r = idle()\n@button("b", click=n++)\n@input("i", bind=t)\n@switch("s", bind=flag)\n@state flag = false\n@card(click=n++, doubleClick=n++, pointerDown=n++, keyDown=n++, enter=n++, mount=n++, enterViewport=n++) {\n  c\n}\n@events(mount=n++, keyDown=n++, resume=n++, granted=n++)\n@timer(fps=30, tick=n++)\n@timer(after=10, timeout=n++)\n@form(submit=n++) {\n  @input("j", bind=t)\n}\n@tabs(bind=t) {\n  @tab("A", id="a") {\n    x\n  }\n}\n@accordion("acc") {\n  y\n}\n@button("e", click=emit("x", {}, "r"))';
  it('no path changes state, emits, starts timers or animations while locked — whatever the origin', async () => {
    const c = manual(); const events: HostEvent[] = [];
    const nm = createHost({ scheduler: new Scheduler({ driver: c.driver }), trustSyntheticEvents: true });
    const inst = nm.create({ source: SRC, security: { profile: 'trusted', interactionLock: 'locked' }, events: ['x'], onEvent: (e) => events.push(e) });
    const r = render(createElement(NextMDView, { runtime: inst.runtime }));
    const u = userEvent.setup();
    await act(async () => {
      for (const b of Array.from(r.container.querySelectorAll('button'))) await u.click(b);
      await u.click(r.getByText('c')); await u.dblClick(r.getByText('c'));
      await u.type(r.container.querySelector('input')!, 'zzz');
      fireEvent.keyDown(r.getByText('c'), { key: 'Enter' }); fireEvent.keyDown(r.container.querySelector('.nmd-root')!, { key: 'Enter' });
      fireEvent.submit(r.container.querySelector('form')!);
    });
    inst.suspend(); inst.resume();
    c.advance(5000);
    const s = inst.runtime.snapshot().state;
    expect(s.n).toBe(0); expect(s.t).toBe('a'); expect(s.flag).toBe(false);
    expect(events).toEqual([]); expect(inst.runtime.activeTimers).toBe(0); expect(nm.scheduler.size).toBe(0);
    // the same document, unlocked: everything above is reachable (the lock is the only thing that was in the way)
    act(() => { inst.unlock(); });
    await act(async () => { await u.click(r.container.querySelector('button')!); });
    expect(inst.runtime.snapshot().state.n).toBeGreaterThan(0);
  });
  it('locking a running document stops timers, cancels pending requests and coalesced events; unlock replays nothing', async () => {
    const c = manual(); const nm = createHost({ scheduler: new Scheduler({ driver: c.driver }) });
    const events: HostEvent[] = []; const cancels: string[] = [];
    const inst = nm.create({ source: '@state n = 0\n@state r = idle()\n@timer(fps=10, tick=n++)\n@button("e", click=emit("x", {}, "r"))', security: { profile: 'trusted' }, events: ['x'], onEvent: (e) => events.push(e), onCancel: (_: string, w: string) => cancels.push(w) });
    const r = render(createElement(NextMDView, { runtime: inst.runtime }));
    await act(async () => { await Promise.resolve(); });
    c.advance(1000); const n = state({ inst }, 'n'); expect(n).toBe(10);
    await act(async () => { (inst.runtime.render().nodes.find((x: any) => x.name === 'button') as any).props.click(); });
    expect(events).toHaveLength(1);
    act(() => { inst.lock(); });
    expect(cancels).toEqual(['cancelled']); expect(inst.runtime.activeTimers).toBe(0);
    c.advance(5000); act(() => { inst.unlock(); }); await act(async () => { await Promise.resolve(); });
    expect(state({ inst }, 'n')).toBeLessThanOrEqual(n + 1);
    r.unmount();
  });
});

describe('gestures cannot be forged by automatic origins', () => {
  it('only a trusted user event can open a permission prompt; synthetic, timer, lifecycle and reactive actions never can', async () => {
    const c = manual(); const reqs: any[] = [];
    const nm = createHost({ scheduler: new Scheduler({ driver: c.driver }) });       // trustSyntheticEvents OFF (production)
    const inst = nm.create({ source: '@state r = idle()\n@state n = 0\n@button("e", click=emit("x", {}, "r"))\n@events(mount=emit("x", {}, "r"))\n@timer(fps=10, tick=emit("x", {}, "r"))\n@card(enterViewport=emit("x", {}, "r")) {\n  c\n}', security: { profile: 'untrusted', interactionLock: 'unlocked', permissions: { timer: 'allow', 'events.external': 'ask' } }, events: ['x'], onPermissionRequest: (r: any) => reqs.push(r) });
    const r = render(createElement(NextMDView, { runtime: inst.runtime }));
    await act(async () => { await Promise.resolve(); });
    c.advance(2000);
    await act(async () => { await userEvent.setup().click(r.getByText('e')); });      // happy-dom events are not isTrusted: synthetic
    await act(async () => { await Promise.resolve(); });
    expect(reqs).toHaveLength(0);
    expect(inst.getSecurityState().violations.byReason['ask-suppressed']).toBeGreaterThan(0);
    // the same click, trusted: allowed to ask
    inst.runtime.noteUserEvent(true);
    await act(async () => { (inst.runtime.render().nodes.find((x: any) => x.name === 'button') as any).props.click(); await Promise.resolve(); });
    expect(reqs).toHaveLength(1);
    expect(reqs[0].items[0].permission).toBe('events.external');
  });
  it('prompts are rate limited, denial cooldown holds, and a denied permission is not asked again by a click flood', async () => {
    const reqs: any[] = [];
    const m = mountDoc('@state r = idle()\n@button("e", click=emit("x", {}, "r", { policy: "parallel" }))', { security: { profile: 'untrusted', interactionLock: 'unlocked', permissions: { 'events.external': 'ask' }, requests: { denyCooldownMs: 60_000, maxDenials: 2 } }, events: ['x'], onPermissionRequest: (r: any) => reqs.push(r) });
    const u = userEvent.setup();
    for (let i = 0; i < 30; i++) await act(async () => { await u.click(m.getByText('e')); });
    expect(reqs.length).toBe(1);
    reqs[0].deny();
    for (let i = 0; i < 30; i++) await act(async () => { await u.click(m.getByText('e')); });
    expect(reqs.length).toBe(1);
  });
});

describe('abusive timers, animations and event floods', () => {
  it('hundreds of documents with many timers each stay under the global cap; timers cannot be made faster than the scheduler allows', () => {
    const c = manual(); const nm = createHost({ scheduler: new Scheduler({ driver: c.driver }), governor: { global: { timers: 100 }, perDocument: { timers: 8 } } });
    const src = ['@state n = 0', ...Array.from({ length: 20 }, () => '@timer(fps=1000000, tick=n++)'), '@timer(fps=-5, tick=n++)', '@timer(fps="x", tick=n++)', '@timer(after=-1, timeout=n++)'].join('\n');
    const insts = Array.from({ length: 200 }, () => { const i = nm.create({ source: src, security: { profile: 'trusted' } }); i.render(); return i; });
    expect(insts.reduce((a, i) => a + i.runtime.activeTimers, 0)).toBeLessThanOrEqual(100);
    expect(nm.governor.snapshot().global.timers).toBeLessThanOrEqual(100);
    c.advance(1000);
    const total = insts.reduce((a, i) => a + (i.runtime.snapshot().state.n as number), 0);
    expect(total).toBeLessThanOrEqual(100 * 63 + 400);
    insts.forEach((i) => i.destroy());
    expect(nm.scheduler.size).toBe(0); expect(nm.governor.snapshot().global.timers).toBe(0);
  });
  it('timers that toggle each other cannot livelock the scheduler: bounded work per virtual second', () => {
    const c = manual(); const nm = createHost({ scheduler: new Scheduler({ driver: c.driver }) });
    const inst = nm.create({ source: '@state a = true\n@state b = false\n@state n = 0\n@timer(fps=60, tick=[a = false, b = true, n++], enabled=a)\n@timer(fps=60, tick=[b = false, a = true, n++], enabled=b)', security: { profile: 'trusted' } });
    const rr = render(createElement(NextMDView, { runtime: inst.runtime }));
    c.advance(3000);
    expect(inst.runtime.snapshot().state.n as number).toBeLessThan(3000 * 0.06 + 20);
    rr.unmount(); inst.destroy();
  });
  it('an event flood (hundreds of clicks/moves per tick) is bounded by the dispatcher; high-frequency events are coalesced', async () => {
    const m = mountDoc('@state n = 0\n@state mv = 0\n@card(click=n++, pointerMove=mv++) {\n  area\n}', { security: { profile: 'trusted' } });
    const el = m.getByText('area');
    act(() => { for (let i = 0; i < 1000; i++) { fireEvent.click(el); fireEvent.pointerMove(el, { clientX: i, clientY: 0 }); } });
    expect(state(m, 'n')).toBeLessThan(400);
    expect(state(m, 'mv')).toBeLessThan(60);
    expect(m.inst.runtime.dispatcher.stats.dropped + m.inst.runtime.dispatcher.stats.coalesced).toBeGreaterThan(500);
  });
  it('infinite animations are limited by the governor and can be refused by the host', async () => {
    const src = '@animation(spin, duration=500, repeat=infinite) {\n  @keyframe(0, rotate=0)\n  @keyframe(100, rotate=360)\n}\n' + Array.from({ length: 60 }, () => '@card(animate=spin) {\n  x\n}').join('\n');
    const nm = createHost({ governor: { perDocument: { animations: 24 }, global: { animations: 30 } } });
    const a = nm.create({ source: src, security: { profile: 'trusted' } }), b = nm.create({ source: src, security: { profile: 'trusted' } });
    const ra = render(createElement(NextMDView, { runtime: a.runtime })), rb = render(createElement(NextMDView, { runtime: b.runtime }));
    await act(async () => { await Promise.resolve(); });
    const run = (r: typeof ra) => Array.from(r.container.querySelectorAll<HTMLElement>('[data-nmd-deco]')).filter((e) => e.style.animation).length;
    expect(run(ra)).toBe(24); expect(run(rb)).toBeLessThanOrEqual(6);
    expect(nm.governor.snapshot().global.animations).toBeLessThanOrEqual(30);
    rb.unmount(); ra.unmount();
    expect(nm.governor.snapshot().global.animations).toBe(0);
  });
});

describe('cross-document isolation', () => {
  it('same animation name and same element ids in two documents never touch each other', async () => {
    (Element.prototype as any).animate = function () { return { finished: Promise.resolve(), cancel() {}, pause() {}, play() {} }; };
    const doc = '@animation(p, duration=100) {\n  @keyframe(0, opacity=0)\n  @keyframe(100, opacity=1)\n}\n@card(id="t", animate=p) {\n  T\n}\n@timeline(tl) {\n  @animate("t", opacity=[0, 1])\n}';
    const nm = createHost();
    const a = nm.create({ source: doc, security: { profile: 'trusted' } }), b = nm.create({ source: doc, security: { profile: 'trusted' } });
    const ra = render(createElement(NextMDView, { runtime: a.runtime })), rb = render(createElement(NextMDView, { runtime: b.runtime }));
    await act(async () => { await Promise.resolve(); });
    const names = [ra, rb].map((r) => /nmd-(\w+)-p/.exec(r.container.querySelector('style')!.textContent!)![1]);
    expect(names[0]).not.toBe(names[1]);
    act(() => { a.revoke('animation'); });
    const anim = (r: typeof ra) => !!r.container.querySelector<HTMLElement>('[data-nmd-deco]')!.style.animation;
    expect(anim(ra)).toBe(false); expect(anim(rb)).toBe(true);
    delete (Element.prototype as any).animate;
  });
  it('grants, locks, audit logs and violations are per instance', () => {
    const nm = createHost();
    const a = nm.create({ source: '@button("b", click=emit("x", {}))', security: { profile: 'untrusted' }, events: ['x'] }), b = nm.create({ source: '@button("b", click=emit("x", {}))', security: { profile: 'untrusted' }, events: ['x'] });
    a.grant('events.external'); a.unlock();
    expect(b.getPermissions().find((p) => p.permission === 'events.external')!.granted).toBe(false);
    expect(b.getSecurityState().lock.locked).toBe(true);
    expect(b.getSecurityState().audit.some((e) => e.kind === 'grant')).toBe(false);
  });
  it('a destroyed document leaves its siblings running', () => {
    const c = manual(); const nm = createHost({ scheduler: new Scheduler({ driver: c.driver }) });
    const mk = () => { const i = nm.create({ source: '@state n = 0\n@timer(fps=10, tick=n++)', security: { profile: 'trusted' } }); i.render(); return i; };
    const a = mk(), b = mk(); a.destroy(); c.advance(1000);
    expect(b.runtime.snapshot().state.n).toBe(10);
  });
});

describe('keyboard and focus', () => {
  it('a document that listens for keys never sees keystrokes typed into any field (its own or a password field), nor keys from outside', () => {
    const m = mountDoc('@state log = ""\n@state p = ""\n@card(keyDown=log += event.key) {\n  @input("pw", bind=p, type="password")\n  @button("b")\n}', { security: { profile: 'trusted' } });
    const pw = m.container.querySelector('input')!;
    act(() => { for (const k of 'hunter2') fireEvent.keyDown(pw, { key: k }); });
    expect(state(m, 'log')).toBe('');
    act(() => { fireEvent.keyDown(document.body, { key: 'x' }); fireEvent.keyDown(document.createElement('div'), { key: 'y' }); });
    expect(state(m, 'log')).toBe('');
    act(() => { fireEvent.keyDown(m.getByText('b'), { key: 'a', ctrlKey: true }); });
    expect(state(m, 'log')).toBe('a');
  });
});

describe('visual boundary', () => {
  it('motion cannot paint outside the message: the root clips as soon as a transform or animation is used', async () => {
    const m = mountDoc('@card(dx=300, dy=300, scale=4, rotate=90) {\n  big\n}', { security: { profile: 'trusted' } });
    await act(async () => { await Promise.resolve(); });
    expect(m.root.hasAttribute('data-nmd-motion')).toBe(true);
    const still = mountDoc('@card(pad=2) {\n  quiet\n}', { security: { profile: 'trusted' } });
    expect(still.root.hasAttribute('data-nmd-motion')).toBe(false);
  });
  it('an overlay opened by a synthetic (untrusted) event stays inside the message even when overlay.viewport is granted', async () => {
    const m = mountDoc('@modal(title="T", trigger="Abrir") {\n  corpo\n}', { security: { profile: 'trusted' }, trustSyntheticEvents: false }, { overlays: 'viewport' });
    m.inst.grant('overlay.viewport');
    act(() => { fireEvent.click(m.getByText('Abrir')); });
    expect(m.container.querySelector('[data-nmd-backdrop]')!.getAttribute('data-nmd-backdrop')).toBe('contained');
  });
});

describe('injection through the new surface', () => {
  const HOSTILE = ['</style><script>alert(1)</script>', 'x;}body{display:none}', 'url(javascript:alert(1))', '"><img src=x onerror=alert(1)>', '\\00003c', '{{constructor}}', 'a b', '../../etc/passwd'];
  it('hostile strings in animation names, ids, targets, keyframe colors and event payload props never reach DOM structure, CSS or selectors', async () => {
    (Element.prototype as any).animate = function () { return { finished: Promise.resolve(), cancel() {} }; };
    const parts: string[] = [];
    for (const h of HOSTILE) {
      const q = JSON.stringify(h);
      parts.push(`@animation(${q}, duration=100) {\n  @keyframe(0, bg=${q}, border=${q})\n  @keyframe(100, opacity=1)\n}`);
      parts.push(`@card(id=${q}, animate=${q}, ease=${q}, tooltip=${q}) {\n  c\n}`);
      parts.push(`@timeline(${q}) {\n  @animate(${q}, opacity=[0, 1], easing=${q})\n}`);
      parts.push(`@events(keyDown=null)`);
    }
    const m = mountDoc(parts.join('\n'), { security: { profile: 'trusted' } });
    await act(async () => { await Promise.resolve(); });
    expect(m.container.querySelectorAll('script,iframe,object,embed,link,meta,base').length).toBe(0);
    for (const s of Array.from(m.container.querySelectorAll('style'))) expect(s.textContent).toMatch(/^(@keyframes nmd-[\w-]+\{(\d+(\.\d+)?%\{[a-z-]+:[^;{}<>]*(;[a-z-]+:[^;{}<>]*)*\})+\})+$/);
    for (const el of Array.from(m.container.querySelectorAll('*'))) for (const a of Array.from(el.attributes)) { expect(a.name.startsWith('on')).toBe(false); }
    expect(document.body.querySelectorAll('[onerror],[onload]').length).toBe(0);
    delete (Element.prototype as any).animate;
  });
  it('the safe event object carries no function, node or prototype chain for any event type', () => {
    const m = mountDoc('@state seen = []\n@card(click=seen += [event], keyDown=seen += [event], drag=seen += [event]) {\n  a\n}', { security: { profile: 'trusted' } });
    act(() => { fireEvent.click(m.getByText('a')); fireEvent.keyDown(m.getByText('a'), { key: 'a' }); });
    const walk = (v: unknown, d = 0): void => { expect(d).toBeLessThan(5); if (v && typeof v === 'object') { expect(Object.getPrototypeOf(v) === Object.prototype || Array.isArray(v)).toBe(true); for (const x of Object.values(v)) walk(x, d + 1); } else expect(typeof v).not.toBe('function'); };
    walk(state(m, 'seen'));
  });
});
