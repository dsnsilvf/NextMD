// Phase 2.7.3: custom slider / select in real engines with REAL pointer and keyboard input (not synthetic events), plus the computed contrast of the field border.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ENGINE, hasBrowser, setup, type Env } from './env';

let env: Env;
beforeAll(async () => { if (hasBrowser) env = await setup(); }, 60000);
afterAll(async () => { await env?.close(); });
const d = hasBrowser ? describe : describe.skip;
const frame = () => env.page.frames().filter((f) => f !== env.page.mainFrame() && !f.isDetached()).slice(-1)[0]!;
async function mount(source: string) {
  await env.page.evaluate(async ({ source, guest, guestCss, worker }) => {
    const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
    const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker(); NM.registerDefaultCapabilities(broker, resources, () => ({ ok: true }));
    (window as any).__view = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'panel', width: 500, height: 320 } } });
    // condition-based wait (no fixed sleeps): the sandbox frame exists and the guest has rendered
    for (let i = 0; i < 100; i++) { const f = document.querySelector('iframe') as HTMLIFrameElement | null; if (f?.contentDocument?.querySelector('.nmd-root') || f?.contentDocument?.body?.textContent) break; await new Promise((r) => setTimeout(r, 50)); }
    (window as any).__view.unlock();
  }, { source, guest: env.guest, guestCss: env.guestCss, worker: env.worker });
  await frame().locator('.nmd-root').first().waitFor({ state: 'attached', timeout: 10000 });
}
const now = (name: string) => frame().getByRole('slider', { name }).first().getAttribute('aria-valuenow');

