// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost, type HostEvent } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { Scheduler, type Driver } from '@nextmd/runtime';
import { act, cleanup } from '../helpers/dom';

afterEach(cleanup);
const src = (f: string) => readFileSync(join(process.cwd(), 'examples', `${f}.mdx2`), 'utf8');
const click = async (el: Element) => { await act(async () => { await userEvent.setup().click(el); }); };
const btn = (c: HTMLElement, t: string) => Array.from(c.querySelectorAll('button')).find((b) => b.textContent === t)! as HTMLButtonElement;
const st = (inst: any, k: string) => inst.runtime.snapshot().state[k] as any;
function manual() {
  let t = 0; const q: { at: number; cb: () => void }[] = [];
  const driver: Driver = { now: () => t, schedule: (ms, cb) => { const e = { at: t + ms, cb }; q.push(e); return () => { const i = q.indexOf(e); if (i >= 0) q.splice(i, 1); }; } };
  return { driver, advance: (ms: number) => { const end = t + ms; for (;;) { q.sort((a, b) => a.at - b.at); const n = q[0]; if (!n || n.at > end) break; t = Math.max(t, n.at); q.shift(); n.cb(); } t = end; } };
}
function mount(name: string, host: object = {}, opts: object = {}) {
  const events: HostEvent[] = [];
  const nm = createHost({ trustSyntheticEvents: true, ...host });
  const inst = nm.create({ source: src(name), onEvent: (e) => events.push(e), ...opts });
  const r = render(createElement(NextMDView, { runtime: inst.runtime }));
  return { nm, inst, events, ...r };
}

describe('1. calculator locked until authorized', () => {
  it('is a static preview while locked; works after the host unlocks it (state.write and events.local are the only things it needs)', async () => {
    const m = mount('seg-01-calculadora-bloqueada', {}, { security: { profile: 'untrusted' } });
    expect(m.inst.getRequestedPermissions().map((p) => p.permission).sort()).toEqual(['events.local', 'state.write']);
    expect(m.inst.getSecurityState().lock.locked).toBe(true);
    await click(btn(m.container, '7'));
    expect(st(m.inst, 'display')).toBe('0');
    act(() => { m.inst.unlock(); });
    expect(st(m.inst, 'display')).toBe('0');                   // nothing replayed
    for (const k of ['7', '+', '5', '=']) await click(btn(m.container, k));
    expect(st(m.inst, 'display')).toBe(12);
    await click(btn(m.container, 'C'));
    expect(st(m.inst, 'display')).toBe('0');
  });
});

describe('2. form that requests external events', () => {
  it('nothing leaves the document until the host allows contact.submit; the request is scoped to that event', async () => {
    const reqs: any[] = [];
    const m = mount('seg-02-formulario-eventos-externos', {}, { security: { profile: 'untrusted', interactionLock: 'unlocked' }, events: { 'contact.submit': { fields: { name: 'string', message: 'string' } } }, onPermissionRequest: (r: any, info: any) => reqs.push({ r, info }) });
    const input = m.container.querySelector('input') as HTMLInputElement;
    await act(async () => { await userEvent.setup().type(input, 'Ana'); });
    await click(btn(m.container, 'Enviar'));
    expect(m.events).toHaveLength(0);                          // denied: no grant
    expect(m.inst.getSecurityState().violations.byReason['not-granted']).toBeGreaterThan(0);
    const req = m.inst.requestPermissions(['events.external'])!;
    expect(reqs[0].info.requested).toContain('events.external');
    expect(req.items[0]!.events).toEqual(['contact.submit']);
    expect(req.items[0]!.documentNote).toContain('envia sua mensagem');          // untrusted text: shown as data by the host UI
    act(() => { req.approve(); });
    await click(btn(m.container, 'Enviar'));
    expect(m.events.map((e) => e.name)).toEqual(['contact.submit']);
    act(() => { m.inst.respond(m.events[0]!.requestId, { data: { ok: true } }); });
    expect(m.container.textContent).toContain('Mensagem recebida');
  });
});

describe('3. dashboard with theme and reactive transitions', () => {
  it('bars animate their width through validated CSS transitions only with the animation permission', async () => {
    const trusted = mount('seg-03-dashboard-transicoes', {}, { security: { profile: 'trusted' } });
    const bars = () => Array.from(trusted.container.querySelectorAll<HTMLElement>('[data-nmd-deco]')).filter((e) => e.style.transition);
    expect(bars().length).toBe(4);
    expect(bars()[0]!.style.transition).toContain('width 500ms ease-out');
    const w0 = bars()[0]!.style.width;
    await click(btn(trusted.container, 'Semana'));
    expect(bars()[0]!.style.width).not.toBe(w0);
    cleanup();
    const plain = mount('seg-03-dashboard-transicoes', {}, { security: { profile: 'untrusted', interactionLock: 'unlocked' } });
    expect(Array.from(plain.container.querySelectorAll<HTMLElement>('[data-nmd-deco]')).filter((e) => e.style.transition)).toHaveLength(0);
  });
});

