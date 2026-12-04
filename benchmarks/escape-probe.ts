/** Phase 2.7.1 Stage A: instruments the Escape-after-fill flow inside the real isolated guest (no sleeps in the scenario) and prints a timeline per attempt. */
import { readFileSync } from 'node:fs';
import { setup } from '../tests/browser/env';
const env = await setup(); env.page.on('console', (m) => { if (m.text().startsWith('W ')) console.log('   ' + m.text().slice(0, 300)); }); await env.page.evaluate('window.__name = (f) => f');
const SRC = readFileSync('examples/controlled-modals.mdx2', 'utf8');
const frame = () => env.page.frames().filter((f) => f !== env.page.mainFrame() && !f.isDetached()).slice(-1)[0]!;
async function attempt(n: number) {
  await env.page.evaluate(async ({ source, guest, guestCss, worker }) => {
    const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
    const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker(); NM.registerDefaultCapabilities(broker, resources, () => ({ ok: true }));
    (window as any).__view = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'panel', width: 420, height: 320 } } });
    await new Promise((r) => setTimeout(r, 900)); (window as any).__view.unlock(); await new Promise((r) => setTimeout(r, 300));
  }, { source: SRC, guest: env.guest, guestCss: env.guestCss, worker: env.worker });
  const f = frame(); await f.evaluate('window.__name = (f) => f');
  await f.evaluate(() => {
    const T: string[] = []; (window as any).__T = T; const t0 = performance.now(); const t = () => (performance.now() - t0).toFixed(1);
    const op = Worker.prototype.postMessage; Worker.prototype.postMessage = function (m: any, ...r: any[]) { T.push(`${t()} guest→worker ${m?.t ?? '?'}${m?.t === 'dispatch' || m?.t === 'write' ? ' ' + JSON.stringify(m).slice(0, 80) : ''}`); return (op as any).call(this, m, ...r); } as any;
    document.addEventListener('keydown', (e) => T.push(`${t()} keydown ${e.key} target=${(e.target as HTMLElement).tagName}`), true);
    document.addEventListener('input', () => T.push(`${t()} input`), true);
    new MutationObserver(() => { if (!document.querySelector('[role=dialog]') && !(window as any).__closed) { (window as any).__closed = true; T.push(`${t()} dialog REMOVED`); } }).observe(document.body, { childList: true, subtree: true });
  });
  await f.getByRole('button', { name: 'Abrir formulário' }).click();
  await f.locator('[role=dialog]').waitFor({ timeout: 5000 });
  await f.evaluate(() => { (window as any).__T.push('--- fill+Escape'); });
  await f.getByRole('textbox').fill('abc'); await env.page.keyboard.press('Escape');
  const closed = await f.locator('[role=dialog]').waitFor({ state: 'detached', timeout: 1500 }).then(() => true, () => false);
  const T: string[] = await f.evaluate(() => (window as any).__T);
  console.log(`attempt ${n}: ${closed ? 'CLOSED' : 'STILL OPEN'}\n  ` + T.slice(T.indexOf('--- fill+Escape')).join('\n  '));
}
try { for (let i = 1; i <= 6; i++) await attempt(i); } finally { await env.close(); }
process.exit(0);
