// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { parse } from '@nextmd/parser';
import { createHost } from '@nextmd/host';
import { planTimeline } from '@nextmd/renderer-react';
import { act, cleanup, mountDoc } from '../helpers/dom';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const ANIM = '@animation(pulse, duration=800, repeat=infinite, direction=alternate) {\n  @keyframe(0%, opacity=1, scale=1)\n  @keyframe(100%, opacity=0.4, scale=1.2)\n}\n';
const box = (m: ReturnType<typeof mountDoc>) => m.container.querySelector('[data-nmd-deco]') as HTMLElement;
const sec = (extra: object = {}) => ({ security: { profile: 'trusted', ...extra } as any });

describe('syntax and validation', () => {
  it('`50%` is accepted as a keyframe offset', () => {
    const { document, diagnostics } = parse('@keyframe(0%, opacity=1)\n@keyframe(50%, opacity=0.5)\n{{ 5 % 2 }}');
    expect(diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect((document.children[0] as any).args[0].value.value).toBe(0);
  });
  it('definitions are validated and clamped: bad names dropped, values clamped, keyframes and definitions limited', () => {
    const many = Array.from({ length: 60 }, (_, i) => `@animation(a${i}, duration=1) {\n  @keyframe(0%, opacity=9, scale=99, dx=9999)\n}\n`).join('');
    const m = mountDoc(ANIM + '@animation(bad name!, duration=5) {\n  @keyframe(0, opacity=1)\n}\n' + many + '@card(animate=pulse) {\n  x\n}', sec());
    const defs = m.inst.runtime.render().animations;
    expect(defs.pulse).toMatchObject({ duration: 800, repeat: 'infinite', direction: 'alternate' });
    expect(Object.keys(defs).length).toBeLessThanOrEqual(50);
    expect(defs['bad name!']).toBeUndefined();
    expect(defs.a0!.duration).toBe(16);
    expect(defs.a0!.keyframes[0]!.props).toMatchObject({ opacity: 1, scale: 4, dx: 300 });
  });
});

describe('animate= is gated, typed and injection-free', () => {
  it('runs with the animation permission, with the document\'s own keyframe name', async () => {
    const m = mountDoc(ANIM + '@card(animate=pulse) {\n  hello\n}', sec());
    await act(async () => { await Promise.resolve(); });
    const el = box(m);
    expect(el.style.animation).toMatch(/^nmd-[\w]+-pulse 800ms ease 0ms infinite alternate none$/);
    const css = m.container.querySelector('style[data-nmd-keyframes]')!.textContent!;
    expect(css).toMatch(/^@keyframes nmd-\w+-pulse\{0%\{opacity:1;transform:translate\(0px,0px\) rotate\(0deg\) scale\(1\)\}100%\{opacity:0\.4;transform:translate\(0px,0px\) rotate\(0deg\) scale\(1\.2\)\}\}$/);
  });
  it('no permission → no animation; grant starts it; revoke stops it immediately; the host can refuse infinite loops only', async () => {
    const m = mountDoc(ANIM + '@card(animate=pulse) {\n  hello\n}', { security: { profile: 'untrusted', interactionLock: 'unlocked' } });
    await act(async () => { await Promise.resolve(); });
    expect(box(m).style.animation).toBe('');
    act(() => { m.inst.grant('animation'); }); await act(async () => { await Promise.resolve(); });
    expect(box(m).style.animation).not.toBe('');
    act(() => { m.inst.revoke('animation'); });
    expect(box(m).style.animation).toBe('');
    act(() => { m.inst.security.manager.setPolicy('animation', { default: 'allow', resources: { infinite: 'deny' } }); });
    await act(async () => { await Promise.resolve(); });
    expect(box(m).style.animation).toBe('');
    const finite = mountDoc('@animation(once, duration=300) {\n  @keyframe(0, opacity=0)\n  @keyframe(100, opacity=1)\n}\n@card(animate=once) {\n  y\n}', { security: { profile: 'custom', interactionLock: 'unlocked', permissions: { animation: { default: 'allow', resources: { infinite: 'deny' } } } } });
    await act(async () => { await Promise.resolve(); });
    expect(box(finite).style.animation).not.toBe('');
  });
  it('locked documents show no animation at all; reduced motion disables it', async () => {
    const locked = mountDoc(ANIM + '@card(animate=pulse) {\n  hello\n}', sec({ interactionLock: 'locked' }));
    await act(async () => { await Promise.resolve(); });
    expect(box(locked).style.animation).toBe('');                          // `animation` is an effect: denied while locked
    cleanup();
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: /reduce/.test(q), media: q, addEventListener() {}, removeEventListener() {} }));
    const m = mountDoc(ANIM + '@card(animate=pulse) {\n  hello\n}', sec());
    await act(async () => { await Promise.resolve(); });
    expect(box(m).style.animation).toBe('');
    vi.unstubAllGlobals();
  });
  it('the governor limits simultaneous animations per document', async () => {
    const src = ANIM + '@card(animate=pulse) {\n  a\n}\n@card(animate=pulse) {\n  b\n}\n@card(animate=pulse) {\n  c\n}';
    const nm = createHost({ governor: { perDocument: { animations: 2 } } });
    const inst = nm.create({ source: src, security: { profile: 'trusted' } });
    const { render } = await import('@testing-library/react');
    const { createElement } = await import('react');
    const { NextMDView } = await import('@nextmd/renderer-react');
    const r = render(createElement(NextMDView, { runtime: inst.runtime }));
    await act(async () => { await Promise.resolve(); });
    const running = Array.from(r.container.querySelectorAll<HTMLElement>('[data-nmd-deco]')).filter((e) => e.style.animation).length;
    expect(running).toBe(2);
    expect(inst.runtime.meter.usage().refused).toBeGreaterThan(0);
  });
  it('hostile values never reach the generated CSS', async () => {
    const m = mountDoc('@animation(x, duration=100) {\n  @keyframe(0, bg="red;}body{display:none", border="url(javascript:1)")\n  @keyframe(100, opacity=1)\n}\n@card(animate=x) {\n  hi\n}', sec());
    await act(async () => { await Promise.resolve(); });
    const css = m.container.querySelector('style[data-nmd-keyframes]')?.textContent ?? '';
    expect(css).not.toMatch(/body|javascript|url\(|display:none/);
  });
  it('animation events (start/end) reach the document; they are never user gestures', async () => {
    const m = mountDoc(ANIM.replace('repeat=infinite', 'repeat=1') + '@state s = []\n@card(animate=pulse, animationStart=s += [event.type], animationEnd=s += [event.animation]) {\n  hello\n}', sec());
    await act(async () => { await Promise.resolve(); });
    act(() => { fireEvent.animationStart(box(m)); fireEvent.animationEnd(box(m)); });
    expect(m.inst.runtime.snapshot().state.s).toEqual(['animationStart', 'pulse']);
    expect(m.inst.runtime.currentOrigin).toBe('host');
  });
});

