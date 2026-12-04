// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { authorizedKey, EVENT_CATALOG, makeSafeEvent, rawUiEvent } from '@nextmd/core';
import { Dispatcher } from '@nextmd/runtime';
import { act, cleanup, mountDoc } from '../helpers/dom';
import { fireEvent } from '@testing-library/react';

afterEach(cleanup);
const state = (m: ReturnType<typeof mountDoc>, k: string) => m.inst.runtime.snapshot().state[k] as any;

describe('safe event object', () => {
  it('is plain, frozen, serializable and contains only the known fields', () => {
    const e = makeSafeEvent(rawUiEvent({ type: 'click', x: 10.126, y: -3, evil: () => 1, target: document.body, value: { a: 1 }, __proto__: { polluted: 1 } }));
    expect(Object.isFrozen(e)).toBe(true);
    expect(e).toMatchObject({ type: 'click', x: 10.13, y: -3, value: null });
    expect(JSON.parse(JSON.stringify(e))).toEqual({ ...e });
    expect(Object.keys(e)).not.toContain('evil'); expect(Object.keys(e)).not.toContain('target');
    expect(Object.getPrototypeOf(e)).toBe(Object.prototype);
  });
  it('ignores objects the renderer did not register (a DOM/React event passed by mistake leaks nothing)', () => {
    const fake = { type: 'click', x: 99, y: 99, key: 'a', value: 'secret', target: document.body };
    const e = makeSafeEvent(fake, 'click');
    expect(e.x).toBe(0); expect(e.key).toBe(''); expect(e.value).toBe(null);
  });
  it('clamps numbers, limits strings, filters keys and unknown event types', () => {
    const e = makeSafeEvent(rawUiEvent({ type: 'rm -rf', x: 1e12, y: NaN, value: 'x'.repeat(5000), key: 'Dead', id: 'bad id!', direction: 'sideways', animation: '<script>' }), 'tick');
    expect(e.type).toBe('tick'); expect(e.x).toBe(1_000_000); expect(e.y).toBe(0); expect(e.value).toHaveLength(2000);
    expect(e.key).toBe(''); expect(e.id).toBe(''); expect(e.direction).toBe(''); expect(e.animation).toBe('script');
    expect(authorizedKey('Enter')).toBe('Enter'); expect(authorizedKey('a')).toBe('a'); expect(authorizedKey('ç')).toBe(''); expect(authorizedKey('Process')).toBe('');
  });
  it('the catalog covers the specified events', () => {
    for (const n of ['click', 'doubleClick', 'pointerDown', 'pointerUp', 'pointerMove', 'enter', 'leave', 'keyDown', 'keyUp', 'input', 'change', 'focus', 'blur', 'submit', 'reset', 'dragStart', 'drag', 'dragEnd', 'swipe', 'mount', 'unmount', 'suspend', 'resume', 'enterViewport', 'leaveViewport', 'animationStart', 'animationEnd', 'animationCancel', 'animationIteration', 'play', 'pause', 'ended', 'loaded', 'error', 'tick', 'timeout', 'granted', 'revoked']) expect(EVENT_CATALOG[n], n).toBeDefined();
  });
});

