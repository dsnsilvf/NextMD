/** Phase 2.7.1 expressiveness stress documents A–G: diagnostics + real-Chromium render at 3 surface sizes (screenshot, horizontal overflow, document scroll).
 *  Usage: npx tsx benchmarks/stress/run.ts */
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHost } from '@nextmd/host';
import { setup } from '../../tests/browser/env';

const DIR = import.meta.dirname, OUT = join(DIR, 'out'); mkdirSync(OUT, { recursive: true });
const SIZES = { desktop: [1200, 800], tablet: [768, 700], mobile: [390, 700] } as const;
const docs = readdirSync(DIR).filter((f) => f.endsWith('.mdx2')).sort();
const env = await setup(); await env.page.evaluate('window.__name = (f) => f');
const rows: string[] = ['| document | size | diagnostics | h-overflow | doc scroll | tokens(chars) |', '|---|---|---|---|---|---|']; let bad = 0;
for (const f of docs) {
  const source = readFileSync(join(DIR, f), 'utf8'); const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never);
  inst.runtime.setSurface({ width: 1200 }); const diags = [...inst.diagnostics, ...inst.runtime.render().diagnostics].filter((d) => d.severity !== 'info');
  for (const [name, [w, h]] of Object.entries(SIZES)) {
    await env.page.setViewportSize({ width: w + 40, height: h + 40 });
    await env.page.evaluate(async ({ source, guest, guestCss, worker, w, h }) => {
      const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
      const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker(); NM.registerDefaultCapabilities(broker, resources, () => ({ ok: true }));
      (window as any).__view = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'application', width: w, height: h } } });
      await new Promise((r) => setTimeout(r, 1000)); (window as any).__view.unlock(); await new Promise((r) => setTimeout(r, 400));
    }, { source, guest: env.guest, guestCss: env.guestCss, worker: env.worker, w, h });
    const fr = env.page.frames().filter((x) => x !== env.page.mainFrame() && !x.isDetached()).slice(-1)[0]!;
    const m = await fr.evaluate(() => { const r = document.querySelector('.nmd-root') as HTMLElement; return { hx: r.scrollWidth - r.clientWidth, vs: r.scrollHeight - r.clientHeight }; });
    await env.page.screenshot({ path: join(OUT, `${f.replace('.mdx2', '')}-${name}.png`), clip: { x: 0, y: 0, width: w, height: h } });
    if (diags.length || m.hx > 1) bad++;
    rows.push(`| ${f} | ${name} ${w}×${h} | ${diags.length}${diags.length ? ' (' + [...new Set(diags.map((d) => d.code))].join(',') + ')' : ''} | ${m.hx} | ${m.vs} | ${source.length} |`);
  }
}
writeFileSync(join(OUT, 'report.md'), rows.join('\n') + '\n'); console.log(rows.join('\n')); await env.close(); process.exit(bad ? 1 : 0);
