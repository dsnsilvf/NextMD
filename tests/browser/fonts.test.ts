// Phase 2.7.3: host-supplied fonts reach the sandboxed guest as BYTES (CSP stays URL-free), a document cannot request one, and bad font configs are rejected.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ENGINE, hasBrowser, setup, type Env } from './env';

let env: Env;
beforeAll(async () => { if (hasBrowser) env = await setup(); }, 60000);
afterAll(async () => { await env?.close(); });
const d = hasBrowser ? describe : describe.skip;
const frame = () => env.page.frames().filter((f) => f !== env.page.mainFrame() && !f.isDetached()).slice(-1)[0]!;
const GEIST = [...readFileSync(join(import.meta.dirname, '../../packages/renderer-react/fonts/Geist-latin.woff2'))];
async function mount(source: string, fonts: unknown) {
  await env.page.evaluate(async ({ source, guest, guestCss, worker, fonts }) => {
    const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
    const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker(); NM.registerDefaultCapabilities(broker, resources, () => ({ ok: true }));
    const f = (fonts as { family: string; data: number[]; weight?: string }[] | null)?.map((x) => ({ ...x, data: new Uint8Array(x.data).buffer }));
    (window as any).__view = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'panel', width: 500, height: 200 }, ...(f ? { fonts: f } : {}) } });
    for (let i = 0; i < 100; i++) { const fr = document.querySelector('iframe') as HTMLIFrameElement | null; if (fr?.contentDocument?.querySelector('.nmd-root')) break; await new Promise((r) => setTimeout(r, 50)); }
    (window as any).__view.unlock();
  }, { source, guest: env.guest, guestCss: env.guestCss, worker: env.worker, fonts });
  await frame().locator('.nmd-root').first().waitFor({ state: 'attached', timeout: 10000 });
}
const has = () => frame().evaluate(async () => { await document.fonts.ready; return document.fonts.check('14px Geist') && [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Geist' && f.status === 'loaded'); });

d(`host fonts in the sandbox (real ${ENGINE})`, { timeout: 40000 }, () => {
  it('without host fonts the guest has no Geist face (control)', async () => {
    await mount('@heading("Hello")', null);
    expect(await frame().evaluate(() => [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Geist'))).toBe(false);
  });
  it('with host fonts the face is registered, loaded, and the default theme stack picks it up', async () => {
    await mount('@heading("Hello")', [{ family: 'Geist', data: GEIST, weight: '100 900' }]);
    await frame().waitForFunction(() => [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Geist' && f.status === 'loaded'), undefined, { polling: 50 });
    expect(await has()).toBe(true);
    expect(await frame().locator('.nmd-root').first().evaluate((e) => getComputedStyle(e).fontFamily)).toContain('Geist');
  });
  it('a document cannot register a font: @font-face is not a thing in documents, and CSS url() fonts are blocked by the CSP', async () => {
    await mount('@heading("Hello", style="font-family: Evil")\n@text("x")', null);
    expect(await frame().evaluate(() => [...document.fonts].some((f) => /evil/i.test(f.family)))).toBe(false);
  });
  it('invalid font configs are rejected by the protocol validator (oversized, bad family, too many)', async () => {
    const mod = await import('@nextmd/isolated');
    const base = { profile: 'untrusted', surface: { type: 'panel', width: 1, height: 1 } };
    const ok = (fonts: unknown) => mod.validateConfig({ ...base, fonts }).ok;
    const buf = new Uint8Array(10).buffer;
    expect(ok([{ family: 'Geist', data: buf }])).toBe(true);
    expect(ok([{ family: 'x"; }', data: buf }])).toBe(false);
    expect(ok([{ family: 'Geist', data: new ArrayBuffer(mod.MAX_FONT_BYTES + 1) }])).toBe(false);
    expect(ok(Array.from({ length: mod.MAX_FONTS + 1 }, () => ({ family: 'Geist', data: buf })))).toBe(false);
    expect(ok([{ family: 'Geist', data: 'http://evil/font.woff2' }])).toBe(false);
    expect(ok([{ family: 'Geist', data: buf, weight: 'bold; x' }])).toBe(false);
  });
});
