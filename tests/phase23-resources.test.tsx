// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, mountDoc } from './helpers/dom';

afterEach(cleanup);
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('async resources in the renderer', () => {
  it('a Markdown image resolved asynchronously appears without any other state change', async () => {
    let done!: (v: string) => void;
    const m = mountDoc('Foto: ![gato](asset://cat)', { resolvers: { asset: () => new Promise((r) => { done = r; }) } });
    expect(m.container.querySelector('img')).toBeNull();
    expect(m.container.textContent).toContain('loading');
    await act(async () => { done('https://img.example/cat.png'); await tick(); });
    // the default policy blocks external hosts, so the resolved URL is the host's decision (resolver output is trusted for location)
    expect(m.container.querySelector('img')?.getAttribute('src')).toBe('https://img.example/cat.png');
    expect(m.container.querySelector('img')?.getAttribute('referrerpolicy')).toBe('no-referrer');
  });
  it('unmounting aborts a pending image and destroying the document releases and revokes everything', async () => {
    let sig!: AbortSignal; let revoked = 0;
    const m = mountDoc('![a](asset://slow)\n\n@image("asset://ready", alt="b")', { resolvers: { asset: (r) => { if (r.url.endsWith('slow')) { sig = r.signal; return new Promise(() => undefined); } return { url: 'blob:https://x/1', revoke: () => { revoked++; } }; } } });
    await act(async () => { await tick(); });
    expect(sig.aborted).toBe(false);
    m.unmount();
    expect(sig.aborted).toBe(true);
    m.inst.destroy();
    expect(revoked).toBe(1);
  });
  it('an oversized image (decoded pixels) is replaced by a placeholder', async () => {
    const m = mountDoc('@image("asset://huge", alt="h")', { resolvers: { asset: () => 'https://img.example/h.png' }, limits: { resources: { maxPixels: 100 } } });
    await act(async () => { await tick(); });
    const img = m.container.querySelector('img')!;
    Object.defineProperty(img, 'naturalWidth', { value: 50 }); Object.defineProperty(img, 'naturalHeight', { value: 50 });
    await act(async () => { img.dispatchEvent(new Event('load')); });
    expect(m.container.querySelector('img')).toBeNull();
    expect(m.container.textContent).toContain('failed to load');
  });
  it('a suspended document starts no new resource loads', async () => {
    let calls = 0;
    const m = mountDoc('![a](asset://x)', { resolvers: { asset: () => { calls++; return 'https://img.example/x.png'; } } });
    m.inst.destroy();
    const s = mountDoc('![a](asset://y)', { resolvers: { asset: () => { calls++; return 'https://img.example/y.png'; } } });
    expect(calls).toBeGreaterThan(0);
    const before = calls;
    s.inst.suspend();
    s.inst.runtime.resources.clear();
    await act(async () => { await tick(); });
    expect(calls).toBe(before);
  });
});