describe('events reach actions through the universal path', () => {
  it('any component accepts universal events; `event` carries only safe data', async () => {
    const m = mountDoc('@state log = []\n@state last = 0\n@card(click=last = event.type, doubleClick=last = "dbl", id="c") {\n  hello\n}\n@badge("b", click=last = event.button)');
    await act(async () => { await userEvent.setup().click(m.getByText('hello')); });
    expect(state(m, 'last')).toBe('click');
    await act(async () => { await userEvent.setup().dblClick(m.getByText('hello')); });
    expect(state(m, 'last')).toBe('dbl');
  });
  it('`event` is defined in actions only; reading it elsewhere is a diagnostic', () => {
    const m = mountDoc('@state a = 0\n@button("x", click=a = event.x)\n{{ event.x }}');
    const codes = m.inst.diagnostics.map((d) => d.code + ':' + d.message);
    expect(codes.some((c) => /event/.test(c))).toBe(true);
  });
  it('event.* is read-only and cannot reach host objects', async () => {
    const m = mountDoc('@state a = 0\n@button("x", click=event.x = 5)\n@button("y", click=a = event.constructor)');
    await act(async () => { await userEvent.setup().click(m.getByText('x')); await userEvent.setup().click(m.getByText('y')); });
    expect(state(m, 'a')).toBe(0);
  });
  it('keyboard events: only while the component has focus, never from typing in fields, only authorized keys', async () => {
    const m = mountDoc('@state k = ""\n@state t = ""\n@card(keyDown=k = event.key) {\n  @input("campo", bind=t)\n  @button("btn")\n}');
    const btn = m.getByText('btn');
    act(() => { fireEvent.keyDown(btn, { key: 'ArrowLeft' }); });
    expect(state(m, 'k')).toBe('ArrowLeft');
    act(() => { fireEvent.keyDown(btn, { key: 'Process' }); });
    expect(state(m, 'k')).toBe('');
    act(() => { fireEvent.keyDown(btn, { key: 'q' }); });
    expect(state(m, 'k')).toBe('q');
    const input = m.container.querySelector('input')!;
    act(() => { fireEvent.keyDown(input, { key: 'Enter' }); });
    expect(state(m, 'k')).toBe('q');                                // typing inside a field is not observable by the document handler
    const outside = document.createElement('button'); document.body.appendChild(outside);
    act(() => { fireEvent.keyDown(outside, { key: 'x' }); });         // no global key capture
    expect(state(m, 'k')).toBe('q');
    outside.remove();
  });
  it('document-level @events: mount runs once with lifecycle origin; keyDown only with focus inside the document', async () => {
    const m = mountDoc('@state n = 0\n@state key = ""\n@events(mount=n++, keyDown=key = event.key)\nhi');
    expect(state(m, 'n')).toBe(1);
    expect(m.root.getAttribute('tabindex')).toBe('0');
    act(() => { fireEvent.keyDown(m.root, { key: 'Escape' }); });
    expect(state(m, 'key')).toBe('Escape');
    act(() => { fireEvent.keyDown(document.body, { key: 'x' }); });
    expect(state(m, 'key')).toBe('Escape');
  });
  it('suspend/resume and granted/revoked reach @events; automatic events never count as gestures', () => {
    const m = mountDoc('@state s = []\n@events(suspend=s += [1], resume=s += [2], granted=s += [3], revoked=s += [4])', { security: { profile: 'trusted' } });
    m.inst.suspend(); m.inst.resume();
    m.inst.grant('overlay.viewport'); m.inst.revoke('overlay.viewport');
    expect(state(m, 's')).toEqual([1, 2, 3, 4]);
    expect(m.inst.runtime.currentOrigin).toBe('host');
  });
  it('disabled controls and inert forms run no events at all', async () => {
    const m = mountDoc('@state n = 0\n@form(disabled=true) {\n  @card(click=n++) {\n    inside\n  }\n}\n@button("x", disabled=true, doubleClick=n++)');
    await act(async () => { await userEvent.setup().click(m.getByText('inside')); });
    expect(state(m, 'n')).toBe(0);
  });
  it('drag and swipe are recognized from pointer movement, with relative deltas', () => {
    const m = mountDoc('@state d = ""\n@state w = ""\n@card(drag=d = event.dx, swipe=w = event.direction) {\n  area\n}');
    const area = m.getByText('area');
    act(() => { fireEvent.pointerDown(area, { clientX: 0, clientY: 0, pointerId: 1, isPrimary: true }); });
    act(() => { fireEvent.pointerMove(area, { clientX: 30, clientY: 2, pointerId: 1, isPrimary: true }); });
    act(() => { fireEvent.pointerUp(area, { clientX: 80, clientY: 4, pointerId: 1, isPrimary: true }); });
    expect(state(m, 'd')).toBe(30);
    expect(state(m, 'w')).toBe('right');
  });
});

