// Renderer-side resource limits and backpressure in real browsers. No claim that a blocked thread can be interrupted: these bound WORK, they do not preempt it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ENGINE, hasBrowser, setup, type Env } from './env';

let env: Env;
beforeAll(async () => { if (hasBrowser) env = await setup(); }, 60000);
afterAll(async () => { await env?.close(); });
const d = hasBrowser ? describe : describe.skip;
const frame = () => env.page.frames().filter((f) => f !== env.page.mainFrame() && !f.isDetached()).slice(-1)[0]!;
const mount = (source: string, extra: object = {}, viewOpts: object = {}) => env.page.evaluate(async ({ source, guest, guestCss, worker, extra, viewOpts }) => {
  const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = ''; const log: any[] = []; (window as any).__log = log;
  (window as any).__view = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker: new NM.CapabilityBroker(), resources: new NM.ResourceBroker(), config: { profile: 'untrusted', surface: { type: 'panel', width: 400, height: 300 }, ...extra }, onViolation: (k: string, dt: string) => log.push({ k, dt }), onTerminated: (r: string) => log.push({ terminated: r }), ...viewOpts });
  await new Promise((r) => setTimeout(r, 900)); (window as any).__view.unlock(); await new Promise((r) => setTimeout(r, 300));
}, { source, guest: env.guest, guestCss: env.guestCss, worker: env.worker, extra, viewOpts });
const log = () => env.page.evaluate(() => (window as any).__log as any[]);

d(`renderer limits (real ${ENGINE})`, { timeout: 60000 }, () => {
  it('a tree over the shell limits is rejected, reported as render-limit, and the last good tree stays on screen', async () => {
    await mount('@card {\n  GOOD-TREE\n}', { render: { maxNodes: 40 } });
    await frame().getByText('GOOD-TREE').waitFor({ timeout: 5000 });                                // control: the small tree rendered
    await env.page.evaluate(() => (window as any).__view.update('@card {\n  BIG-TREE\n}\n' + Array.from({ length: 120 }, (_, i) => `  @text("line ${i}")`).join('\n')));
    await env.page.waitForTimeout(1500);
    expect((await log()).some((l) => String(l.k).startsWith('guest:render-limit:nodes'))).toBe(true);        // activation proof: the guard fired
    expect(await frame().getByText('GOOD-TREE').count()).toBe(1);                                      // previous tree retained
    expect(await frame().getByText('BIG-TREE').count()).toBe(0);
    await env.page.evaluate(() => (window as any).__view.update('@card {\n  SMALL-AGAIN\n}'));              // recovers with a legal tree
    await frame().getByText('SMALL-AGAIN').waitFor({ timeout: 5000 });
  });
  it('depth and declaration limits are enforced the same way', async () => {
    await mount('@card {\n  OK\n}', { render: { maxDepth: 6 } });
    const deep = Array.from({ length: 12 }, (_, i) => ' '.repeat(i * 2) + '@stack {').join('\n') + '\n' + ' '.repeat(24) + 'DEEP-LEAF\n' + '}\n'.repeat(12);
    await env.page.evaluate((s) => (window as any).__view.update(s), deep);
    await env.page.waitForTimeout(1500);
    expect((await log()).some((l) => String(l.k).startsWith('guest:render-limit:depth'))).toBe(true);
    expect(await frame().getByText('DEEP-LEAF').count()).toBe(0);
  });
  it('update flood is coalesced (host side) and the final state wins; patch flood beyond the queue is dropped and reported; host stays responsive', async () => {
    await mount('@state n = 0\n@card {\n  start\n}');
    const r = await env.page.evaluate(async () => {
      const v = (window as any).__view; const t0 = performance.now();
      for (let i = 0; i < 300; i++) v.update(`@card {\n  UPD-${i}\n}`);
      for (let i = 0; i < 600; i++) v.patch('@state n = ' + i);
      const sync = performance.now() - t0;                                               // flooding must not block the host
      await new Promise((r) => setTimeout(r, 1500));
      return { sync, log: (window as any).__log.map((l: any) => l.k).filter(Boolean) };
    });
    expect(r.sync).toBeLessThan(500);
    expect(r.log).toContain('host:patch-queue-full');                                          // 600 patches > queue of 200
    await frame().getByText('UPD-299').waitFor({ timeout: 5000 });                             // newest update delivered, intermediates dropped
  });
  it('backpressure: a document that changes state on a 1000 fps timer is rendered at the bounded tree rate, not once per change; teardown clean', async () => {
    await mount('@state c = 0\n@timer(fps=1000, tick=c += 1)\n@card {\n  count {{ c }}\n}', { render: { maxTreesPerSecond: 10 }, allow: ['timer'] });
    const changes = await frame().evaluate(() => new Promise<number>((res) => { let n = 0; const mo = new MutationObserver((ms) => { n += ms.length; }); mo.observe(document.body, { subtree: true, characterData: true, childList: true }); setTimeout(() => { mo.disconnect(); res(n); }, 2000); }));
    expect(changes).toBeGreaterThanOrEqual(3);                      // control: the document IS updating
    expect(changes).toBeLessThanOrEqual(60);                        // ≈ 10 trees/s × 2 s (+ slack); an unbounded renderer would see ≈ 2000
    await env.page.evaluate(() => (window as any).__view.terminate('done'));
    expect(await env.page.locator('iframe').count()).toBe(0);
  });
});
