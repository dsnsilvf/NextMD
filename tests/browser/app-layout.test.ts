// Phase 2.7.1: application layouts with independent scroll regions, measured in real engines (NMD_BROWSER).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ENGINE, hasBrowser, setup, type Env } from './env';

let env: Env;
beforeAll(async () => { if (hasBrowser) env = await setup(); }, 60000);
afterAll(async () => { await env?.close(); });
const d = hasBrowser ? describe : describe.skip;
const frame = () => env.page.frames().filter((f) => f !== env.page.mainFrame() && !f.isDetached()).slice(-1)[0]!;
async function mount(source: string, w: number, h: number) {
  await env.page.evaluate(async ({ source, guest, guestCss, worker, w, h }) => {
    const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
    const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker();
    NM.registerDefaultCapabilities(broker, resources, () => ({ ok: true }));
    (window as any).__view = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'application', width: w, height: h } }, onViolation: () => undefined });
    await new Promise((r) => setTimeout(r, 900)); (window as any).__view.unlock(); await new Promise((r) => setTimeout(r, 300));
  }, { source, guest: env.guest, guestCss: env.guestCss, worker: env.worker, w, h });
}
const rect = (sel: string) => frame().evaluate((s) => { const el = document.querySelector(s) as HTMLElement | null; if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, sh: el.scrollHeight, ch: el.clientHeight }; }, sel);
const LINES = Array.from({ length: 60 }, (_, i) => `  Mensagem ${i + 1}\n`).join('\n');
const CHAT = `@column(h=full, gap=0) {\n  @box(h=48, id=top) {\n    Cabeçalho\n  }\n  @scrollarea(grow=1, id=msgs) {\n${LINES}\n  }\n  @box(h=56, id=bar) {\n    @input("Mensagem")\n  }\n}`;

d(`application layouts (real ${ENGINE})`, { timeout: 60000 }, () => {
  for (const [w, h] of [[900, 600], [600, 400], [420, 320]] as const) {
    it(`messaging layout at ${w}×${h}: header and input stay put, ONLY the message list scrolls, no fixed pixel height`, async () => {
      await mount(CHAT, w, h);
      const m = await frame().evaluate(() => {
        const r = document.querySelector('[role=region]') as HTMLElement, root = document.querySelector('.nmd-root') as HTMLElement, cs = getComputedStyle(root);
        const inner = root.getBoundingClientRect().height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
        const input = document.querySelector('input')!.getBoundingClientRect(), box = r.getBoundingClientRect();
        return { h: box.height, inner, sh: r.scrollHeight, ch: r.clientHeight, oy: getComputedStyle(r).overflowY, rootH: root.getBoundingClientRect().height, inputBottom: input.bottom, regionBottom: box.bottom };
      });
      expect(m.oy).toMatch(/auto|scroll/);
      expect(m.sh).toBeGreaterThan(m.ch + 50);                             // the list really overflows
      expect(Math.abs(m.h - (m.inner - 48 - 56))).toBeLessThanOrEqual(2); // it takes exactly the remaining height
      expect(m.rootH).toBeLessThanOrEqual(h + 1);                          // the document is exactly the surface
      expect(Math.abs(m.regionBottom + 56 - m.rootH)).toBeLessThanOrEqual(2); // the 56px bar sits right below the list, at the bottom of the surface
      const docScroll = await frame().evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight);
      expect(docScroll).toBeLessThanOrEqual(1);                            // the document itself never scrolls
    });
  }
  it('live resize: the scroll region follows the surface height and settles (no resize loop)', async () => {
    await mount(CHAT, 600, 600);
    const read = () => frame().evaluate(() => (document.querySelector('[role=region]') as HTMLElement).getBoundingClientRect().height);
    const a = await read();
    await env.page.evaluate(() => (window as any).__view.resize(600, 400));
    await frame().waitForFunction((prev) => (document.querySelector('[role=region]') as HTMLElement).getBoundingClientRect().height !== prev, a);
    const b1 = await read(); const b2 = await read();
    expect(a).toBeGreaterThan(b1); expect(b2).toBe(b1);
  });
  it('positioning: absolute inside a relative box stays inside it; sticky header stays at the top of the scroll region; z orders layers', async () => {
    const src = `@column(h=full, gap=0) {\n  @box(pos=relative, w=200, h=100, bg="#eeeeee") {\n    @box(pos=absolute, top=4, right=4, w=20, h=20, bg="#ff0000", z=5) {\n      b\n    }\n    @box(pos=absolute, top=4, right=4, w=20, h=20, bg="#0000ff", z=1) {\n      c\n    }\n  }\n  @scrollarea(grow=1) {\n    @box(pos=sticky, top=0, bg="#00ff00", h=24) {\n      sticky\n    }\n${LINES}\n  }\n}`;
    await mount(src, 600, 400);
    const r = await frame().evaluate(() => {
      const boxes = [...document.querySelectorAll('[data-nmd-box]')] as HTMLElement[]; const by = (bg: string) => boxes.find((b) => getComputedStyle(b).backgroundColor === bg)!;
      const parent = by('rgb(238, 238, 238)').getBoundingClientRect(), red = by('rgb(255, 0, 0)').getBoundingClientRect(), sticky = by('rgb(0, 255, 0)');
      const region = document.querySelector('[role=region]') as HTMLElement; region.scrollTop = 400;
      const top = region.getBoundingClientRect().top, st = sticky.getBoundingClientRect();
      const hit = document.elementFromPoint(red.x + 5, red.y + 5) as HTMLElement;
      return { inside: red.left >= parent.left && red.right <= parent.right && red.top >= parent.top && red.bottom <= parent.bottom, stickyDelta: Math.abs(st.top - top), hitBg: getComputedStyle(hit.closest('[data-nmd-box]') ?? hit).backgroundColor };
    });
    expect(r.inside).toBe(true); expect(r.stickyDelta).toBeLessThanOrEqual(2); expect(r.hitBg).toBe('rgb(255, 0, 0)');
  });
});