describe('Dispatcher limits', () => {
  const mkd = (limits: object = {}) => { let t = 0; const timers: [number, () => void][] = []; const d = new Dispatcher(limits, () => t, (ms, fn) => { const e: [number, () => void] = [t + ms, fn]; timers.push(e); return () => { const i = timers.indexOf(e); if (i >= 0) timers.splice(i, 1); }; }); return { d, adv: (ms: number) => { t += ms; for (const e of [...timers]) if (e[0] <= t) { timers.splice(timers.indexOf(e), 1); e[1](); } }, timers }; };
  it('rate limits one handler per second and the whole document', () => {
    const { d, adv } = mkd({ maxPerSecond: 3, maxPerSecondDoc: 5 });
    const r = Array.from({ length: 5 }, () => d.dispatch('a', false, () => 'ok'));
    expect(r.filter((x) => x === 'ran')).toHaveLength(3);
    adv(1001);
    const docs = ['b', 'c', 'd', 'e', 'f', 'g'].map((k) => d.dispatch(k, false, () => 'ok'));
    expect(docs.filter((x) => x === 'ran')).toHaveLength(5); expect(docs.at(-1)).toBe('dropped-doc-rate');
  });
  it('coalesces high-frequency events: one trailing run with the LATEST event', () => {
    const { d, adv } = mkd({ coalesceMs: 50 });
    const seen: number[] = [];
    for (let i = 0; i < 10; i++) { d.dispatch('m', true, () => { seen.push(i); return 'ok'; }); adv(5); }
    adv(100);
    expect(seen[0]).toBe(0); expect(seen.at(-1)).toBe(9); expect(seen.length).toBeLessThan(5);
  });
  it('prevents reentrancy and limits depth and transactions', () => {
    const { d } = mkd({ maxDepth: 2, maxPerTransaction: 4 });
    let inner = '';
    d.dispatch('a', false, () => { inner = d.dispatch('a', false, () => 'ok'); return 'ok'; });
    expect(inner).toBe('dropped-reentrant');
    const { d: d2 } = mkd({ maxDepth: 2 });
    let deep = '';
    d2.dispatch('a', false, () => { d2.dispatch('b', false, () => { deep = d2.dispatch('c', false, () => 'ok'); return 'ok'; }); return 'ok'; });
    expect(deep).toBe('dropped-depth');
    const { d: d3 } = mkd({ maxPerTransaction: 4, maxPerSecond: 100 });
    const rs = Array.from({ length: 6 }, (_, i) => d3.dispatch('k' + i, false, () => 'ok'));
    expect(rs.filter((x) => x === 'dropped-transaction')).toHaveLength(2);
  });
  it('a handler that keeps failing is disabled for a cool-down (blocked ≠ failed)', () => {
    const { d, adv } = mkd({ breakerErrors: 3, breakerCooldownMs: 1000, maxPerSecond: 100 });
    for (let i = 0; i < 3; i++) d.dispatch('x', false, () => 'error');
    adv(1); expect(d.dispatch('x', false, () => 'ok')).toBe('tripped');
    adv(1500); expect(d.dispatch('x', false, () => 'ok')).toBe('ran');
    for (let i = 0; i < 20; i++) { adv(1); d.dispatch('y', false, () => 'blocked'); }
    expect(d.dispatch('y', false, () => 'ok')).toBe('ran');
  });
  it('destroy cancels coalesced work', () => {
    const { d, adv, timers } = mkd({ coalesceMs: 50 });
    const fn = vi.fn(() => 'ok' as const);
    d.dispatch('m', true, fn); d.dispatch('m', true, fn);
    d.destroy(); adv(500);
    expect(fn).toHaveBeenCalledTimes(1); expect(timers).toHaveLength(0);
  });
});

describe('locked documents and events', () => {
  it('universal events are blocked while locked and are not replayed after unlock', async () => {
    const m = mountDoc('@state n = 0\n@card(click=n++) {\n  area\n}', { security: { profile: 'trusted', interactionLock: 'locked' } });
    await act(async () => { await userEvent.setup().click(m.getByText('area')); });
    act(() => { m.inst.unlock(); });
    expect(state(m, 'n')).toBe(0);
    await act(async () => { await userEvent.setup().click(m.getByText('area')); });
    expect(state(m, 'n')).toBe(1);
  });
  it('mount handlers do not run while the document is locked (and are not replayed on unlock)', () => {
    const m = mountDoc('@state n = 0\n@events(mount=n++)', { security: { profile: 'trusted', interactionLock: 'locked' } });
    act(() => { m.inst.unlock(); });
    expect(state(m, 'n')).toBe(0);
  });
});
