/** Phase 2.7.6.2.2 — inventory of every example in the MAINTAINED AI references and how the current language judges it. Read-only. */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHost } from '@nextmd/host';
export const FILES = ['docs/ai/llms.txt', 'docs/ai/guide.txt', 'docs/ai/catalog.generated.txt', 'docs/ai/v2/core.txt', 'docs/ai/v2/complete.txt', ...readdirSync('docs/ai/v2/modules').map((f) => `docs/ai/v2/modules/${f}`), ...readdirSync('docs/ai/modules').map((f) => `docs/ai/modules/${f}`), 'docs/phase-2.7.5/generated/ai-reference.txt'];
const diag = (src: string) => { const i = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); i.runtime.setSurface({ width: 1200 }); const d = [...i.diagnostics, ...i.runtime.render().diagnostics].filter((x: any) => x.severity !== 'info').map((x: any) => `${x.severity}:${x.code}`); i.runtime.destroy?.(); return d; };
const rows: any[] = [];
for (const f of FILES) { const t = readFileSync(f, 'utf8');
  [...t.matchAll(/```([\w.-]*)\n([\s\S]*?)```/g)].forEach((m, k) => { const d = diag(m[2]!); if (d.length) rows.push({ f, kind: 'fence', lang: m[1], n: k, diags: d, src: m[2]!.slice(0, 160) }); });
  const prose = t.replace(/```[\s\S]*?```/g, '');
  for (const m of prose.matchAll(/`(@[A-Za-z][^`\n]{4,})`/g)) { const s = m[1]!; const bal = (a: string, b: string) => s.split(a).length === s.split(b).length; if (!bal('{', '}') || !bal('(', ')')) continue; const d = diag(s); if (d.some((x) => x.startsWith('error'))) rows.push({ f, kind: 'inline', diags: d, src: s }); } }
for (const r of rows) console.log(r.kind.padEnd(6), r.f.replace('docs/', '').padEnd(40), r.diags.slice(0, 3).join(','), '|', r.src.replace(/\n/g, '⏎').slice(0, 110));
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(rows, null, 1));
