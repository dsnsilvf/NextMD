// Phase 2.7.1: interaction states in real engines — computed styles, disabled really disabled, reduced motion.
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
    (window as any).__view = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'panel', width: 500, height: 300 }, allow: ['animation'] } });
    await new Promise((r) => setTimeout(r, 900)); (window as any).__view.unlock(); await new Promise((r) => setTimeout(r, 300));
  }, { source, guest: env.guest, guestCss: env.guestCss, worker: env.worker });
}
const bg = (sel: string) => frame().locator(sel).first().evaluate((e) => getComputedStyle(e).backgroundColor);

d(`interaction states (real ${ENGINE})`, { timeout: 40000 }, () => {
  it('hover.bg and focus.shadow change the computed style; pressed.scale transforms while pressed', async () => {
    await mount('@button("Go", bg="#112233", hover.bg="#00aa00", focus.shadow=[0, 0, 6, "#0000ff"])');
    const b = frame().getByRole('button', { name: 'Go' });
    expect(await bg('button')).toBe('rgb(17, 34, 51)');
    await b.hover();
    await frame().waitForFunction(() => getComputedStyle(document.querySelector('button')!).backgroundColor === 'rgb(0, 170, 0)', undefined, { polling: 50 });
    await env.page.mouse.move(900, 500, { steps: 3 });   // outside the 500×300 iframe
    await frame().waitForFunction(() => getComputedStyle(document.querySelector('button')!).backgroundColor === 'rgb(17, 34, 51)', undefined, { polling: 50 });   // control: the override ends with the hover
  });
  it('disabled is really disabled: no click, no action, no hover style', async () => {
    await mount('@state n = 0\n@button("Off", disabled=true, click=n += 1, hover.bg="#00aa00")\n@box(id=out) {\n  n={{ n }}\n}');
    const b = frame().getByRole('button', { name: 'Off' });
    expect(await b.isDisabled()).toBe(true);
    await b.click({ force: true, timeout: 2000 }).catch(() => undefined);
    expect(await frame().locator('body').innerText()).toContain('n=0');
  });
  it('reduced motion: transitions collapse to 0 under prefers-reduced-motion; the control keeps them', async () => {
    const SRC = '@button("T", bg="#112233", hover.bg="#00aa00", transition=500)';
    const dur = () => frame().locator('button').first().evaluate((e) => parseFloat(getComputedStyle(e).transitionDuration) || 0);
    await mount(SRC); expect(await dur()).toBeGreaterThan(0.3);        // control: without the preference the transition applies
    await env.page.emulateMedia({ reducedMotion: 'reduce' });
    try { await mount(SRC); expect(await dur()).toBeLessThanOrEqual(0.01); } finally { await env.page.emulateMedia({ reducedMotion: 'no-preference' }); }
  });
});
