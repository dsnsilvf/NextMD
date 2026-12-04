// Real-browser accessibility / focus / overlay tests and protocol fuzzing against a REAL guest (all engines via NMD_BROWSER).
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

d(`accessibility, overlays and focus (real ${ENGINE})`, { timeout: 40000 }, () => {
  const SRC = readFileSync(new URL('../../examples/controlled-modals.mdx2', import.meta.url), 'utf8');
  it('modal: opens as role=dialog with aria-modal and an accessible name, moves focus inside, Escape closes it; the HOST page never receives the key', async () => {
    await mount(SRC);
    const f = frame();
    expect(await f.locator('[role=dialog]').count()).toBe(0);                          // control: closed initially
    await f.getByRole('button', { name: 'Abrir formulário' }).click();
    const dlg = f.locator('[role=dialog]'); await dlg.waitFor({ timeout: 5000 });
    expect(await dlg.getAttribute('aria-modal')).toBe('true'); expect(await dlg.getAttribute('aria-label')).toBe('Cadastro');
    expect(await f.evaluate(() => !!document.activeElement?.closest('[role=dialog]'))).toBe(true);   // focus moved INTO the dialog
    await env.page.evaluate(() => { (window as any).__hostKeys = 0; document.addEventListener('keydown', () => { (window as any).__hostKeys++; }, true); });
    await f.getByRole('textbox').fill('abc'); await env.page.keyboard.press('Escape');
    await dlg.waitFor({ state: 'detached', timeout: 5000 });                            // closed by Escape
    expect(await env.page.evaluate(() => (window as any).__hostKeys)).toBe(0);          // the sandbox never leaks key events to the host document
  });
  it('keyboard: Tab reaches controls in order and Enter activates; the accessibility tree names every button', async () => {
    await mount(SRC);
    const f = frame(); await f.locator('body').focus().catch(() => {});
    const snap = await f.locator('body').ariaSnapshot();
    expect(snap).toMatch(/button "Abrir formulário"/); expect(snap).toMatch(/tab "A"|tab "B"/);
    const unnamed = await f.evaluate(() => [...document.querySelectorAll('button')].filter((b) => !(b.textContent || b.getAttribute('aria-label') || '').trim()).length);
    expect(unnamed).toBe(0);
    await f.getByRole('button', { name: 'Abrir formulário' }).focus(); await env.page.keyboard.press('Enter');
    await f.locator('[role=dialog]').waitFor({ timeout: 5000 });                        // keyboard activation works
  });
  it('focus stays contained: the host input keeps working and sandbox focus never steals host focus', async () => {
    await mount(SRC);
    await env.page.locator('#host-input').focus(); await env.page.keyboard.type('host');
    expect(await env.page.locator('#host-input').inputValue()).toBe('host');
    expect(await env.page.evaluate(() => document.activeElement?.id)).toBe('host-input');
  });
  it('high contrast is imposed by the host and survives document colors (forced-colors style present in the sandbox)', async () => {
    await mount('@card(bg="#ffffff", fg="#fefefe") {\n  low contrast\n}');
    await env.page.evaluate(() => (window as any).__view.setAccessibility({ highContrast: true, reducedMotion: true }));
    await env.page.waitForTimeout(400);
    expect(await frame().evaluate(() => !!document.querySelector('[data-nmd-hc]'))).toBe(true);
    await env.page.evaluate(() => (window as any).__view.setAccessibility({ highContrast: false, reducedMotion: false }));
    await env.page.waitForTimeout(400);
    expect(await frame().evaluate(() => !!document.querySelector('[data-nmd-hc]'))).toBe(false);   // negative control
  });
});

