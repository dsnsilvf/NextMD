/** Phase 2.7.6.2.3 — how many chart options each reference advertises for a chart kind that does not draw them (read-only). Usage: npx tsx docs/phase-2.7.6.2.3/advertised.mts [out.json] */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { CHART_INAPPLICABLE } from '@nextmd/runtime';
export const FILES = ['docs/ai/llms.txt', 'docs/ai/catalog.generated.txt', 'docs/ai/guide.txt', 'docs/ai/v2/core.txt', 'docs/ai/v2/complete.txt', ...readdirSync('docs/ai/v2/modules').map((f) => `docs/ai/v2/modules/${f}`), 'docs/phase-2.7.5/generated/ai-reference.txt', 'docs/components.md'];
const split = (s: string): string[] => { const out: string[] = []; let d = 0, cur = ''; for (const ch of s) { if ('([{'.includes(ch)) d++; if (')]}'.includes(ch)) d--; if (ch === ',' && d === 0) { out.push(cur.trim()); cur = ''; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; };
const res: Record<string, Record<string, string[]>> = {};
for (const f of FILES) { const t = readFileSync(f, 'utf8'); res[f] = {};
  for (const [k, bad] of Object.entries(CHART_INAPPLICABLE)) {
    const hits = new Set<string>();
    for (const m of t.matchAll(new RegExp(`@${k.replace('.', '\\.')}\\(((?:[^()]|\\([^()]*\\))*)\\)`, 'g'))) for (const tok of split(m[1]!)) { const n = /^([A-Za-z]\w*)/.exec(tok)?.[1]; if (n && bad.includes(n)) hits.add(n); }
    if (f.endsWith('components.md')) { const sec = t.split(/^### /m).find((x) => x.startsWith(`\`@${k}\``)) ?? ''; for (const o of bad) if (new RegExp(`^\\| \`${o}\``, 'm').test(sec)) hits.add(o); }
    if (hits.size) res[f]![k] = [...hits]; } }
let total = 0; for (const [f, r] of Object.entries(res)) { const n = Object.values(r).reduce((a, b) => a + b.length, 0); total += n; if (n) console.log(f.padEnd(46), String(n).padStart(3), Object.entries(r).map(([k, v]) => `${k.replace('chart.', '')}:${v.length}`).join(' ')); }
console.log('TOTAL advertised-but-inapplicable occurrences', total);
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(res, null, 1));
