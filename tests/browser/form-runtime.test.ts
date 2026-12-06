// Real-browser form runtime (Phase 2.7.6.2.5.1): native implicit submission, bubbling and focus behave differently from happy-dom, so the exactly-once guarantees are proven in Chromium / Firefox / WebKit
// through the sandboxed guest (real iframe + Worker). Select the engine with NMD_BROWSER=chromium|firefox|webkit.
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


const NEST = '@state o = 0\n@state i = 0\n@state a = ""\n@state b = ""\n@form(submit=o++, submitText="Outer", reset=[a = ""], resetText="OReset") {\n  @input("A", bind=a)\n  @form(submit=i++, submitText="Inner", valid=len(b) > 0) {\n    @input("B", bind=b)\n  }\n}\nOuter {{ o }} Inner {{ i }}\n';
const counts = async () => { const t = await body(); return { o: Number(/Outer (\d+)/.exec(t)![1]), i: Number(/Inner (\d+)/.exec(t)![1]) }; };

d(`form runtime in a real browser (${ENGINE})`, { timeout: 40000 }, () => {
  it('nested @form: a single <form> in the DOM, the inner is a group', async () => {
    await mount(NEST, { unlock: true });
    expect(await frame().locator('form').count()).toBe(1); expect(await frame().locator('form form').count()).toBe(0);
    expect(await frame().locator('form [role=group]').count()).toBeGreaterThan(0);
  });
  it('inner button and inner Enter run only the inner submit, exactly once each; outer button / Enter only the outer', async () => {
    await mount(NEST, { unlock: true });
    await frame().getByLabel('B').fill('x'); await expect.poll(async () => (await frame().getByRole('button', { name: 'Inner' }).isEnabled())).toBe(true);
    await frame().getByRole('button', { name: 'Inner' }).click(); await expect.poll(counts).toEqual({ o: 0, i: 1 });
    await frame().getByLabel('B').press('Enter'); await expect.poll(counts).toEqual({ o: 0, i: 2 });
    await frame().getByLabel('A').fill('q'); await frame().getByLabel('A').press('Enter'); await expect.poll(counts).toEqual({ o: 1, i: 2 });
    await frame().getByRole('button', { name: 'Outer' }).click(); await expect.poll(counts).toEqual({ o: 2, i: 2 });
    await env.page.waitForTimeout(400); expect(await counts()).toEqual({ o: 2, i: 2 });   // nothing fires late or twice
  });
  it('inner invalid (valid=false): Enter does nothing, not even the outer submit', async () => {
    await mount(NEST, { unlock: true });
    await frame().getByLabel('B').press('Enter'); await env.page.waitForTimeout(500); expect(await counts()).toEqual({ o: 0, i: 0 });
  });
  it('ordinary form: validation gates button and Enter, one execution per interaction, reset clears', async () => {
    await mount('@state s = ""\n@state n = 0\n@form(submit=n++, valid=len(s) > 0, reset=[s = ""], submitText="Go", resetText="Clear") {\n  @input("S", bind=s)\n}\nRuns {{ n }} Value [{{ s }}]\n', { unlock: true });
    const runs = async () => Number(/Runs (\d+)/.exec(await body())![1]);
    expect(await frame().getByRole('button', { name: 'Go' }).isDisabled()).toBe(true);
    await frame().getByLabel('S').press('Enter'); await env.page.waitForTimeout(400); expect(await runs()).toBe(0);
    await frame().getByLabel('S').fill('hi'); await expect.poll(async () => frame().getByRole('button', { name: 'Go' }).isEnabled()).toBe(true);
    await frame().getByRole('button', { name: 'Go' }).click(); await expect.poll(runs).toBe(1);
    await frame().getByLabel('S').press('Enter'); await expect.poll(runs).toBe(2);
    await frame().getByRole('button', { name: 'Clear' }).click(); await expect.poll(body).toContain('Value []');
    await env.page.waitForTimeout(300); expect(await runs()).toBe(2);
  });
  it('disabled form: nothing inside submits', async () => {
    await mount('@state n = 0\n@form(submit=n++, disabled=true, submitText="Go") {\n  @input("S", bind=n)\n}\nRuns {{ n }}\n', { unlock: true });
    expect(await frame().getByRole('button', { name: 'Go' }).isDisabled()).toBe(true); expect(await frame().getByLabel('S').isDisabled()).toBe(true);
  });
  // ---- Phase 2.7.6.3.3: keyboard reliability. The composition events are SYNTHETIC (dispatched KeyboardEvents); a real OS IME is not exercised.
  const KB = '@state n = 0\n@state s = ""\n@state t = ""\n@state v = 5\n@form(submit=n++, submitText="Go") {\n  @input("S", bind=s)\n  @textarea("T", bind=t)\n  @slider("V", min=0, max=10, bind=v)\n}\nRuns {{ n }}\n';
  const kruns = async () => Number(/Runs (\d+)/.exec(await body())![1]);
  const synth = (label: string, init: Record<string, unknown>) => frame().getByLabel(label).evaluate((el, i) => { const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...(i as object) }); if ((i as any).keyCode !== undefined) Object.defineProperty(ev, 'keyCode', { get: () => (i as any).keyCode }); el.dispatchEvent(ev); return ev.defaultPrevented; }, init);
  it('keyboard: IME-confirming Enter (isComposing, or WebKit isComposing=false+keyCode 229) never submits; the next real Enter submits once', async () => {
    await mount(KB, { unlock: true });
    await synth('S', { isComposing: true }); await synth('S', { isComposing: false, keyCode: 229 }); await env.page.waitForTimeout(400); expect(await kruns()).toBe(0);
    await frame().getByLabel('S').press('Enter'); await expect.poll(kruns).toBe(1); await env.page.waitForTimeout(300); expect(await kruns()).toBe(1);
  });
  it('keyboard: a held Enter (auto-repeat) is one intent; separate presses are separate', async () => {
    await mount(KB, { unlock: true });
    await frame().getByLabel('S').press('Enter'); await expect.poll(kruns).toBe(1);
    for (let i = 0; i < 4; i++) expect(await synth('S', { repeat: true })).toBe(true);   // native submission still cancelled
    await env.page.waitForTimeout(300); expect(await kruns()).toBe(1);
    await frame().getByLabel('S').press('Enter'); await expect.poll(kruns).toBe(2);
  });
  it('keyboard: Enter in a textarea and in a slider never submits (same in every engine); a text field does', async () => {
    await mount(KB, { unlock: true });
    await frame().getByLabel('T').press('Enter'); await frame().getByLabel('V').press('Enter'); await env.page.waitForTimeout(500); expect(await kruns()).toBe(0);
    await frame().getByLabel('S').press('Enter'); await expect.poll(kruns).toBe(1);
  });
});
