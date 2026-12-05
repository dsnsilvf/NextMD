/** Phase 2.7.3: renders every registry component's official example through the REAL isolated runtime (light + dark) and builds one contact sheet per category.
 *  Usage: npx tsx benchmarks/visual/audit-sheets.ts <outDir> [category] */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createDefaultRegistry } from '@nextmd/components';
import { EXAMPLES } from '@nextmd/components/examples';
import { setup } from '../../tests/browser/env';
const OUT = resolve(process.argv[2]!); const only = process.argv[3]; mkdirSync(OUT, { recursive: true });
const reg: any = createDefaultRegistry(); const NONVISUAL = new Set(['Logic', 'Style', 'Theme', 'Security', 'Time']);
const OPEN = new Set(['modal', 'drawer', 'popover', 'dropdown', 'split']); const FOCUS = new Set(['combobox', 'multiselect', 'datepicker']); const BTN = new Set(['select']);
const W = 520, H = 360;
const specs = reg.all().filter((s: any) => !NONVISUAL.has(s.category) && (!only || only.split(',').some((o: string) => o === s.category || o === s.name)));
const env = await setup(); await env.page.evaluate('window.__name = (f) => f');
const manifest: { category: string; name: string }[] = [];
for (const scheme of ['light', 'dark'] as const) {
  await env.page.setViewportSize({ width: W + 20, height: H + 20 });
  await env.page.evaluate(({ bg }) => { document.body.style.margin = '0'; document.body.style.background = bg; }, { bg: scheme === 'dark' ? '#09090b' : '#ffffff' });
  for (const s of specs) {
    const source = EXAMPLES[s.name]; if (!source) continue;
    await env.page.evaluate(async ({ source, guest, guestCss, worker, scheme, W, H }) => {
      const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
      const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker(); NM.registerDefaultCapabilities(broker, resources, () => ({ ok: true }));
      (window as any).__view = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', colorScheme: scheme, lockTheme: true, allow: ['animation', 'timer'], surface: { type: 'application', width: W, height: H } } });
      await new Promise((r) => setTimeout(r, 700)); (window as any).__view.unlock(); await new Promise((r) => setTimeout(r, 350));
    }, { source, guest: env.guest, guestCss: env.guestCss, worker: env.worker, scheme, W, H });
    const fr = env.page.frames().filter((x) => x !== env.page.mainFrame() && !x.isDetached()).slice(-1)[0]!;
    if (OPEN.has(s.name)) await fr.locator('button').first().click({ timeout: 1500 }).catch(() => {});
    if (BTN.has(s.name)) await fr.locator('button[role=combobox]').first().click({ timeout: 1500 }).catch(() => {});
    if (FOCUS.has(s.name)) await fr.locator('input').first().click({ timeout: 1500 }).catch(() => {});
    await env.page.waitForTimeout(250);
    await env.page.screenshot({ path: join(OUT, `${s.category}__${s.name.replace(/[^\w.-]/g, '_')}__${scheme}.png`), clip: { x: 0, y: 0, width: W, height: H } });
    if (scheme === 'light') manifest.push({ category: s.category, name: s.name });
  }
}
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1)); await env.close(); console.log('done', manifest.length);
