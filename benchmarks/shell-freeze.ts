/**
 * Does a CPU-bound renderer (iframe main thread) freeze the HOST page? Per engine. Run: `npx tsx benchmarks/shell-freeze.ts`.
 * A guest whose main thread spins is the case the Worker split cannot cover; this measures how much each engine isolates it.
 * Hard guard: each engine run is abandoned after 15 s and its browser killed, so a frozen engine cannot hang the script.
 */
import { writeFileSync } from 'node:fs';
import { chromium, firefox, webkit } from 'playwright-core';
import { chromiumPath } from '../tests/browser/env';
import { createServer } from 'node:http';
import { bundle } from '../scripts/build-guest';

const hostJs = await bundle(new URL('../tests/browser/harness.ts', import.meta.url).pathname);
const server = createServer((req, res) => { if (req.url === '/host.js') { res.setHeader('content-type', 'text/javascript'); res.end(hostJs); } else { res.setHeader('content-type', 'text/html'); res.end('<!doctype html><body><div id="app"></div><script src="/host.js"></script>'); } });
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
const stuck = `(function(){addEventListener('message',function(e){if(!e.ports[0]||!e.data||e.data.nextmd!=='init')return;var p=e.ports[0],inst=e.data.inst,seq=0;p.onmessage=function(ev){if(ev.data.t==='init'){p.postMessage({v:1,inst:inst,seq:++seq,t:'ready',diagnostics:0});setTimeout(function(){var t=Date.now();while(Date.now()-t<2500){}},50)}}})})();`;
const rows: string[] = [];
for (const [name, launcher] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]] as const) {
  const run = (async () => {
    const b = name === 'chromium' ? await chromium.launch({ executablePath: chromiumPath(), args: ['--no-sandbox'] }) : await launcher.launch();
    try {
      const p = await b.newPage(); await p.goto(origin);
      await p.evaluate('window.__name = (f) => f');
      const r = await p.evaluate(async (stuck) => {
        const NM = (window as any).NM; let ticks = 0, maxGap = 0, last = performance.now(); const t0 = last;
        NM.createIsolatedView({ container: document.getElementById('app'), source: 'x', guestScript: stuck, workerScript: '', broker: new NM.CapabilityBroker(), resources: new NM.ResourceBroker(), config: { profile: 'untrusted', surface: { type: 'panel', width: 100, height: 100 } } });
        await new Promise<void>((res) => { const loop = () => { const n = performance.now(); maxGap = Math.max(maxGap, n - last); last = n; ticks++; if (n - t0 < 4000) requestAnimationFrame(loop); else res(); }; loop(); });
        return { ticks, maxGap: Math.round(maxGap) };
      }, stuck);
      return `| ${name} | ${r.ticks} | ${r.maxGap} ms | ${r.maxGap > 1000 ? 'host FROZEN while the guest main thread spun' : 'host kept rendering'} |`;
    } finally { await b.close().catch(() => {}); }
  })();
  const guard = new Promise<string>((res) => setTimeout(() => res(`| ${name} | — | — | no result within 15 s (host page unresponsive) |`), 15000));
  rows.push(await Promise.race([run, guard]));
}
server.close();
const md = `# Renderer main-thread spin vs host responsiveness\n\nA guest shell whose main thread busy-loops for 2.5 s (4 s observation, host rAF loop).\n\n| engine | host frames | worst frame gap | result |\n|---|---|---|---|\n${rows.join('\n')}\n`;
writeFileSync('benchmarks/results/shell-freeze.md', md); console.log(md); process.exit(0);
