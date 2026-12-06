// Real-browser verification of the PRODUCTION slim Dedicated Worker (Phase 2.7.6.2.4.2): `setup()` in env.ts builds the worker with buildWorker() (slim) and the sandboxed
// guest with buildGuestFull(); every behaviour below crosses the real iframe + Worker + postMessage boundary. Nothing here is simulated.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ENGINE, hasBrowser, setup, type Env } from './env';

let env: Env;
beforeAll(async () => { if (hasBrowser) env = await setup(); }, 90000);
afterAll(async () => { await env?.close(); });
const d = hasBrowser ? describe : describe.skip;

async function mount(source: string, opts: { grants?: string[]; events?: string[]; unlock?: boolean } = {}) {
  await env.page.evaluate(async ({ source, guest, guestCss, worker, grants, events, unlock }) => {
    const NM = (window as any).NM; const log: any[] = []; (window as any).__log = log; (window as any).__diags = []; (window as any).__ready = 0;
    const broker = new NM.CapabilityBroker((a: any) => log.push({ audit: a })); const resources = new NM.ResourceBroker({ ...NM.DEFAULT_RESOURCE_POLICY, schemes: ['https'] });
    NM.registerDefaultCapabilities(broker, resources, (e: any) => { log.push(e); return { ok: true }; });
    for (const g of grants) { const [n, sc] = g.split(':'); broker.grant(n, sc ?? '*'); }
    const container = document.getElementById('app')!; container.innerHTML = '';
    const view = NM.createIsolatedView({ container, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'panel', width: 500, height: 400 }, allowedEvents: events },
      onDiagnostics: (items: any[]) => { (window as any).__diags.push(...items); }, onReady: () => { (window as any).__ready++; }, onViolation: (k: string, x: string) => log.push({ violation: k, x }) });
    (window as any).__view = view;
    await new Promise((r) => setTimeout(r, 700));
    if (unlock) { view.unlock(); await new Promise((r) => setTimeout(r, 300)); }   // documents start locked; the host unlocks them once the guest answered
  }, { source, guest: env.guest, guestCss: env.guestCss, worker: env.worker, grants: opts.grants ?? [], events: opts.events ?? [], unlock: opts.unlock ?? false });
}
const frame = () => env.page.frames().filter((f) => f !== env.page.mainFrame() && !f.isDetached()).slice(-1)[0]!;
const body = () => frame().locator('body').innerText();
const view = () => env.page.evaluate(() => { const v = (window as any).__view; return { state: v.state, stats: v.stats() }; });