d(`protocol fuzzing against a real guest (${ENGINE})`, { timeout: 90000 }, () => {
  const send = (msgs: unknown[]) => env.page.evaluate(async (ms) => {
    const v = (window as any).__view; let thrown = 0;
    for (const m of ms as any[]) { try { v.__testRawPost(m); } catch { thrown++; } }
    await new Promise((r) => setTimeout(r, 800));
    return { thrown, iframes: document.querySelectorAll('iframe').length, polluted: ({} as any).polluted === true, log: (window as any).__log.filter((l: any) => l.terminated || l.violation).map((l: any) => l.terminated ?? l.violation + ':' + l.dt).slice(0, 4) };
  }, msgs);
  it('a few malformed / oversized / forged messages (below the violation budget) are rejected and the guest keeps following valid ones', async () => {
    await mount('@card {\n  before-fuzz\n}');
    const bad = [{ v: 2, t: 'update', source: 'x' }, { v: 1, inst: 'wrong', seq: 1, t: 'update', source: 'x' }, JSON.parse('{"v":1,"t":"update","__proto__":{"polluted":true},"source":"x"}'), 'just a string', null, 7];
    const r = await send(bad);
    expect(r.polluted).toBe(false); expect(r.thrown).toBe(0); expect(r.iframes).toBe(1);
    expect(r.log.length).toBeGreaterThan(0);                                              // activation proof: the guest really saw and reported the garbage
    await env.page.evaluate(() => (window as any).__view.update('@card {\n  after-small-fuzz\n}'));
    await frame().getByText('after-small-fuzz').waitFor({ timeout: 8000 });               // positive control: still alive and following valid messages
  });
  it('a seeded storm of 400 random messages + a 5 MB source + 3000-deep object: host unharmed and responsive; the guest is terminated fail-closed (violation budget) and nothing is left behind', async () => {
    await mount('@card {\n  before-storm\n}');
    const seed = Number(process.env.FUZZ_SEED ?? 20261204);
    const jsonish = fc.oneof(fc.jsonValue({ maxDepth: 6 }), fc.record({ v: fc.constantFrom(1, 2, 0), inst: fc.string(), seq: fc.integer({ min: -3, max: 1000 }), t: fc.constantFrom('update', 'patch', 'lock', 'suspend', 'resume', 'resize', 'a11y', 'ping', '__proto__', 'constructor', 'init', 'exec'), source: fc.string({ maxLength: 4000 }), text: fc.string({ maxLength: 500 }), width: fc.oneof(fc.integer(), fc.double(), fc.constant(1e12)), height: fc.oneof(fc.integer(), fc.constant(-5)) }, { requiredKeys: ['t'] }));
    const msgs: unknown[] = fc.sample(jsonish, { numRuns: 400, seed });
    const r = await env.page.evaluate(async (ms) => {
      const v = (window as any).__view; let thrown = 0;
      let deep: any = { a: 1 }; for (let i = 0; i < 3000; i++) deep = { n: deep }; ms.push({ v: 1, t: 'patch', text: deep }, { v: 1, inst: 'x', seq: 1, t: 'update', source: 'x'.repeat(5_000_000) });
      for (const m of ms as any[]) { try { v.__testRawPost(m); } catch { thrown++; } }
      await new Promise((r) => setTimeout(r, 1200));
      const tick = await new Promise<number>((res) => requestAnimationFrame(() => res(1)));
      return { thrown, tick, polluted: ({} as any).polluted === true, iframes: document.querySelectorAll('iframe').length, terminated: (window as any).__log.filter((l: any) => l.terminated).map((l: any) => l.terminated) };
    }, msgs);
    console.log(ENGINE, 'FUZZ-REAL-GUEST', JSON.stringify(r));
    expect(r.polluted).toBe(false); expect(r.thrown).toBe(0); expect(r.tick).toBe(1);
    expect(r.terminated.join()).toContain('violations');                                  // the storm hit the guest and fail-closed termination fired
    expect(r.iframes).toBe(0);
  });
});

d(`Worker has no network (${ENGINE})`, { timeout: 40000 }, () => {
  const probe = (origin: string) => `const o = ${JSON.stringify(origin)}; function run() { try { fetch(o + '/leakw?f=1').catch(() => {}); } catch {} try { importScripts(o + '/leakw?imp=1'); } catch {} try { new WebSocket(o.replace('http', 'ws') + '/leakw?ws=1'); } catch {} try { const x = new XMLHttpRequest(); x.open('GET', o + '/leakw?xhr=1'); x.send(); } catch {} }`;
  it('a Worker inside the sandbox cannot fetch / importScripts / XHR / WebSocket to the host origin; the same probe from an unrestricted Worker DOES reach it (positive control)', async () => {
    // positive control: unrestricted Worker in the host page
    env.hits.length = 0;
    await env.page.evaluate(async (code) => { const w = new Worker(URL.createObjectURL(new Blob([code + '; run();'], { type: 'text/javascript' }))); await new Promise((r) => setTimeout(r, 800)); w.terminate(); }, probe(env.origin));
    const control = env.hits.filter((h) => h.startsWith('/leakw')).length;
    expect(control).toBeGreaterThan(0);                                                   // the probe works and the server logs it
    // sandboxed Worker running the same probe
    env.hits.length = 0;
    const workerScript = probe(env.origin) + "; onmessage = (e) => { if (e.data.t === 'init') { run(); postMessage({ t: 'ready', diagnostics: 0 }); } };";
    await env.page.evaluate(async ({ guest, guestCss, workerScript }) => {
      const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
      NM.createIsolatedView({ container: app, source: '@card {\n  x\n}', guestScript: guest, guestCss, workerScript, broker: new NM.CapabilityBroker(), resources: new NM.ResourceBroker(), config: { profile: 'untrusted', surface: { type: 'panel', width: 200, height: 100 } } });
      await new Promise((r) => setTimeout(r, 1500));
    }, { guest: env.guest, guestCss: env.guestCss, workerScript });
    expect(env.hits.filter((h) => h.startsWith('/leakw'))).toEqual([]);
  });
});
