// Phase 2.7.1: `ratio` must shape the VISIBLE box (found by stress document E: the ratio box rendered 48px tall).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ENGINE, hasBrowser, setup, type Env } from './env';
let env: Env;
beforeAll(async () => { if (hasBrowser) env = await setup(); }, 60000);
afterAll(async () => { await env?.close(); });
const d = hasBrowser ? describe : describe.skip;
d(`aspect ratio (real ${ENGINE})`, { timeout: 40000 }, () => {
  it('@box(ratio="4/3", bg=…) is a 4:3 coloured rectangle, empty or not', async () => {
    await env.page.evaluate(async ({ guest, guestCss, worker }) => {
      const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
      const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker(); NM.registerDefaultCapabilities(broker, resources, () => ({ ok: true }));
      (window as any).__view = NM.createIsolatedView({ container: app, source: '@box(w=300, ratio="4/3", bg="#ff0000")\n@box(w=100, ratio=1, bg="#0000ff") {\n  x\n}', guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'panel', width: 400, height: 400 } } });
      await new Promise((r) => setTimeout(r, 900)); (window as any).__view.unlock(); await new Promise((r) => setTimeout(r, 300));
    }, { guest: env.guest, guestCss: env.guestCss, worker: env.worker });
    const fr = env.page.frames().filter((f) => f !== env.page.mainFrame() && !f.isDetached()).slice(-1)[0]!;
    const r = await fr.evaluate(`(() => { const by = (bg) => [...document.querySelectorAll('div')].filter((e) => getComputedStyle(e).backgroundColor === bg).map((e) => e.getBoundingClientRect()); const a = by('rgb(255, 0, 0)')[0], b = by('rgb(0, 0, 255)')[0]; return { a: [a.width, a.height], b: [b.width, b.height] }; })()`) as { a: number[]; b: number[] };
    expect(Math.abs(r.a[0]! / r.a[1]! - 4 / 3)).toBeLessThan(0.02); expect(Math.abs(r.b[0]! / r.b[1]! - 1)).toBeLessThan(0.02);
  });
});
