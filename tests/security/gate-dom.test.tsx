// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { cleanup, act, mountDoc } from '../helpers/dom';

afterEach(cleanup);
const EXT = { allowExternal: true, allowedHosts: ['img.example.com', 'v.example.com'] };
const click = async (el: Element) => { await act(async () => { await userEvent.setup().click(el); }); };
const btn = (c: HTMLElement, t: string) => Array.from(c.querySelectorAll('button')).find((b) => b.textContent === t)!;

describe('locked documents (DOM)', () => {
  const SRC = '@state n = 0\n@button("inc", click=n = n + 1)\nn={{n}}';
  it('are marked locked, do nothing on click, and keep doing nothing after unlock for what was clicked before', async () => {
    const m = mountDoc(SRC, { security: { profile: 'trusted', interactionLock: 'locked' } });
    expect(m.root.getAttribute('data-nmd-locked')).toBe('true');
    await click(btn(m.container, 'inc'));
    expect(m.inst.runtime.snapshot().state.n).toBe(0);
    act(() => { m.inst.unlock(); });
    expect(m.root.hasAttribute('data-nmd-locked')).toBe(false);
    expect(m.inst.runtime.snapshot().state.n).toBe(0);                 // nothing was queued
    await click(btn(m.container, 'inc'));
    expect(m.inst.runtime.snapshot().state.n).toBe(1);
  });
  it('typing into a bound input is ignored while locked', async () => {
    const m = mountDoc('@state t = "a"\n@input("x", bind=t)', { security: { profile: 'trusted', interactionLock: 'locked' } });
    const input = m.container.querySelector('input') as HTMLInputElement;
    await act(async () => { await userEvent.setup().type(input, 'zzz'); });
    expect(m.inst.runtime.snapshot().state.t).toBe('a');
  });
});

describe('external resources need authorization before anything loads', () => {
  const SRC = '![x](https://img.example.com/a.png)\n@image("https://img.example.com/b.png", alt="b")';
  it('untrusted: no <img> (hence no network request) until the host grants resources.external', async () => {
    const seen: string[] = [];
    const m = mountDoc(SRC, { security: { profile: 'untrusted', interactionLock: 'unlocked' }, resources: EXT, resolvers: { https: (r) => { seen.push(r.url); return r.url; } } });
    expect(m.container.querySelectorAll('img').length).toBe(0);
    expect(seen).toEqual([]);
    expect(m.inst.runtime.resources.stats.denied).toBeGreaterThan(0);
    act(() => { m.inst.grant('resources.external', { resources: ['https://img.example.com'] }); });
    expect(m.container.querySelectorAll('img').length).toBeGreaterThan(0);
  });
  it('locked: external images are not loaded even when the policy allows them (tracking pixels); unlocking loads them', () => {
    const m = mountDoc(SRC, { security: { profile: 'trusted', interactionLock: 'locked' }, resources: EXT });
    expect(m.container.querySelectorAll('img').length).toBe(0);
    act(() => { m.inst.unlock(); });
    expect(m.container.querySelectorAll('img').length).toBeGreaterThan(0);
  });
  it('revoking resources.external removes the loaded images immediately', () => {
    const m = mountDoc(SRC, { security: { profile: 'trusted' }, resources: EXT });
    expect(m.container.querySelectorAll('img').length).toBeGreaterThan(0);
    act(() => { m.inst.revoke('resources.external', { deny: true }); });
    expect(m.container.querySelectorAll('img').length).toBe(0);
  });
});

describe('media and overlays', () => {
  it('a locked document cannot start playback (the element is paused again)', () => {
    const m = mountDoc('@video("https://v.example.com/a.mp4")', { security: { profile: 'trusted', interactionLock: 'unlocked', permissions: { 'media.play': 'ask' } }, resources: EXT });
    const v = m.container.querySelector('video') as HTMLVideoElement | null;
    // The resource passes (resources.external is allowed); playback is denied until media.play is granted.
    expect(v).not.toBeNull();
    let paused = 0; v!.pause = () => { paused++; };
    act(() => { v!.dispatchEvent(new Event('play', { bubbles: false })); });
    expect(paused).toBe(1);
    act(() => { m.inst.grant('media.play'); });
    act(() => { v!.dispatchEvent(new Event('play')); });
    expect(paused).toBe(1);
  });
  it('trusted profile: viewport overlays additionally need the overlay.viewport permission', async () => {
    const SRC = '@modal(title="T", trigger="Abrir") {\n  corpo\n}';
    const m = mountDoc(SRC, { security: { profile: 'trusted' } }, { overlays: 'viewport' });
    await click(m.getByText('Abrir'));
    expect(m.container.querySelector('[data-nmd-backdrop]')!.getAttribute('data-nmd-backdrop')).toBe('contained');
    await click(m.container.querySelector('[aria-label="Fechar"]')!);
    act(() => { m.inst.grant('overlay.viewport'); });
    await click(m.getByText('Abrir'));
    expect(m.container.querySelector('[data-nmd-backdrop]')!.getAttribute('data-nmd-backdrop')).toBe('viewport');
  });
});
