/** Debug aid: mounts a NextMD source in the isolated renderer and prints the generated CSS rules + DOM of a subtree. Usage: tsx inspect.ts <file.mdx2> [selector] */
import { readFileSync } from 'node:fs';
import { setup } from '../../../tests/browser/env';
const env = await setup(); await env.page.evaluate('window.__name = (f) => f');
try {
  await env.page.setViewportSize({ width: 1440, height: 900 });
  await env.page.evaluate(async ({ source, guest, guestCss, worker, profile }) => { const NM = (window as any).NM; (window as any).__view = NM.createIsolatedView({ container: document.getElementById('app')!, source, guestScript: guest, guestCss, workerScript: worker, broker: new NM.CapabilityBroker(), resources: new NM.ResourceBroker({ ...NM.DEFAULT_RESOURCE_POLICY }), config: { profile, surface: { type: 'application', width: 1440, height: 900 } } }); await new Promise((r) => setTimeout(r, 1200)); }, { source: readFileSync(process.argv[2]!, 'utf8'), guest: env.guest, guestCss: env.guestCss, worker: env.worker, profile: process.env.PROFILE ?? 'untrusted' });
  const f = env.page.frames().filter((x) => x !== env.page.mainFrame()).slice(-1)[0]!;
  console.log(await f.evaluate(`(() => { const css=[...document.querySelectorAll('style[data-nmd-styles]')].map(s=>s.textContent.replace(/\\.nmd-root /g,'').replace(/ > :not\\(\\[data-nmd-pass\\]\\)[^{]*/g,'')).join('\\n'); const root=document.querySelector(${JSON.stringify(process.argv[3] ?? '.nmd-root')}); return 'CSS:\\n'+css.slice(0,3500)+'\\nDOM:\\n'+root.outerHTML.replace(/class="[^"]{80,}"/g,'class="…"').slice(0,3500); })()`));
} finally { await env.close(); }
process.exit(0);
