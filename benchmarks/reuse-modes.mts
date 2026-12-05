/** Phase 2.7.4: authoring modes A/B/C (standalone, shared environment, reusable design system) — SYNTHETIC but real documents: every variant is compiled with 0 errors/warnings and tokens are counted with @nextmd/tokens.
 *  Not an AI measurement. The environment (theme/definitions the AI must be told about) is counted as a one-time cost. */
import { writeFileSync } from 'node:fs';
import { createHost } from '@nextmd/host';
import { countTokens } from '@nextmd/tokens';
const tok = (s: string) => countTokens(s).o200k;
const check = (s: string) => { const i = createHost({ security: { profile: 'trusted' } } as never).create({ source: s } as never); i.runtime.setSurface({ width: 900 }); const d = [...i.diagnostics, ...i.runtime.render().diagnostics].filter((x: any) => x.severity !== 'info'); if (d.length) throw new Error(d.map((x: any) => x.code + ': ' + x.message).join('; ') + '\n' + s.slice(0, 300)); };
const DATA = [['Revenue', '$24,580', '+12%'], ['Orders', '1,284', '+3%'], ['Customers', '912', '-1%'], ['Refunds', '$320', '-8%'], ['Sessions', '48.2k', '+5%'], ['Churn', '2.1%', '-0.3%']];
const rows = (k: number) => DATA.slice(0, k);
const theme = (c = '#0ea5e9') => `@theme(brand) {\n  primary: "${c}"\n  @style(stat) {\n    bg: "#ffffff"\n    border: "#e2e8f0"\n    rounded: 12\n    pad: 5\n  }\n}\n@useTheme("brand")\n`;
const inline = (label: string, v: string, t: string, c = '#0ea5e9') => `  @card(pad=5, bg="#ffffff", border="${c}", rounded=12) {\n    @column(gap=1) {\n      @caption("${label}")\n      @heading("${v}", level=2)\n      @caption("${t}")\n    }\n  }\n`;
const styled = (label: string, v: string, t: string) => `  @card(style=stat) {\n    @column(gap=1) {\n      @caption("${label}")\n      @heading("${v}", level=2)\n      @caption("${t}")\n    }\n  }\n`;
const DEF = `@component StatCard(label, value, trend = "") {\n  @card(style=stat) {\n    @column(gap=1) {\n      @caption(label)\n      @heading(value, level=2)\n      @caption(trend)\n    }\n  }\n}\n`;
const call = (label: string, v: string, t: string) => `  @StatCard("${label}", "${v}", "${t}")\n`;
const doc = (mode: string, k: number) => {
  const body = (f: (a: string, b: string, c: string) => string) => `@grid(cols=3, md.cols=2, sm.cols=1, gap=4) {\n${rows(k).map((r) => f(r[0]!, r[1]!, r[2]!)).join('')}}\n`;
  if (mode === 'A-standalone-inline') return { env: '', doc: body((a, b, c) => inline(a, b, c)) };
  if (mode === 'A-standalone-component') return { env: '', doc: theme() + DEF + body(call) };
  if (mode === 'B-shared-theme') return { env: theme(), doc: body(styled) };
  return { env: theme() + DEF, doc: body(call) };   // C: design system (theme + component) provided by the environment
};
const MODES = ['A-standalone-inline', 'A-standalone-component', 'B-shared-theme', 'C-design-system'];
const out: any[] = [];
for (const m of MODES) for (const k of [3, 6]) { const d = doc(m, k); check(d.env + d.doc); out.push({ mode: m, cards: k, docTokens: tok(d.doc), envTokens: tok(d.env) }); }
// amortization: total = env once + N documents (each with 6 cards)
const amort = MODES.map((m) => ({ mode: m, perDoc6: out.find((o) => o.mode === m && o.cards === 6).docTokens, env: out.find((o) => o.mode === m && o.cards === 6).envTokens }))
  .map((x) => ({ ...x, total: Object.fromEntries([1, 2, 5, 10, 25].map((n) => [n, x.env + n * x.perDoc6])) }));
// global change: primary colour #0ea5e9 -> #7c3aed (tokens of the changed lines = patch cost)
const lines = (s: string) => s.split('\n');
const patch = (a: string, b: string) => lines(a).map((l, i) => (l !== lines(b)[i] ? lines(b)[i] : null)).filter(Boolean).join('\n');
const edit = [
  { mode: 'A-standalone-inline', patchTokens: tok(patch(doc(MODES[0]!, 6).doc, inlineDoc('#7c3aed'))), rewriteTokens: tok(doc(MODES[0]!, 6).doc), lines: 6 },
  { mode: 'A-standalone-component / B / C (theme token)', patchTokens: tok(`  primary: "#7c3aed"`), rewriteTokens: tok(theme()), lines: 1 },
];
function inlineDoc(c: string) { return `@grid(cols=3, md.cols=2, sm.cols=1, gap=4) {\n${rows(6).map((r) => inline(r[0]!, r[1]!, r[2]!, c)).join('')}}\n`; }
writeFileSync('docs/phase-2.7.4/reuse-modes.json', JSON.stringify({ note: 'Synthetic but real, compiled documents; tokens = o200k (OpenAI, exact for that family; NOT Claude). Environment tokens are a one-time cost that an AI must also read.', out, amort, edit }, null, 1));
console.table(out); console.table(amort.map((a) => ({ mode: a.mode, env: a.env, perDoc6: a.perDoc6, ...Object.fromEntries(Object.entries(a.total).map(([n, v]) => ['n=' + n, v])) }))); console.table(edit);
