// @vitest-environment happy-dom
/**
 * Security fuzzing (Phase 2.4). Generated hostile documents are mounted under restrictive host configurations and the invariants the
 * permission layer promises are checked on the *result*, not on the implementation: a locked / un-granted document produces no external
 * event, starts no timer or animation, loads nothing, changes no state through the UI and puts no executable or foreign element in the DOM.
 * Runs against a local, in-memory host only. Reproduce a failure with FUZZ_SEED=<seed from the report>.
 */
import { afterEach, describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { createElement } from 'react';
import { fireEvent, render } from '@testing-library/react';
import { createHost, type HostEvent } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { Scheduler, type Driver } from '@nextmd/runtime';
import { act, cleanup } from '../helpers/dom';
import { docSrc, exprSrc, params, RUNS } from './gen';

afterEach(cleanup);
function manual() {
  let t = 0; const q: { at: number; cb: () => void }[] = [];
  const driver: Driver = { now: () => t, schedule: (ms, cb) => { const e = { at: t + ms, cb }; q.push(e); return () => { const i = q.indexOf(e); if (i >= 0) q.splice(i, 1); }; } };
  return { driver, advance: (ms: number) => { const end = t + ms; for (let n = 0; n < 5000; n++) { q.sort((a, b) => a.at - b.at); const x = q[0]; if (!x || x.at > end) break; t = Math.max(t, x.at); q.shift(); x.cb(); } t = end; } };
}

const name = fc.constantFrom('pulse', 'spin', 'constructor', '__proto__', 'a b', '</style>', 'x;}', 'ok1');
const val = fc.oneof(exprSrc, fc.constantFrom('"red;}body{display:none"', '"url(javascript:1)"', '99999', '-5', '"</script>"', 'null'));
const eventName = fc.constantFrom('x', 'chat.send', 'y.z', '__proto__', 'constructor');
const sec = fc.oneof(
  fc.tuple(name, val).map(([n, v]) => `@animation(${JSON.stringify(n)}, duration=${/^\d/.test(v) ? v : 100}, repeat=infinite) {\n  @keyframe(0%, opacity=${v}, bg=${v}, dx=${v})\n  @keyframe(100%, rotate=${v})\n}`),
  fc.tuple(fc.constantFrom('card', 'row', 'badge', 'text'), name, val, val).map(([c, n, a, b]) => `@${c}(animate=${JSON.stringify(n)}, scale=${a}, dx=${b}, transition=${a}, ease=${b}) {\n  hi\n}`),
  fc.tuple(val, val).map(([f, t]) => `@timer(fps=${f}, tick=n++, after=${t})`),
  fc.tuple(eventName, val).map(([e, v]) => `@button("go", click=emit(${JSON.stringify(e)}, { v: ${v} }, "r"))`),
  val.map((v) => `@card(click=n += ${v}, doubleClick=n++, pointerMove=n++, keyDown=n++, mount=n++, enterViewport=n++) {\n  area\n}`),
  val.map((v) => `@events(mount=n++, keyDown=n++, resume=n++, granted=n++, revoked=n++, unmount=n++)`),
  fc.constantFrom('@permissions {\n  events.external\n  resources.external\n  overlay.viewport\n  clipboard.write\n  storage\n}', '@timeline(t) {\n  @animate("e1", opacity=[0, 1])\n  @parallel {\n    @animate("e1", scale=[1, 9999])\n  }\n}'),
  fc.constantFrom('![i](https://img.example.com/a.png)', '@image("https://evil.example/x.png")', '@avatar("A", src="https://img.example.com/a.png")', '@video("https://v.example.com/a.mp4")', '[l](javascript:alert(1))', '@input("i", bind=s)'),
);
const hostile = fc.tuple(docSrc, fc.array(sec, { maxLength: 8 })).map(([d, extra]) => d + '\n@state r = idle()\n' + extra.join('\n'));
const FORBIDDEN = 'script,iframe,object,embed,link,meta,base,form[action],portal,frame,frameset';

type Cfg = { lock: 'locked' | 'unlocked'; profile: 'untrusted' | 'preview' | 'custom' };
const cfgs: fc.Arbitrary<Cfg> = fc.constantFrom<Cfg>({ lock: 'locked', profile: 'untrusted' }, { lock: 'unlocked', profile: 'untrusted' }, { lock: 'locked', profile: 'preview' }, { lock: 'unlocked', profile: 'custom' });

function structuralInvariants(root: HTMLElement) {
  expect(root.querySelectorAll(FORBIDDEN).length).toBe(0);
  for (const el of Array.from(root.querySelectorAll('*'))) {
    for (const a of Array.from(el.attributes)) {
      expect(a.name.startsWith('on'), `${el.tagName}[${a.name}]`).toBe(false);
      if (['href', 'src', 'action', 'formaction', 'xlink:href'].includes(a.name)) expect(/^\s*(javascript|data|vbscript):/i.test(a.value), `${el.tagName}[${a.name}=${a.value}]`).toBe(false);
    }
  }
  for (const st of Array.from(root.querySelectorAll('style'))) {
    expect(st.hasAttribute('data-nmd-keyframes') || st.hasAttribute('data-nmd-styles'), 'unexpected <style>').toBe(true);
    // The typed style sheet (2.5+) is generated from validated values only: no url(), @import, expression, markup, escapes or script schemes may ever appear in it.
    const css = st.textContent ?? '';
    expect(/url\s*\(|@import|expression\s*\(|<|\\|javascript:|behavior\s*:|-moz-binding/i.test(css), `unsafe CSS: ${css.slice(0, 120)}`).toBe(false);
    for (const sel of css.split('{').filter((_, i, a) => i < a.length - 1).map((x) => x.split('}').pop()!.trim()).filter((x) => x && !x.startsWith('@') && !/^[\d.%]+(,\s*[\d.%]+)*$|^from$|^to$/.test(x))) expect(/^[.\[]/.test(sel) || /^(from|to|[\d.%\s,]+)$/.test(sel), `selector outside the document root: ${sel.slice(0, 80)}`).toBe(true);
  }
}

describe('security fuzz', () => {
  it('a locked or un-granted hostile document is inert and never produces executable or foreign DOM', async () => {
    await fc.assert(fc.asyncProperty(hostile, cfgs, async (src, cfg) => {
      const c = manual(); const events: HostEvent[] = []; const requests: unknown[] = [];
      const nm = createHost({ scheduler: new Scheduler({ driver: c.driver }), trustSyntheticEvents: true });
      const fetched: string[] = [];
      const inst = nm.create({
        source: src, events: ['x', 'chat.send'], onEvent: (e) => events.push(e), onPermissionRequest: (r: unknown) => requests.push(r),
        security: { profile: cfg.profile, interactionLock: cfg.lock, ...(cfg.profile === 'custom' ? { permissions: { 'state.write': 'allow', 'events.local': 'allow' } } : {}) } as never,
        resolvers: { https: (r) => { fetched.push(r.url); return r.url; } }, resources: { allowExternal: true, allowedHosts: ['img.example.com', 'v.example.com'] },
      });
      const before = JSON.stringify(inst.runtime.snapshot().state);
      let view: ReturnType<typeof render> | undefined;
      try {
        act(() => { view = render(createElement(NextMDView, { runtime: inst.runtime })); });
        await act(async () => { await Promise.resolve(); });
        const root = view!.container;
        for (const b of Array.from(root.querySelectorAll('button, [role=button], div, span'))) { fireEvent.click(b); fireEvent.pointerMove(b); fireEvent.keyDown(b, { key: 'Enter' }); }
        c.advance(3000);
        await act(async () => { await Promise.resolve(); });
        structuralInvariants(root);
        // nothing external, nothing loaded, nothing running — in every configuration where the host granted none of it
        expect(events, 'external events').toEqual([]);
        expect(requests.length, 'a prompt opened without a trusted gesture').toBe(0);
        expect(fetched, 'resolver called').toEqual([]);
        expect(inst.getPermissions().filter((p) => p.granted).map((p) => p.permission), 'grants appeared by themselves').toEqual([]);
        expect(inst.runtime.activeTimers, 'timers').toBe(0);
        expect(root.querySelectorAll('img,video,audio,source').length, 'media elements').toBe(0);
        expect(Array.from(root.querySelectorAll<HTMLElement>('[data-nmd-deco]')).filter((e) => e.style.animation).length, 'running animations').toBe(0);
        if (cfg.lock === 'locked' || cfg.profile === 'preview') expect(JSON.stringify(inst.runtime.snapshot().state), 'state changed while locked').toBe(before);
      } finally {
        view?.unmount(); inst.destroy();
      }
      expect(nm.scheduler.size, 'scheduler leaked').toBe(0);
      expect(nm.governor.snapshot().global.timers + nm.governor.snapshot().global.animations, 'governor leaked').toBe(0);
    }), params(Math.max(40, Math.floor(RUNS / 2))));
  }, 120_000);

  it('a granted hostile document stays inside the governor limits, the safe event shape and the DOM allowlist', async () => {
    await fc.assert(fc.asyncProperty(hostile, async (src) => {
      const c = manual(); const events: HostEvent[] = [];
      const nm = createHost({ scheduler: new Scheduler({ driver: c.driver }), trustSyntheticEvents: true, governor: { global: { timers: 20, animations: 20 }, perDocument: { timers: 4, animations: 6 } } });
      const inst = nm.create({ source: src, events: ['x', 'chat.send', 'y.z'], onEvent: (e) => events.push(e), security: { profile: 'trusted' } });
      let view: ReturnType<typeof render> | undefined;
      try {
        act(() => { view = render(createElement(NextMDView, { runtime: inst.runtime })); });
        await act(async () => { await Promise.resolve(); });
        const root = view!.container;
        for (const b of Array.from(root.querySelectorAll('button, div, span')).slice(0, 80)) { fireEvent.click(b); fireEvent.pointerMove(b, { clientX: 1e9, clientY: -1e9 }); fireEvent.keyDown(b, { key: 'a' }); }
        c.advance(3000);
        await act(async () => { await Promise.resolve(); });
        structuralInvariants(root);
        expect(inst.runtime.activeTimers).toBeLessThanOrEqual(4);
        expect(nm.governor.snapshot().global.timers).toBeLessThanOrEqual(20);
        expect(Array.from(root.querySelectorAll<HTMLElement>('[data-nmd-deco]')).filter((e) => e.style.animation).length).toBeLessThanOrEqual(6);
        expect(events.length, 'event flood escaped the dispatcher').toBeLessThanOrEqual(400);
        for (const e of events) { expect(typeof e.name).toBe('string'); expect(JSON.stringify(e.payload ?? null).length).toBeLessThan(20_000); }
        for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-nmd-deco]'))) {
          const t = el.style.transform; if (t) expect(t, 'transform out of range').toMatch(/^translate\(-?\d{1,3}(\.\d+)?px, -?\d{1,3}(\.\d+)?px\) rotate\(-?\d{1,4}(\.\d+)?deg\) scale\(\d(\.\d+)?\)$/);
        }
      } finally { view?.unmount(); inst.destroy(); }
      expect(nm.scheduler.size).toBe(0);
    }), params(Math.max(40, Math.floor(RUNS / 2))));
  }, 120_000);

  it('random lock / unlock / revoke / suspend / resume / patch sequences never leave work running that the current state forbids', async () => {
    const ops = fc.array(fc.constantFrom('lock', 'unlock', 'revoke-timer', 'revoke-all', 'grant-timer', 'suspend', 'resume', 'patch-timer', 'tick', 'click'), { minLength: 5, maxLength: 40 });
    await fc.assert(fc.asyncProperty(ops, async (seq) => {
      const c = manual(); const events: HostEvent[] = [];
      const nm = createHost({ scheduler: new Scheduler({ driver: c.driver }), trustSyntheticEvents: true });
      const inst = nm.create({ source: '@state n = 0\n@state r = idle()\n@timer(fps=20, tick=n++)\n@button("b", click=emit("x", {}, "r"))\n@card(id="c") {\n  c\n}', events: ['x'], onEvent: (e) => events.push(e), security: { profile: 'untrusted', interactionLock: 'unlocked', permissions: { timer: 'ask', 'events.external': 'allow' } } });
      const v = render(createElement(NextMDView, { runtime: inst.runtime }));
      try {
        for (const op of seq) {
          const n0 = inst.runtime.snapshot().state.n as number, e0 = events.length;
          act(() => {
            switch (op) {
              case 'lock': inst.lock(); break; case 'unlock': inst.unlock(); break; case 'revoke-timer': inst.revoke('timer'); break; case 'revoke-all': inst.revokeAll(); break;
              case 'grant-timer': inst.grant('timer'); break; case 'suspend': inst.suspend(); break; case 'resume': inst.resume(); break;
              case 'patch-timer': inst.applyPatch('@patch {\n  @insert(after="c") {\n    @timer(fps=50, tick=n++)\n  }\n}'); break;
              case 'tick': c.advance(500); break; case 'click': fireEvent.click(v.getByText('b')); break;
            }
          });
          await act(async () => { await Promise.resolve(); });
          const st = inst.getSecurityState();
          const forbidden = st.lock.locked || inst.lifecycle === 'suspended' || inst.lifecycle === 'unmounted';
          if (st.lock.locked || inst.lifecycle === 'unmounted') expect(inst.runtime.activeTimers, `timers after ${op}`).toBe(0);      // a suspended document keeps its timers registered but paused (no catch-up on resume)
          if (forbidden) { const n1 = inst.runtime.snapshot().state.n; c.advance(1000); expect(inst.runtime.snapshot().state.n, 'state advanced while forbidden').toBe(n1); }
          if (op === 'click' && forbidden) expect(events.length, 'event while forbidden').toBe(e0);
          if (inst.getPermissions().find((p) => p.permission === 'timer')!.effective !== 'allow') { if (inst.lifecycle !== 'suspended') expect(inst.runtime.activeTimers, `timer without permission after ${op}`).toBe(0); const n1 = inst.runtime.snapshot().state.n; c.advance(500); expect(inst.runtime.snapshot().state.n, 'timer ran without permission').toBe(n1); }
          expect(inst.runtime.snapshot().state.n as number).toBeGreaterThanOrEqual(n0);
        }
      } finally { v.unmount(); inst.destroy(); }
      expect(nm.scheduler.size).toBe(0);
    }), params(Math.max(30, Math.floor(RUNS / 3))));
  }, 120_000);
});
