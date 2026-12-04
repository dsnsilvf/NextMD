// Visual-equivalence report for a scenario: required-content coverage, structural probe, perceptual diff vs the HTML+CSS reference implementation, and a side-by-side montage.
// Usage: node scripts/compare.mjs <scenario> [viewport=mobile]   -> results/equivalence/<scenario>.json + screenshots/<scenario>/montage-<vp>.png
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { PNG } from 'pngjs'; import pixelmatch from 'pixelmatch';
const sc = process.argv[2]; const TECHS = ['html-css', 'tailwind', 'bootstrap', 'react-tailwind', 'react-css', 'nextmd'];
const man = JSON.parse(readFileSync(`scenarios/${sc}/manifest.json`, 'utf8')); mkdirSync('results/equivalence', { recursive: true });
const out = {}; const norm = (s) => s.replace(/\s+/g, ' ').toLowerCase();
for (const t of TECHS) {
  const pf = `results/probes/${sc}-${t}.json`; if (!existsSync(pf)) { out[t] = { status: 'not implemented' }; continue; }
  const probes = JSON.parse(readFileSync(pf, 'utf8')); out[t] = { viewports: {} };
  for (const vp of ['desktop', 'tablet', 'mobile']) {
    const p = probes[vp]; const txt = norm(p.text); const req = man.requiredText.concat(vp === 'desktop' ? (man.desktopOnlyText ?? []) : []); const missing = req.filter((r) => !txt.includes(norm(r)));
    const ref = `screenshots/${sc}/html-css-${vp}.png`, img = `screenshots/${sc}/${t}-${vp}.png`; let diffPct = null;
    if (existsSync(ref) && existsSync(img) && t !== 'html-css') {
      const a = PNG.sync.read(readFileSync(ref)), b = PNG.sync.read(readFileSync(img)); const w = Math.min(a.width, b.width), h = Math.min(a.height, b.height);
      const crop = (i) => { const o = new PNG({ width: w, height: h }); PNG.bitblt(i, o, 0, 0, w, h, 0, 0); return o; };
      const A = crop(a), B = crop(b); diffPct = +(100 * pixelmatch(A.data, B.data, null, w, h, { threshold: 0.25 }) / (w * h)).toFixed(2);
      out[t].viewports[vp] = { missingText: missing, pixelDiffPct: diffPct, sizeRef: [a.width, a.height], size: [b.width, b.height], elements: p.elements, interactive: p.interactive, svgs: p.svgs, overflowX: p.scrollW > ({ desktop: 1440, tablet: 768, mobile: 390 }[vp]) };
    } else out[t].viewports[vp] = { missingText: missing, pixelDiffPct: diffPct, elements: p.elements, interactive: p.interactive, svgs: p.svgs };
  }
}
writeFileSync(`results/equivalence/${sc}.json`, JSON.stringify(out, null, 1));
for (const vp of ['desktop', 'tablet', 'mobile']) {
  const imgs = TECHS.filter((t) => existsSync(`screenshots/${sc}/${t}-${vp}.png`)).map((t) => PNG.sync.read(readFileSync(`screenshots/${sc}/${t}-${vp}.png`)));
  if (!imgs.length) continue; const H = Math.min(1400, Math.max(...imgs.map((i) => i.height))); const W = imgs.reduce((a, i) => a + i.width + 8, 0);
  const o = new PNG({ width: W, height: H }); o.data.fill(120); let x = 0; for (const i of imgs) { PNG.bitblt(i, o, 0, 0, i.width, Math.min(i.height, H), x, 0); x += i.width + 8; }
  writeFileSync(`screenshots/${sc}/montage-${vp}.png`, PNG.sync.write(o));
}
console.log(sc, Object.entries(out).map(([t, v]) => `${t}: ${v.status ?? ['desktop', 'tablet', 'mobile'].map((vp) => `${vp[0]}:${v.viewports[vp].pixelDiffPct ?? '-'}%/miss${v.viewports[vp].missingText.length}`).join(' ')}`).join(' | '));
