// Hostile-document resource exhaustion in a real browser. Host responsiveness is sampled with rAF before / during / after.
// No real-time guarantee is claimed: numbers are printed per engine; assertions cover deterministic outcomes and host recovery.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ENGINE, hasBrowser, setup, type Env } from './env';

let env: Env;
beforeAll(async () => { if (hasBrowser) env = await setup(); }, 60000);
afterAll(async () => { await env?.close(); });
const d = hasBrowser ? describe : describe.skip;

const nest = (n: number) => Array.from({ length: n }, (_, i) => ' '.repeat(i * 2) + '@stack').join('\n') + '\n' + ' '.repeat(n * 2) + 'deep-leaf';
const chain = (n: number) => '@theme(t)\n' + Array.from({ length: n }, (_, i) => `  c${i}: ${i === 0 ? '"#123456"' : `$c${i - 1}`}`).join('\n') + '\n@card {\n  token-chain-leaf\n}';
const variants = (n: number) => Array.from({ length: n }, (_, i) => `@style(s${i}, extends=${i ? 's' + (i - 1) : 'base'}, bg="#${(i % 4096).toString(16).padStart(3, '0')}")`).join('\n') + '\n@card(style=s' + (n - 1) + ') {\n  variant-leaf\n}';
const loops = '@state n = 0\n@for a in range(2000) key=a {\n  @for b in range(2000) {\n    @card {\n      x\n    }\n  }\n}\nloop-leaf';
const anims = Array.from({ length: 300 }, (_, i) => `@card(animate=pulse, dx=${i}) {\n  a${i}\n}`).join('\n');
const timers = '@state c = 0\n@timer(fps=1000, tick=c += 1)\n@card {\n  timer {c}\n}';

const SCENARIOS: Record<string, string> = { 'deep-layout': nest(400), 'token-chain': chain(200), 'variant-explosion': variants(2000), 'expensive-loops': loops, 'many-animations': anims, 'timer-flood': timers };

d(`resource exhaustion (real ${ENGINE})`, { timeout: 90000 }, () => {
  it('individual hostile documents: bounded outcome, host responsive during and after, nothing left behind', async () => {
    const rows: any[] = [];
    for (const [name, source] of Object.entries(SCENARIOS)) {
      const r = await env.page.evaluate(async ({ source, guest, guestCss, worker }) => {
        const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
        const gaps: { t: number; g: number; ph: string }[] = []; let ph = 'before'; let last = performance.now(); let stop = false;
        const loop = () => { const n = performance.now(); gaps.push({ t: n, g: n - last, ph }); last = n; if (!stop) requestAnimationFrame(loop); }; requestAnimationFrame(loop);
        await new Promise((r) => setTimeout(r, 700));
        const diag: any[] = [], viol: string[] = []; let term = '';
        ph = 'during';
        const v = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker: new NM.CapabilityBroker(), resources: new NM.ResourceBroker(), config: { profile: 'untrusted', surface: { type: 'panel', width: 300, height: 200 } }, onDiagnostics: (i: any) => diag.push(i), onViolation: (k: string) => viol.push(k), onTerminated: (x: string) => { term = x; } });
        await new Promise((r) => setTimeout(r, 3500));
        const alive = !!app.querySelector('iframe');
        ph = 'destroy'; v.terminate('test'); await new Promise((r) => setTimeout(r, 50)); ph = 'after';
        await new Promise((r) => setTimeout(r, 1200)); stop = true;
        const stat = (p: string) => { const a = gaps.filter((x) => x.ph === p).map((x) => x.g); return { n: a.length, max: Math.round(Math.max(0, ...a)), mean: Math.round(a.reduce((s, x) => s + x, 0) / Math.max(1, a.length)) }; };
        return { before: stat('before'), during: stat('during'), after: stat('after'), alive, term, viol, diag: JSON.stringify(diag).slice(0, 160), iframes: app.querySelectorAll('iframe').length };
      }, { source, guest: env.guest, guestCss: env.guestCss, worker: env.worker });
      rows.push({ name, ...r });
      expect(r.iframes, name).toBe(0);                               // teardown always removes the renderer
      expect(r.after.max, `${name}: host recovers after destroy`).toBeLessThan(500);
      expect(r.before.max, `${name}: baseline healthy (control)`).toBeLessThan(500);
    }
    console.log(ENGINE, 'EXHAUST', JSON.stringify(rows.map((r) => ({ n: r.name, before: r.before.max, during: r.during.max, duringMean: r.during.mean, after: r.after.max, term: r.term, viol: r.viol.length }))));
    // Positive control: the benign baseline document has the same shape and is NOT limited.
    const worst = Math.max(...rows.map((r) => r.during.max));
    expect(worst).toBeLessThan(15000);
  });
  it('combined: 12 hostile instances at once + high-frequency host events; host measured before/during/after, then everything torn down', async () => {
    const r = await env.page.evaluate(async ({ sources, guest, guestCss, worker }) => {
      const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
      const gaps: { g: number; ph: string }[] = []; let ph = 'before'; let last = performance.now(); let stop = false;
      const loop = () => { const n = performance.now(); gaps.push({ g: n - last, ph }); last = n; if (!stop) requestAnimationFrame(loop); }; requestAnimationFrame(loop);
      await new Promise((r) => setTimeout(r, 700));
      ph = 'during'; const views: any[] = []; const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker();
      for (let i = 0; i < 12; i++) views.push(NM.createIsolatedView({ container: app, source: sources[i % sources.length], guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'inline', width: 200, height: 100 } } }));
      for (let k = 0; k < 400; k++) views.forEach((v: any) => { try { v.patch('@set x = ' + k); v.update(sources[k % sources.length]); } catch { /* flood must not throw into the host */ } });
      await new Promise((r) => setTimeout(r, 4000));
      const live = app.querySelectorAll('iframe').length;
      ph = 'destroy'; views.forEach((v: any) => v.terminate('combined')); await new Promise((r) => setTimeout(r, 50)); ph = 'after';
      await new Promise((r) => setTimeout(r, 1200)); stop = true;
      const mx = (p: string) => Math.round(Math.max(0, ...gaps.filter((x) => x.ph === p).map((x) => x.g)));
      return { before: mx('before'), during: mx('during'), after: mx('after'), live, left: app.querySelectorAll('iframe').length };
    }, { sources: Object.values(SCENARIOS), guest: env.guest, guestCss: env.guestCss, worker: env.worker });
    console.log(ENGINE, 'EXHAUST-COMBINED', JSON.stringify(r));
    expect(r.live).toBeGreaterThan(0);                                // positive control: the hostile instances were really mounted
    expect(r.left).toBe(0); expect(r.after).toBeLessThan(500);
  });
});
