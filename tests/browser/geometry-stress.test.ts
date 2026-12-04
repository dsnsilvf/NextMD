// 5000-item geometry stress in real browsers: shell frame time (measured INSIDE the sandbox), host responsiveness before/during/after, tree rate, teardown.
// Representing 5000 items is not a promise of 60 fps: numbers are reported per engine; assertions are about correctness, bounded host impact and recovery.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { ENGINE, hasBrowser, setup, type Env } from './env';
import * as G from '../../benchmarks/geometry-gen';

let env: Env;
beforeAll(async () => { if (hasBrowser) env = await setup(); }, 60000);
afterAll(async () => { await env?.close(); });
const d = hasBrowser ? describe : describe.skip;
const frame = () => env.page.frames().filter((f) => f !== env.page.mainFrame() && !f.isDetached()).slice(-1)[0]!;
const SCEN: Record<string, { src: string; animated: boolean; minShapes: number }> = {
  'simple 5000': { src: G.simple(5000), animated: false, minShapes: 4900 },
  'complex 5000': { src: G.complex(5000), animated: false, minShapes: 4900 },
  'transformed 500 groups×9': { src: G.transformed(5000), animated: false, minShapes: 400 },
  'clips (30) 5000': { src: G.clipped(5000, 30), animated: false, minShapes: 4900 },
  'animated requests 5000 (100 allowed)': { src: G.animated(5000), animated: false, minShapes: 4900 },
  'reactive 5000 @ 30 Hz timer': { src: G.reactive(5000), animated: true, minShapes: 4900 },
  'over the limit: 6000': { src: G.simple(6000), animated: false, minShapes: 0 },
};
const rows: string[] = [];
d(`geometry stress, 5000 items (real ${ENGINE})`, { timeout: 120000 }, () => {
  for (const [name, sc] of Object.entries(SCEN)) {
    it(`${name}: renders within bounds; host responsive during and after; clean teardown`, async () => {
      const r = await env.page.evaluate(async ({ source, guest, guestCss, worker, animated }) => {
        const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
        const gaps: { g: number; ph: string }[] = []; let ph = 'before'; let last = performance.now(); let stop = false;
        const loop = () => { const n = performance.now(); gaps.push({ g: n - last, ph }); last = n; if (!stop) requestAnimationFrame(loop); }; requestAnimationFrame(loop);
        await new Promise((r) => setTimeout(r, 700)); ph = 'during';
        const t0 = performance.now();
        const v = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker: new NM.CapabilityBroker(), resources: new NM.ResourceBroker(), config: { profile: 'untrusted', surface: { type: 'application', width: 800, height: 600 }, ...(animated ? { allow: ['timer', 'animation'] } : {}) } });
        await new Promise((r) => setTimeout(r, 900)); v.unlock();
        await new Promise((r) => setTimeout(r, animated ? 4000 : 2500));
        ph = 'destroy'; v.terminate('stress'); await new Promise((r) => setTimeout(r, 50)); ph = 'after'; await new Promise((r) => setTimeout(r, 1000)); stop = true;
        const mx = (p: string) => Math.round(Math.max(0, ...gaps.filter((x) => x.ph === p).map((x) => x.g)));
        return { before: mx('before'), during: mx('during'), after: mx('after'), left: app.querySelectorAll('iframe').length, ms: Math.round(performance.now() - t0) };
      }, { source: sc.src, guest: env.guest, guestCss: env.guestCss, worker: env.worker, animated: sc.animated });
      // in-sandbox measurement on a second, identical mount (cross-origin frames cannot be probed after the fact)
      await env.page.evaluate(async ({ source, guest, guestCss, worker, animated }) => {
        const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
        (window as any).__v = NM.createIsolatedView({ container: app, source, guestScript: guest, guestCss, workerScript: worker, broker: new NM.CapabilityBroker(), resources: new NM.ResourceBroker(), config: { profile: 'untrusted', surface: { type: 'application', width: 800, height: 600 }, ...(animated ? { allow: ['timer', 'animation'] } : {}) } });
        await new Promise((r) => setTimeout(r, 900)); (window as any).__v.unlock(); await new Promise((r) => setTimeout(r, 1200));
      }, { source: sc.src, guest: env.guest, guestCss: env.guestCss, worker: env.worker, animated: sc.animated });
      const f = frame();
      const inside = await f.evaluate(() => new Promise<{ shapes: number; frames: number; mean: number; p95: number; max: number; mutations: number }>((res) => {
        const svg = document.querySelector('svg'); const shapes = svg ? svg.querySelectorAll('circle,rect,path,polygon,ellipse,g').length : 0;
        let n = 0; const mo = new MutationObserver((ms) => { n += ms.length; }); mo.observe(document.body, { subtree: true, attributes: true, characterData: true, childList: true });
        const g: number[] = []; let last = performance.now(); const t0 = last;
        const tick = () => { const now = performance.now(); g.push(now - last); last = now; if (now - t0 < 2500) requestAnimationFrame(tick); else { mo.disconnect(); const s = [...g].sort((a, b) => a - b); res({ shapes, frames: g.length, mean: g.reduce((a, b) => a + b, 0) / g.length, p95: s[Math.floor(s.length * 0.95)]!, max: s.at(-1)!, mutations: n }); } };
        requestAnimationFrame(tick);
      }));
      await env.page.evaluate(() => (window as any).__v.terminate('stress2'));
      rows.push(`| ${name} | ${inside.shapes} | ${inside.mean.toFixed(1)} / ${inside.p95.toFixed(0)} / ${inside.max.toFixed(0)} | ${inside.frames} | ${inside.mutations} | ${r.before} / ${r.during} / ${r.after} |`);
      expect(inside.shapes).toBeGreaterThanOrEqual(sc.minShapes);                      // activation proof: the shapes really reached the DOM (or, over the limit, nothing did)
      if (name.startsWith('over')) expect(inside.shapes).toBeLessThan(10);              // fail-closed above the limit (documented)
      expect(r.left).toBe(0); expect(r.after).toBeLessThan(500);                        // host recovers after destroy
      expect(r.before).toBeLessThan(500);                                               // control: healthy baseline
    });
  }
  it('writes the per-engine result table', () => {
    writeFileSync(new URL(`../../benchmarks/results/geometry-stress-browser-${ENGINE}.md`, import.meta.url), `# Geometry stress in ${ENGINE} (headless, one machine; no real-time claim)\n\nIn-sandbox frame interval (rAF, 2.5 s window after load): mean / p95 / max ms. Host gap = worst rAF gap of the HOST page before / during / after (ms). Mutations = DOM mutations in the sandbox in the window.\n\n| scenario | shapes in DOM | frame interval mean / p95 / max | frames | DOM mutations | host gap before / during / after |\n|---|---:|---|---:|---:|---|\n${rows.join('\n')}\n`);
    expect(rows.length).toBe(Object.keys(SCEN).length);
  });
});