describe('4. vector drawing with animations / keyframes', () => {
  it('runs generated keyframes while authorized and stops on revoke; a locked copy stays still', async () => {
    const m = mount('seg-04-desenho-animado', {}, { security: { profile: 'trusted' } });
    await act(async () => { await Promise.resolve(); });
    const running = () => Array.from(m.container.querySelectorAll<HTMLElement>('[data-nmd-deco]')).filter((e) => e.style.animation).length;
    expect(running()).toBe(2);
    expect(m.container.querySelector('style[data-nmd-keyframes]')!.textContent).toContain('rotate(360deg)');
    act(() => { m.inst.revoke('animation'); });
    expect(running()).toBe(0);
    cleanup();
    const locked = mount('seg-04-desenho-animado', {}, { security: { profile: 'trusted', interactionLock: 'locked' } });
    await act(async () => { await Promise.resolve(); });
    expect(Array.from(locked.container.querySelectorAll<HTMLElement>('[data-nmd-deco]')).filter((e) => e.style.animation)).toHaveLength(0);
  });
});

describe('5. motion simulator on the shared scheduler', () => {
  it('ticks with delta in seconds, pauses from state, stops on revoke, and never catches up', async () => {
    const c = manual();
    const m = mount('seg-05-simulador-movimento', { scheduler: new Scheduler({ driver: c.driver }) }, { security: { profile: 'trusted' } });
    await act(async () => { await Promise.resolve(); });
    c.advance(1000);
    expect(st(m.inst, 'angle')).toBeGreaterThan(84); expect(st(m.inst, 'angle')).toBeLessThan(91);   // 90 °/s for ~1 s (the 30th tick lands on the boundary)
    await click(btn(m.container, 'Pausar'));
    const a = st(m.inst, 'angle'); c.advance(2000); expect(st(m.inst, 'angle')).toBe(a);
    await click(btn(m.container, 'Retomar')); c.advance(500);
    expect(st(m.inst, 'angle')).toBeGreaterThan(a);
    act(() => { m.inst.revoke('timer'); });
    const b = st(m.inst, 'angle'); c.advance(5000); expect(st(m.inst, 'angle')).toBe(b);
  });
});

describe('6. local tic-tac-toe', () => {
  it('plays and detects the winner with no JavaScript and no external capability', async () => {
    const m = mount('seg-06-jogo-da-velha', {}, { security: { profile: 'untrusted', interactionLock: 'unlocked' } });
    expect(m.inst.getRequestedPermissions().map((p) => p.permission).sort()).toEqual(['events.local', 'state.write']);
    const cells = () => Array.from(m.container.querySelectorAll('button')).slice(0, 9);
    for (const i of [0, 3, 1, 4, 2]) await click(cells()[i]!);       // X: 0,1,2 — O: 3,4
    expect(m.container.textContent).toContain('Vitória de X');
    await click(cells()[5]!);
    expect(st(m.inst, 'board')[5]).toBe('');                          // no moves after the end
    await click(btn(m.container, 'Reiniciar'));
    expect(st(m.inst, 'board').every((x: string) => x === '')).toBe(true);
  });
});

describe('7. carousel with events and reactive controls', () => {
  it('swipe and arrow keys (only with focus inside) change the slide; buttons are clamped by state', async () => {
    const m = mount('seg-07-carrossel-eventos', {}, { security: { profile: 'trusted' } });
    const slide = m.getByText(/Slide 1/);
    act(() => { fireEvent.pointerDown(slide, { clientX: 100, clientY: 0, pointerId: 1, isPrimary: true }); fireEvent.pointerMove(slide, { clientX: 40, clientY: 0, pointerId: 1, isPrimary: true }); fireEvent.pointerUp(slide, { clientX: 20, clientY: 0, pointerId: 1, isPrimary: true }); });
    expect(st(m.inst, 'idx')).toBe(1);
    act(() => { fireEvent.keyDown(m.getByText(/Slide 2/), { key: 'ArrowRight' }); });
    expect(st(m.inst, 'idx')).toBe(2);
    act(() => { fireEvent.keyDown(document.body, { key: 'ArrowLeft' }); });
    expect(st(m.inst, 'idx')).toBe(2);                                // no global key capture
    expect(btn(m.container, '›').disabled).toBe(true);
  });
});

