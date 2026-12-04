/** Debug aid: mounts a NextMD file (900px-high application surface, unlocked) and prints the box chain from the root down to the first card. Usage: tsx geom.ts <file.mdx2> */
import { readFileSync } from 'node:fs';
import { setup } from '../../../tests/browser/env';
const env = await setup(); await env.page.evaluate('window.__name = (f) => f');
try {
  await env.page.setViewportSize({ width: 1440, height: 900 });
  await env.page.evaluate(async ({ source, guest, guestCss, worker }) => { const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = ''; const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker(); NM.registerDefaultCapabilities(broker, resources, () => ({ ok: true })); (window as any).__view = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'application', width: 1440, height: 900 } } }); await new Promise((r) => setTimeout(r, 1200)); (window as any).__view.unlock(); await new Promise((r) => setTimeout(r, 400)); }, { source: readFileSync(process.argv[2]!, 'utf8'), guest: env.guest, guestCss: env.guestCss, worker: env.worker });
  const f = env.page.frames().filter((x) => x !== env.page.mainFrame()).slice(-1)[0]!;
  console.log(await f.evaluate(`(() => { const out = []; let el = document.querySelector('.nmd-root'); for (let i = 0; i < 6 && el; i++) { const r = el.getBoundingClientRect(), c = getComputedStyle(el); out.push([el.tagName, (el.className||'').toString().slice(0,40), Math.round(r.width)+'x'+Math.round(r.height), 'y='+Math.round(r.y), 'disp='+c.display, 'grow='+c.flexGrow, 'minH='+c.minHeight, 'jc='+c.justifyContent].join(' ')); el = [...el.children].find((k) => k.tagName !== 'STYLE') ?? null; } return 'html h=' + document.documentElement.getBoundingClientRect().height + ' attr=' + document.documentElement.getAttribute('data-nmd-surface-fill') + '\\n' + out.join('\\n'); })()`));
} finally { await env.close(); }
process.exit(0);