describe('transition=', () => {
  const SRC = '@state on = false\n@card(opacity=on ? 1 : 0.2, scale=on ? 1.2 : 1, bg=on ? "green" : "gray", transition=300, ease="ease-out", delay=50) {\n  t\n}';
  it('adds a validated CSS transition for the properties that are set, only with the animation permission', () => {
    const m = mountDoc(SRC, sec());
    const t = box(m).style.transition;
    expect(t).toContain('opacity 300ms ease-out 50ms'); expect(t).toContain('transform 300ms ease-out 50ms');
    expect(m.container.querySelector('style[data-nmd-styles]')!.textContent).toContain('transition:background 300ms ease-out 50ms');      // appearance transitions live in the component's own rule
    const u = mountDoc(SRC, { security: { profile: 'untrusted', interactionLock: 'unlocked' } });
    expect(box(u).style.transition).toBe('');
    expect(box(u).style.transform).toContain('scale(');           // the (static) look is unaffected; only the motion is denied
  });
  it('values are clamped', () => {
    const m = mountDoc('@card(scale=99, rotate=99999, dx=-9999, transition=999999) {\n  t\n}', sec());
    const el = box(m);
    expect(el.style.transform).toBe('translate(-300px, 0px) rotate(3600deg) scale(4)');
    expect(el.style.transition).toContain('5000ms');
  });
});

describe('@timeline (motion)', () => {
  const SRC = '@card(id="title") {\n  T\n}\n@card(id="sub") {\n  S\n}\n@card(id="cta") {\n  C\n}\n@state done = 0\n@timeline(intro, done=done++) {\n  @animate("title", opacity=[0, 1], duration=300)\n  @parallel {\n    @animate("sub", dy=[20, 0], duration=200)\n    @animate("cta", scale=[0.5, 1], duration=400, delay=100)\n  }\n  @animate("title", rotate=[0, 90], duration=100)\n}';
  it('plans sequence, parallel groups and relative delays from validated numbers', () => {
    const m = mountDoc(SRC, sec());
    const tl = m.inst.runtime.render().nodes.find((n) => n.type === 'element' && n.name === 'timeline') as any;
    const { steps, total } = planTimeline(tl);
    expect(steps.map((s) => [s.target, s.start, s.duration])).toEqual([['title', 0, 300], ['sub', 300, 200], ['cta', 400, 400], ['title', 800, 100]]);
    expect(total).toBe(900);
  });
  it('the classic @timeline (data lines) still renders as before', () => {
    const m = mountDoc('@timeline {\n  2024: Início\n  2025: Lançamento\n}', sec());
    expect(m.container.textContent).toContain('Início');
  });
  it('plays through the Web Animations API only on targets inside the document, honors lock/revoke, and reports completion', async () => {
    const calls: any[] = []; const cancels: number[] = [];
    (Element.prototype as any).animate = function (frames: any, opts: any) { calls.push({ id: (this as HTMLElement).textContent, opts }); return { finished: Promise.resolve(), cancel: () => cancels.push(1), pause() {}, play() {} }; };
    const outside = document.createElement('div'); outside.setAttribute('data-nmd-id', 'title'); outside.appendChild(document.createElement('span')); document.body.appendChild(outside);
    const m = mountDoc(SRC, sec());
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(calls.map((c) => String(c.id).trim())).toEqual(['T', 'S', 'C', 'T']);
    expect(calls.map((c) => c.opts.delay)).toEqual([0, 300, 400, 800]);
    expect(m.inst.runtime.snapshot().state.done).toBe(1);
    cancels.length = 0;
    act(() => { m.inst.revoke('animation'); });
    expect(cancels.length).toBe(4);
    outside.remove(); delete (Element.prototype as any).animate;
  });
  it('does nothing while locked or without the permission', async () => {
    let n = 0; (Element.prototype as any).animate = function () { n++; return { finished: Promise.resolve(), cancel() {} }; };
    mountDoc(SRC, sec({ interactionLock: 'locked' }));
    mountDoc(SRC, { security: { profile: 'untrusted', interactionLock: 'unlocked' } });
    await act(async () => { await Promise.resolve(); });
    expect(n).toBe(0); delete (Element.prototype as any).animate;
  });
});
