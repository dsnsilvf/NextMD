// Phase 2.7.2: the HOST chooses the colour scheme of an isolated view (was impossible in 2.7.1) and can change it live.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ENGINE, hasBrowser, setup, type Env } from './env';
let env: Env;
beforeAll(async () => { if (hasBrowser) env = await setup(); }, 60000);
afterAll(async () => { await env?.close(); });
const d = hasBrowser ? describe : describe.skip;
const frame = () => env.page.frames().filter((f) => f !== env.page.mainFrame() && !f.isDetached()).slice(-1)[0]!;
const mount = (source: string, extra: object) => env.page.evaluate(async ({ guest, guestCss, worker, source, extra }) => {
  const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
  const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker(); NM.registerDefaultCapabilities(broker, resources, () => ({ ok: true }));
  (window as any).__view = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'application', width: 400, height: 300 }, ...extra } });
  await new Promise((r) => setTimeout(r, 900)); (window as any).__view.unlock(); await new Promise((r) => setTimeout(r, 300));
}, { guest: env.guest, guestCss: env.guestCss, worker: env.worker, source, extra });
const scheme = () => frame().evaluate(`document.querySelector('.nmd-root').getAttribute('data-nmd-scheme')`);
d(`host colour scheme (real ${ENGINE})`, { timeout: 40000 }, () => {
  it('config.colorScheme=dark renders dark; light renders light; the host can switch live', async () => {
    await mount('hello', { colorScheme: 'dark' }); expect(await scheme()).toBe('dark');
    await env.page.evaluate(`window.__view.setColorScheme('light')`); await new Promise((r) => setTimeout(r, 300)); expect(await scheme()).toBe('light');
    await env.page.evaluate(`window.__view.setColorScheme('dark')`); await new Promise((r) => setTimeout(r, 300)); expect(await scheme()).toBe('dark');
  });
  it('a document `mode: light` cannot override a locked host scheme; without the lock the document may choose', async () => {
    const src = '@theme {\n  mode: light\n}\nhello';
    await mount(src, { colorScheme: 'dark', lockTheme: true }); expect(await scheme()).toBe('dark');
    await mount(src, { colorScheme: 'dark', lockTheme: false }); expect(await scheme()).toBe('light');
  });
});
