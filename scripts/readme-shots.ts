/** Renders the README screenshots with the real isolated runtime in Chromium. Usage: NMD_BROWSER=chromium npx tsx scripts/readme-shots.ts */
import { setup } from '../tests/browser/env';
const SHOTS: Record<string, { w: number; h: number; src: string }> = {
  dashboard: { w: 360, h: 270, src: `@theme(mode=dark, background="#111827", surface="#161c2b")
@card("Analytics") {
  @metric("Total revenue", "$48,250", trend="+12.8%")
  @chart.bar(height=160) {
    Jan: 18
    Feb: 24
    Mar: 16
    Apr: 31
    May: 27
    Jun: 38
    Jul: 44
  }
}` },
  login: { w: 360, h: 250, src: `@state email = ""
@state pw = ""
@card("Welcome back") {
  @input("Email address", bind=email, type=email, placeholder="hello@example.com")
  @input("Password", bind=pw, type=password)
  @button("Sign in", variant=primary)
}` },
  architecture: { w: 360, h: 270, src: `@theme(mode=dark, background="#111827", surface="#161c2b")
@canvas(360, 270) {
  @node("Source", id=src, x=105, y=14, width=150, height=44, shape=pill, fill="#4f46e5", stroke="#4f46e5", color=white)
  @node("Runtime", id=rt, x=105, y=100, width=150, height=44, fill="#334155", stroke="#64748b", color=white)
  @node("Worker", id=wk, x=20, y=200, width=130, height=44, fill="#166534", stroke="#166534", color=white)
  @node("Renderer", id=rd, x=210, y=200, width=130, height=44, fill="#166534", stroke="#166534", color=white)
  @connect(src, rt)
  @connect(rt, wk)
  @connect(rt, rd)
}` },
};
const env = await setup();
await env.page.evaluate('window.__name = (f) => f');
try {
  for (const [name, s] of Object.entries(SHOTS)) {
    await env.page.setViewportSize({ width: s.w + 40, height: s.h + 40 });
    await env.page.evaluate(async ({ source, guest, guestCss, worker, w, h }) => {
      const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = ''; app.style.padding = '0';
      const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker(); NM.registerDefaultCapabilities(broker, resources, () => ({ ok: true }));
      (window as any).__view = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'application', width: w, height: h } }, onViolation: () => undefined });
      await new Promise((r) => setTimeout(r, 1200)); (window as any).__view.unlock(); await new Promise((r) => setTimeout(r, 600));
    }, { source: s.src, guest: env.guest, guestCss: env.guestCss, worker: env.worker, w: s.w, h: s.h });
    await env.page.locator('iframe').screenshot({ path: `docs/assets/${name}.png` });
    console.log('wrote', name);
  }
} finally { await env.close(); }
process.exit(0);
