/** Phase 2.7.2: render .mdx2 docs through the REAL isolated runtime in Chromium, light and dark, at 3 sizes.
 *  Usage: npx tsx benchmarks/visual/shoot.ts <outDir> <docDir> [nameFilter] */
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setup } from '../../tests/browser/env';

const [outArg, docArg, filter, darkBg = '#09090b'] = process.argv.slice(2); const OUT = resolve(outArg!); mkdirSync(OUT, { recursive: true });
const SIZES = { desktop: [1200, 800], tablet: [768, 700], mobile: [390, 700] } as const;
const docs = readdirSync(resolve(docArg!)).filter((f) => f.endsWith('.mdx2') && (!filter || f.includes(filter))).sort();
const env = await setup(); await env.page.evaluate('window.__name = (f) => f');
for (const scheme of ['light', 'dark'] as const) {
  await env.page.emulateMedia({ colorScheme: scheme });
  for (const f of docs) {
    let source = readFileSync(join(resolve(docArg!), f), 'utf8');
    if (process.env.NMD_THEME) { const th = readFileSync(resolve(process.env.NMD_THEME), 'utf8'); const nm = /@theme\((\w+)\)/.exec(th)![1]; source = `${th}\n@useTheme(${nm})\n${source}`; }
    for (const [name, [w, h]] of Object.entries(SIZES)) {
      await env.page.setViewportSize({ width: w + 40, height: h + 40 });
      await env.page.evaluate((bg) => { document.body.style.background = bg; document.body.style.margin = '0'; }, scheme === 'dark' ? darkBg : '#ffffff'); // the HOST owns the page background; the runtime root is transparent by design
      await env.page.evaluate(async ({ scheme, source, guest, guestCss, worker, w, h, fonts }) => {
        const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
        const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker(); NM.registerDefaultCapabilities(broker, resources, () => ({ ok: true }));
        (window as any).__view = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', colorScheme: scheme, lockTheme: scheme === 'dark', surface: { type: 'application', width: w, height: h }, ...(fonts ? { fonts: fonts.map((f: any) => ({ ...f, data: new Uint8Array(f.data).buffer })) } : {}) } });
        await new Promise((r) => setTimeout(r, 1000)); (window as any).__view.unlock(); await new Promise((r) => setTimeout(r, 500));
      }, { scheme, source, guest: env.guest, guestCss: env.guestCss, worker: env.worker, w, h, fonts: process.env.NMD_FONTS === 'geist' ? [{ family: 'Geist', data: [...readFileSync(resolve('packages/renderer-react/fonts/Geist-latin.woff2'))], weight: '100 900' }] : null });
      await env.page.screenshot({ path: join(OUT, `${f.replace('.mdx2', '')}${process.env.NMD_THEME ? '-' + /([\w]+)\.nmdtheme$/.exec(process.env.NMD_THEME)![1] : ''}${process.env.NMD_FONTS ? '-' + process.env.NMD_FONTS : ''}-${scheme}-${name}.png`), clip: { x: 0, y: 0, width: w, height: h } });
    }
  }
}
await env.close(); console.log('done', docs.length, 'docs ->', OUT);
