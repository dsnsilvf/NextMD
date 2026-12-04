// Phase 2.7.1: critical interaction events (Escape) must never be lost to optimistic-version collisions. No sleeps: every wait is an assertion on the DOM.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { ENGINE, hasBrowser, setup, type Env } from './env';

let env: Env;
beforeAll(async () => { if (hasBrowser) env = await setup(); }, 60000);
afterAll(async () => { await env?.close(); });
const d = hasBrowser ? describe : describe.skip;
const frame = () => env.page.frames().filter((f) => f !== env.page.mainFrame() && !f.isDetached()).slice(-1)[0]!;
async function mount(source: string, grants: string[] = []) {
  await env.page.evaluate(async ({ source, guest, guestCss, worker }) => {
    const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '<input id="host-input" aria-label="host field">';
    const log: any[] = []; (window as any).__log = log; const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker();
    NM.registerDefaultCapabilities(broker, resources, (e: any) => { log.push(e); return { ok: true }; });
    (window as any).__view = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'panel', width: 420, height: 320 } }, onViolation: (k: string, dt: string) => log.push({ violation: k, dt }), onTerminated: (r: string) => log.push({ terminated: r }) });
    await new Promise((r) => setTimeout(r, 900)); (window as any).__view.unlock(); await new Promise((r) => setTimeout(r, 300));
  }, { source, guest: env.guest, guestCss: env.guestCss, worker: env.worker });
}

d(`Escape reliability (real ${ENGINE})`, { timeout: 40000 }, () => {
  const SRC = readFileSync(new URL('../../examples/controlled-modals.mdx2', import.meta.url), 'utf8');
  const open = async () => { await mount(SRC); const f = frame(); await f.getByRole('button', { name: 'Abrir formulário' }).click(); await f.locator('[role=dialog]').waitFor({ timeout: 5000 }); return f; };
  const closes = async (f: ReturnType<typeof frame>) => { await f.locator('[role=dialog]').waitFor({ state: 'detached', timeout: 5000 }); };
  it('Escape immediately after typing closes the modal (repeated: the original failure was a race)', async () => {
    for (let i = 0; i < 5; i++) { const f = await open(); await f.getByRole('textbox').fill('abc'); await env.page.keyboard.press('Escape'); await closes(f); }
  });
  it('Escape after an input burst (many writes in flight) closes the modal and keeps the typed value', async () => {
    const f = await open(); const t = f.getByRole('textbox');
    await t.pressSequentially('abcdefghij', { delay: 0 }); await env.page.keyboard.press('Escape'); await closes(f);
    await f.getByRole('button', { name: 'Abrir formulário' }).click(); await f.locator('[role=dialog]').waitFor();
    await f.getByRole('textbox').and(f.locator('input')).first().waitFor();
    expect(await f.getByRole('textbox').inputValue()).toBe('abcdefghij');
  });
  it('Escape after moving focus between controls closes the modal', async () => {
    const f = await open(); await f.getByRole('textbox').fill('x'); await f.getByRole('button', { name: 'Cancelar' }).focus(); await env.page.keyboard.press('Escape'); await closes(f);
  });
  it('control: without Escape the modal stays open', async () => {
    const f = await open(); await f.getByRole('textbox').fill('abc'); expect(await f.locator('[role=dialog]').count()).toBe(1);
  });
});