describe('8. permissions revoked while running', () => {
  it('timer and animation stop at once, the pending ping is cancelled, and the document is told', async () => {
    const c = manual(); const cancels: string[] = [];
    const m = mount('seg-08-permissoes-revogadas', { scheduler: new Scheduler({ driver: c.driver }) }, { security: { profile: 'trusted' }, events: ['status.ping'], onCancel: (_: string, w: string) => cancels.push(w) });
    await act(async () => { await Promise.resolve(); });
    c.advance(3000); expect(st(m.inst, 'seconds')).toBe(3);
    await click(btn(m.container, 'Ping')); expect(m.events).toHaveLength(1); expect(m.inst.runtime.pendingRequests).toBe(1);
    act(() => { m.inst.revoke('events.external'); });
    expect(cancels).toEqual(['cancelled']); expect(m.inst.respond(m.events[0]!.requestId, { data: 1 })).toBe(false);
    expect(st(m.inst, 'last')).toBe('revogada: events.external');
    act(() => { m.inst.revoke('timer'); });
    c.advance(5000); expect(st(m.inst, 'seconds')).toBe(3);
    expect(st(m.inst, 'last')).toBe('revogada: timer');
    act(() => { m.inst.grant('timer'); });
    await act(async () => { await Promise.resolve(); });
    c.advance(2000); expect(st(m.inst, 'seconds')).toBe(5);           // restarts fresh, no catch-up of the 5 s it was off
  });
});

describe('9. a patch that asks for more', () => {
  const PATCH = '@patch {\n  @insert(after="inc") {\n    @button("pay", click=emit("pay.now", {}))\n  }\n}';
  it('reanalysis invalidates the grants that no longer cover the document and reports an escalation', () => {
    const m = mount('seg-09-patch-capacidade-extra', {}, { security: { profile: 'untrusted', interactionLock: 'unlocked' }, events: ['pay.now'] });
    m.inst.grant('events.external');
    expect(m.inst.runtime.gate.check('events.external', { event: 'pay.now' }).effect).toBe('allow');        // (bound to a document that did not emit anything)
    expect(m.inst.applyPatch(PATCH).ok).toBe(true);
    expect(m.inst.runtime.gate.check('events.external', { event: 'pay.now' }).effect).not.toBe('allow');
    expect(m.inst.getRequestedPermissions().map((p) => p.permission)).toContain('events.external');
    expect(m.inst.getSecurityState().violations.byReason['escalation']).toBe(1);
  });
  it('with reject-escalation the patch never lands', () => {
    const m = mount('seg-09-patch-capacidade-extra', {}, { security: { profile: 'untrusted', patches: 'reject-escalation' }, events: ['pay.now'] });
    const before = m.inst.exportSource();
    expect(m.inst.applyPatch(PATCH).ok).toBe(false);
    expect(m.inst.exportSource()).toBe(before);
  });
});

describe('10. a conversation of independent documents', () => {
  it('each message is its own instance with its own profile, state, lock and grants', async () => {
    const nm = createHost({ trustSyntheticEvents: true });
    const events: HostEvent[] = [];
    const make = (f: string, o: object) => { const inst = nm.create({ source: readFileSync(join(process.cwd(), 'examples', 'conversation', `${f}.mdx2`), 'utf8'), onEvent: (e) => events.push(e), ...o }); const r = render(createElement(NextMDView, { runtime: inst.runtime })); return { inst, r }; };
    const a = make('mensagem-1-previa', { security: { profile: 'preview' } });
    const b = make('mensagem-2-local', { security: { profile: 'untrusted', interactionLock: 'unlocked' } });
    const c = make('mensagem-3-confiavel', { security: { profile: 'trusted' }, events: ['poll.vote'] });
    await click(btn(a.r.container, 'não faz nada')); expect(st(a.inst, 'n')).toBe(0);
    await click(btn(b.r.container, '+1')); await click(btn(b.r.container, '+1')); expect(st(b.inst, 'n')).toBe(2);
    await click(btn(c.r.container, 'Votar sim')); expect(events.map((e) => [e.instanceId, e.name])).toEqual([[c.inst.id, 'poll.vote']]);
    b.inst.lock();                                               // locking one message does not touch the others
    await click(btn(b.r.container, '+1')); expect(st(b.inst, 'n')).toBe(2);
    expect(c.inst.getSecurityState().lock.locked).toBe(false);
    expect(a.inst.grant('events.external')).toBeNull();          // a preview cannot be granted anything
    expect(nm.size).toBe(3);
    b.inst.destroy(); expect(nm.size).toBe(2); expect(st(c.inst, 'vote').status).toBe('pending');
  });
});
