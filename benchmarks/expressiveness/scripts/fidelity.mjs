// Visual fidelity, round 2: perceptual pixel difference of NextMD 2.6 (round-1 screenshots) and NextMD 2.7 against the HTML+CSS reference, same viewport.
// Metric: % of pixels differing (pixelmatch threshold 0.15) over the common area. Lower is closer. NOT a substitute for human review: layout shifts inflate it.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'; import { createRequire } from 'node:module'; const req = createRequire(import.meta.url);
const { PNG } = req('pngjs'); const pm = req('pixelmatch'); const pixelmatch = pm.default ?? pm;
const read = (p) => PNG.sync.read(readFileSync(p));
const crop = (img, w, h) => { const o = new PNG({ width: w, height: h }); PNG.bitblt(img, o, 0, 0, w, h, 0, 0); return o; };
const diff = (a, b) => { const w = Math.min(a.width, b.width), h = Math.min(a.height, b.height); const A = crop(a, w, h), B = crop(b, w, h); return +(100 * pixelmatch(A.data, B.data, null, w, h, { threshold: 0.15 }) / (w * h)).toFixed(1); };
const rows = [];
for (const sc of ['B01', 'B02', 'B03']) for (const vp of ['desktop', 'tablet', 'mobile']) {
  const ref = `screenshots/${sc}/html-css-${vp}.png`, v26 = `screenshots/${sc}/nextmd-2.6-${vp}.png`, v27 = `screenshots/${sc}/nextmd-${vp}.png`, vU = existsSync(`screenshots/${sc}/nextmd-2.6src-unlocked-${vp}.png`) ? `screenshots/${sc}/nextmd-2.6src-unlocked-${vp}.png` : v26;
  if (![ref, v26, v27].every(existsSync)) continue;
  const r = read(ref); rows.push({ scenario: sc, viewport: vp, diff26: diff(read(v26), r), diff26unlocked: diff(read(vU), r), diff27: diff(read(v27), r) });
}
writeFileSync('results/fidelity-round2.json', JSON.stringify(rows, null, 1));
console.log('scenario viewport  2.6 source, locked capture | 2.6 source, UNLOCKED capture | 2.7 source, unlocked'); for (const r of rows) console.log(r.scenario, r.viewport.padEnd(8), String(r.diff26).padStart(6) + '%', String(r.diff26unlocked).padStart(6) + '%', String(r.diff27).padStart(6) + '%');
