// Phase 2.7.5.1 — real-browser audit: an author's bg / fg / w / border / rounded reaches the FIRST element a component draws (inline defaults must not beat the style sheet).
// Run: NMD_BROWSER=chromium npx vitest run tests/browser/style-application.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hasBrowser, setup, type Env } from './env';
let env: Env;
beforeAll(async () => { if (hasBrowser) env = await setup(); }, 60000);
afterAll(async () => { await env?.close(); });
const d = hasBrowser ? describe : describe.skip;
const frame = () => env.page.frames().filter((f) => f !== env.page.mainFrame() && !f.isDetached()).slice(-1)[0]!;
async function mount(source: string) {
  await env.page.evaluate(async ({ source, guest, guestCss, worker }) => {
    const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
    const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker(); NM.registerDefaultCapabilities(broker, resources, () => ({ ok: true }));
    (window as any).__view = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'application', width: 600, height: 400 } }, onV: () => undefined });
    await new Promise((r) => setTimeout(r, 700)); (window as any).__view.unlock(); await new Promise((r) => setTimeout(r, 200));
  }, { source, guest: env.guest, guestCss: env.guestCss, worker: env.worker });
}
const CASES: [string, string][] = [['alert.info', '@alert.info("a", PROP)'], ['chip', '@chip("c", PROP)'], ['avatar', '@avatar("Ana Souza", PROP)'], ['progress', '@progress(40, PROP)'], ['skeleton', '@skeleton(PROP)'], ['spinner', '@spinner(PROP)'], ['slider', '@state n = 3\n@slider("s", bind=n, PROP)'], ['switch', '@state b = false\n@switch("s", bind=b, PROP)'], ['combobox', '@state c = ""\n@combobox("c", bind=c, options=["a","b"], PROP)'], ['colorpicker', '@state c = "#111111"\n@colorpicker("c", bind=c, PROP)'], ['chart.donut', '@chart.donut(PROP) {\n A: 3\n B: 5\n}'], ['badge', '@badge("b", PROP)'], ['button', '@button("b", PROP)'], ['image', '@image("/img.png", PROP)'], ['card', '@card("c", PROP)'], ['text', '@text("t", PROP)']];
const PROPS: [string, string, (cs: CSSStyleDeclaration) => string, (v: string) => boolean][] = [
  ['bg', 'bg="#e11111"', (c) => c.backgroundColor, (v) => v === 'rgb(225, 17, 17)'], ['fg', 'fg="#00aa00"', (c) => c.color, (v) => v === 'rgb(0, 170, 0)'],
  ['w', 'w=137', (c) => c.width, (v) => v === '137px'], ['border', 'border="#0000ff"', (c) => c.borderTopColor, (v) => v === 'rgb(0, 0, 255)'], ['rounded', 'rounded=17', (c) => c.borderTopLeftRadius, (v) => v === '17px']];
/** documented, intentional: the component's own geometry (`size`) fixes its width, so a universal `w` does not apply */
const OWN_GEOMETRY = new Set(['avatar.w', 'spinner.w']);
d(`style application in a real browser (${process.env.NMD_BROWSER ?? 'chromium'})`, { timeout: 600000 }, () => {
  it('matrix: every property applies except the documented own-geometry cases', async () => {
    const out: string[] = [];
    for (const [name, tpl] of CASES) { const row: string[] = [];
      for (const [pn, arg, , okf] of PROPS) {
        await mount(tpl.replace('PROP', arg));
        const hit = await frame().evaluate(({ okSrc, pn }) => { const ok = new Function('v', 'return (' + okSrc + ')(v)') as (v: string) => boolean; const get: Record<string, (c: CSSStyleDeclaration) => string> = { bg: (c) => c.backgroundColor, fg: (c) => c.color, w: (c) => c.width, border: (c) => c.borderTopColor, rounded: (c) => c.borderTopLeftRadius }; const root = [...document.querySelectorAll('.nmd-root *')].find((e) => !e.hasAttribute('data-nmd-deco') && !e.hasAttribute('data-nmd-pass') && e.tagName !== 'STYLE' && getComputedStyle(e).display !== 'contents'); return !!root && ok(get[pn]!(getComputedStyle(root))); }, { okSrc: okf.toString(), pn });
        row.push(`${pn}:${hit ? 'ok' : 'IGNORED'}`);
      }
      out.push(`${name} ${row.join(' ')}`);
    }
    const ignored = out.flatMap((r) => { const [name, ...cells] = r.split(' '); return cells.filter((c) => c.endsWith(':IGNORED')).map((c) => `${name}.${c.split(':')[0]}`); });
    expect(ignored.filter((x) => !OWN_GEOMETRY.has(x))).toEqual([]);
  });
});