d(`custom controls (real ${ENGINE})`, { timeout: 40000 }, () => {
  it('slider: click on the track jumps, drag follows the pointer, keyboard steps; value shown matches aria-valuenow', async () => {
    await mount('@state q = 10\n@slider("Qtd", bind=q, min=0, max=100, step=5)\n@box {\n  q={{ q }}\n}');
    const th = frame().getByRole('slider', { name: 'Qtd' });
    const box = (await th.evaluate((e) => { const r = e.parentElement!.getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, w: r.width }; }));
    const f = (await env.page.locator('iframe').last().boundingBox())!;
    await env.page.mouse.click(f.x + box.x + box.w * 0.5, f.y + box.y);
    await frame().waitForFunction(() => document.body.innerText.includes('q=50'), undefined, { polling: 50 });
    await env.page.mouse.move(f.x + box.x + box.w * 0.5, f.y + box.y); await env.page.mouse.down();
    await env.page.mouse.move(f.x + box.x + box.w * 0.8, f.y + box.y, { steps: 6 }); await env.page.mouse.up();
    await frame().waitForFunction(() => document.body.innerText.includes('q=80'), undefined, { polling: 50 });
    await th.focus(); await env.page.keyboard.press('ArrowLeft'); await env.page.keyboard.press('Home');
    await frame().waitForFunction(() => document.body.innerText.includes('q=0'), undefined, { polling: 50 });
    expect(await now('Qtd')).toBe('0');
  });
  it('slider: the focus ring is visible on keyboard focus (box-shadow) and absent without focus', async () => {
    await mount('@state q = 3\n@slider("Qtd", bind=q, min=0, max=10)');
    const sh = () => frame().getByRole('slider').first().evaluate((e) => getComputedStyle(e).boxShadow);
    expect(await sh()).toBe('none');
    await env.page.keyboard.press('Tab'); await env.page.keyboard.press('Tab').catch(() => undefined);
    await frame().getByRole('slider').first().focus(); await env.page.keyboard.press('ArrowRight');
    await frame().waitForFunction(() => getComputedStyle(document.querySelector('[role=slider]')!).boxShadow !== 'none', undefined, { polling: 50 });
  });
  it('select: opens with the mouse, picks with the mouse, reopens and picks with the keyboard, Escape closes and keeps the value', async () => {
    await mount('@state p = "Free"\n@select("Plan", bind=p, options=["Free", "Pro", "Team"])\n@box {\n  p={{ p }}\n}');
    const trig = frame().getByRole('combobox', { name: 'Plan' });
    await trig.click(); await frame().getByRole('option', { name: 'Pro' }).click();
    await frame().waitForFunction(() => document.body.innerText.includes('p=Pro'), undefined, { polling: 50 });
    expect(await frame().getByRole('listbox').count()).toBe(0);
    await trig.focus(); await env.page.keyboard.press('ArrowDown'); await env.page.keyboard.press('ArrowDown'); await env.page.keyboard.press('Enter');
    await frame().waitForFunction(() => document.body.innerText.includes('p=Team'), undefined, { polling: 50 });
    await env.page.keyboard.press('Enter'); await env.page.keyboard.press('Home'); await env.page.keyboard.press('Escape');
    expect(await frame().getByRole('listbox').count()).toBe(0); expect(await frame().locator('body').innerText()).toContain('p=Team');
  });
  it('select: the popup stays inside the surface horizontally and vertically', async () => {
    await mount('@state p = "a"\n@select("Plan", bind=p, options=["a","b","c","d","e","f","g","h","i","j","k","l","m","n","o","p","q","r","s","t"])');
    await frame().getByRole('combobox').click();
    const r = await frame().getByRole('listbox').evaluate((e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, vw: document.documentElement.clientWidth, vh: window.innerHeight }; });
    expect(r.l).toBeGreaterThanOrEqual(0); expect(r.r).toBeLessThanOrEqual(r.vw); expect(r.t).toBeGreaterThanOrEqual(0); expect(r.b).toBeLessThanOrEqual(r.vh + 1);
  });
  it('field border contrast against the page is at least 3:1 in the computed style (light)', async () => {
    await mount('@input(label="Nome", placeholder="x")');
    const [c, bgc] = await frame().locator('input').first().evaluate((e) => [getComputedStyle(e).borderTopColor, getComputedStyle(document.body).backgroundColor === 'rgba(0, 0, 0, 0)' ? 'rgb(255, 255, 255)' : getComputedStyle(document.body).backgroundColor]);
    const lum = (s: string) => { const v = s.match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number).map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0]! + 0.7152 * v[1]! + 0.0722 * v[2]!; };
    const [a, b] = [lum(c!), lum(bgc!)].sort((x, y) => y - x); expect((a! + 0.05) / (b! + 0.05)).toBeGreaterThanOrEqual(3);
  });
  it('datepicker: opens a month grid, real keyboard moves/picks, mouse picks, min/max disable, Escape closes; popup stays inside the surface', async () => {
    await mount('@state d = "2025-01-31"\n@datepicker("Data", bind=d, min="2025-01-10", max="2025-03-20")\n@box {\n  d={{ d }}\n}');
    const trig = frame().getByRole('button', { name: /Data/ }); await trig.click();
    await frame().getByRole('dialog').waitFor({ state: 'visible' });
    const r = await frame().getByRole('dialog').evaluate((e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, vw: document.documentElement.clientWidth }; });
    expect(r.l).toBeGreaterThanOrEqual(0); expect(r.r).toBeLessThanOrEqual(r.vw);
    await env.page.keyboard.press('ArrowLeft'); await env.page.keyboard.press('ArrowUp'); await env.page.keyboard.press('Enter');       // 31 → 30 → 23
    await frame().waitForFunction(() => document.body.innerText.includes('d=2025-01-23'), undefined, { polling: 50 });
    expect(await frame().getByRole('dialog').count()).toBe(0);
    await trig.click(); const before = frame().getByRole('gridcell', { name: /5 de janeiro|January 5/ }).first(); expect(await before.isDisabled()).toBe(true);
    await env.page.keyboard.press('PageDown'); await env.page.keyboard.press('Enter');
    await frame().waitForFunction(() => document.body.innerText.includes('d=2025-02-23'), undefined, { polling: 50 });
    await trig.click(); await env.page.keyboard.press('Escape');
    expect(await frame().getByRole('dialog').count()).toBe(0); expect(await frame().locator('body').innerText()).toContain('d=2025-02-23');
    await trig.click(); await frame().getByRole('gridcell', { name: /February 14|14 de fevereiro/ }).first().click();
    await frame().waitForFunction(() => document.body.innerText.includes('d=2025-02-14'), undefined, { polling: 50 });
  });
});