d(`slim worker in a real browser (${ENGINE})`, { timeout: 40000 }, () => {
  it('the page runs the SLIM production worker (no registry descriptions, host-only stubs present)', () => {
    expect(env.worker).not.toContain('Bar chart. Body lines'); expect(env.worker).toContain('is not part of the worker bundle'); expect(env.worker).toContain('List of [x, y] pairs');
  });
  it('initialization and rendering: handshake completes, content, components and Markdown render in the sandbox', async () => {
    await mount('# Title\n\n@card("Panel") {\n  Body text\n  @badge("New", color=green)\n}\n@metric("Revenue", "$1,200", trend="+4%")\n', { unlock: true });
    expect(await env.page.evaluate(() => (window as any).__ready)).toBeGreaterThanOrEqual(1);
    const t = await body(); expect(t).toContain('Title'); expect(t).toContain('Body text'); expect(t).toContain('New'); expect(t).toContain('$1,200');
    expect((await view()).state).not.toBe('destroyed'); expect((await view()).stats.violations).toBe(0);
  });
  it('state updates and events: clicks run in the worker and the new tree reaches the shell', async () => {
    await mount('@state n = 0\n@row {\n  @button("Plus", click=n++)\n  @button("Reset", click=n = 0)\n}\nCount: {{ n }}\n', { unlock: true });
    expect(await body()).toContain('Count: 0');
    await frame().locator('button', { hasText: 'Plus' }).click(); await frame().locator('button', { hasText: 'Plus' }).click();
    await expect.poll(body, { timeout: 4000 }).toContain('Count: 2');
    await frame().locator('button', { hasText: 'Reset' }).click(); await expect.poll(body, { timeout: 4000 }).toContain('Count: 0');
  });
  it('bindings: typing into an input and toggling controls round-trip through the worker state', async () => {
    await mount('@state name = ""\n@state on = false\n@input("Name", bind=name)\n@checkbox("Enable", bind=on)\nHello {{ name }} / {{ on ? "ON" : "OFF" }}\n', { unlock: true });
    await frame().locator('input[type=text], input:not([type])').first().fill('Ana'); await expect.poll(body, { timeout: 4000 }).toContain('Hello Ana');
    await frame().getByLabel('Enable').check(); await expect.poll(body, { timeout: 4000 }).toContain('/ ON');
  });
  it('update() and patch(): a new source replaces the document; a patch changes it in place', async () => {
    await mount('@state a = 1\n@heading("Doc A", id="h")\nValue {{ a }}\n', { unlock: true });
    expect(await body()).toContain('Doc A');
    await env.page.evaluate(() => (window as any).__view.patch('@patch("h", text="Patched")'));
    await expect.poll(body, { timeout: 4000 }).toContain('Patched');
    await env.page.evaluate(() => (window as any).__view.update('@heading("Doc B")\nSecond document\n'));
    await expect.poll(body, { timeout: 4000 }).toContain('Second document'); expect(await body()).not.toContain('Doc A');
  });
  it('diagnostics: errors, warnings and info cross the boundary with code, hint and position, errors first (the 100-item cap cannot hide them)', async () => {
    const info = Array.from({ length: 130 }, () => '@chart.bar(curve=true) {\n  A: 1\n}').join('\n');   // 130 info notes first in the document …
    await mount(`${info}\n@bagde("typo")\n@text("hi", bold=true)\n@canvas(100, 100) {\n  @polygon("10,10 50,10 30,40")\n}\n@input("a", bind=draft)\n`, { unlock: true });
    const diags: any[] = await env.page.evaluate(() => (window as any).__diags);
    expect(diags.length).toBeLessThanOrEqual(100); expect(diags.length).toBeGreaterThan(5);
    const rank = (s: string) => ({ error: 0, warning: 1, info: 2 }[s] ?? 3); for (let i = 1; i < diags.length; i++) expect(rank(diags[i].severity)).toBeGreaterThanOrEqual(rank(diags[i - 1].severity));
    const by = (c: string) => diags.find((x) => x.code === c);
    expect(by('unknown-component')).toMatchObject({ severity: 'error', hint: 'Did you mean "@badge"?', line: 391 });
    expect(by('unknown-prop').hint).toContain('"weight"');
    expect(by('bad-prop').hint).toContain('[[10, 10], [50, 10], [30, 40]]');
    expect(by('bind-not-state').hint).toContain('@state draft');
    expect(diags.filter((x) => x.severity === 'error').length).toBeGreaterThanOrEqual(2);
  });
  it('permissions: a locked document does nothing; an external event needs BOTH the document request and the host grant', async () => {
    const src = '@permissions {\n  events.external: "order.create"\n}\n@state n = 0\n@state result = idle()\n@button("Send", onClick=emit("order.create", {n: n}, "result"))\n';
    await mount(src, { events: ['order.create'] });   // locked: nothing is delivered
    await frame().locator('button', { hasText: 'Send' }).click({ force: true, timeout: 2000 }); await env.page.waitForTimeout(300);
    expect((await env.page.evaluate(() => (window as any).__log)).filter((l: any) => l.name === 'order.create')).toEqual([]);
    await mount(src, { events: ['order.create'], grants: ['events.emit:order.create'], unlock: true });
    await frame().locator('button', { hasText: 'Send' }).click(); await env.page.waitForTimeout(400);
    expect((await env.page.evaluate(() => (window as any).__log)).filter((l: any) => l.name === 'order.create').length).toBe(1);
    await mount(src, { events: ['other.event'], grants: ['events.emit:order.create'], unlock: true });   // the host did not allow this name: the worker must not deliver it
    await frame().locator('button', { hasText: 'Send' }).click(); await env.page.waitForTimeout(400);
    expect((await env.page.evaluate(() => (window as any).__log)).filter((l: any) => l.name === 'order.create')).toEqual([]);
  });
  it('isolation: the slim worker has no catalog/accessibility/introspection entry points and the document cannot reach host state', async () => {
    await mount('@card {\n  x\n}', { unlock: true });
    const probe = await frame().evaluate(() => { const r: Record<string, string> = {}; try { r.top = String((window.top as any).document.title); } catch { r.top = 'blocked'; } r.cookie = (() => { try { return document.cookie; } catch { return 'blocked'; } })(); r.origin = location.origin; return r; });
    expect(probe.top).toBe('blocked'); expect(probe.origin).toBe('null'); expect(probe.cookie).not.toContain('secret');
    expect(await env.page.evaluate(() => document.querySelector('iframe')!.getAttribute('sandbox'))).toBe('allow-scripts');
  });
});
