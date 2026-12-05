/** Phase 2.7.4.2 — offline tokenizer study for the vocabulary candidates (no model calls). Exact counts for o200k/cl100k (OpenAI encodings: proxies for Claude);
 *  claudeLegacy is a LEGACY Claude-2 BPE and is shown only for continuity. Marginal cost of a name = tokens(@box(gap="4", NAME="6")) − tokens(@box(gap="4")). */
import { writeFileSync } from 'node:fs';
import { countTokens } from '@nextmd/tokens';
const T = (s: string) => countTokens(s);
const pairs: [string, string, string][] = [   // [concept, long/human, short/compact]
  ['component', 'column', 'col'], ['component', 'button', 'btn'], ['component', 'checkbox', 'check'], ['component', 'accordion', 'acc'], ['component', 'heading', 'h'],
  ['prop', 'background', 'bg'], ['prop', 'color', 'fg'], ['prop', 'textColor', 'fg'], ['prop', 'width', 'w'], ['prop', 'height', 'h'], ['prop', 'padding', 'pad'], ['prop', 'padding', 'p'], ['prop', 'margin', 'm'],
  ['prop', 'borderWidth', 'bw'], ['prop', 'borderColor', 'border'], ['prop', 'minWidth', 'minw'], ['prop', 'maxWidth', 'maxw'], ['prop', 'minHeight', 'minh'], ['prop', 'maxHeight', 'maxh'],
  ['prop', 'marginTop', 'mt'], ['prop', 'paddingTop', 'pt'], ['prop', 'paddingLeft', 'pl'], ['prop', 'fontSize', 'fs'], ['prop', 'fontWeight', 'weight'], ['prop', 'textAlign', 'ta'], ['prop', 'borderRadius', 'rounded'],
  ['prop', 'justify', 'justify'], ['prop', 'align', 'align'], ['prop', 'visible', 'visible'], ['prop', 'strokeWidth', 'sw'], ['prop', 'opacity', 'opacity'],
];
const rows: unknown[] = [];
const ctxProp = (n: string) => `@box(gap="4", ${n}="6")`, baseProp = '@box(gap="4")';
const ctxComp = (n: string) => `@${n}(gap="4") {\n  @badge("x")\n}`;
for (const [kind, a, b] of pairs) {
  const f = (n: string) => kind === 'component' ? T(ctxComp(n)) : T(ctxProp(n));
  const base = kind === 'component' ? T(ctxComp(b)) : T(baseProp);   // components: delta relative to the short form (a call has no neutral baseline)
  const A = f(a), B = f(b);
  rows.push({ kind, long: a, short: b, chars: [a.length, b.length], o200k: { long: A.o200k - base.o200k, short: B.o200k - base.o200k }, cl100k: { long: A.cl100k - base.cl100k, short: B.cl100k - base.cl100k }, claudeLegacy: { long: A.claudeLegacy - base.claudeLegacy, short: B.claudeLegacy - base.claudeLegacy } });
}
// values: tokens of the quoted value in context
const vals: [string, string][] = [['space-between', 'between'], ['space-around', 'around'], ['space-evenly', 'evenly']];
const valueRows = vals.map(([a, b]) => { const f = (v: string) => T(`@row(justify="${v}")`); return { long: a, short: b, o200k: [f(a).o200k, f(b).o200k], cl100k: [f(a).cl100k, f(b).cl100k], claudeLegacy: [f(a).claudeLegacy, f(b).claudeLegacy] }; });
// quoting cost: bare vs quoted scalars in realistic headers
const q: [string, string][] = [['@box(gap=4, pad=6, w=300)', '@box(gap="4", pad="6", w="300")'], ['@button("Buy", disabled=true, size=lg)', '@button("Buy", disabled="true", size="lg")'], ['@row(justify=between, items=center)', '@row(justify="between", items="center")'], ['@circle(100, 100, 40, fill="#e11d48", opacity=0.5)', '@circle(100, 100, 40, fill="#e11d48", opacity="0.5")']];
const quoteRows = q.map(([a, b]) => ({ bare: a, quoted: b, o200k: [T(a).o200k, T(b).o200k], cl100k: [T(a).cl100k, T(b).cl100k], claudeLegacy: [T(a).claudeLegacy, T(b).claudeLegacy], chars: [a.length, b.length] }));
writeFileSync('docs/phase-2.7.4.2/data/tokenizer-candidates.json', JSON.stringify({ note: 'marginal tokens of the name inside a realistic header; o200k/cl100k exact for OpenAI encodings (proxy for Claude); claudeLegacy is legacy', rows, valueRows, quoteRows }, null, 1));
const pad = (s: unknown, n = 14) => String(s).padEnd(n);
console.log(pad('long', 14), pad('short', 8), 'chars', ' o200k(long/short)  cl100k  legacy');
for (const r of rows as any[]) console.log(pad(r.long), pad(r.short, 8), pad(r.chars.join('/'), 6), pad(`${r.o200k.long}/${r.o200k.short}`, 18), pad(`${r.cl100k.long}/${r.cl100k.short}`, 8), `${r.claudeLegacy.long}/${r.claudeLegacy.short}`);
console.log('values', JSON.stringify(valueRows.map((v) => [v.long, v.short, v.o200k, v.cl100k])));
console.log('quoting', JSON.stringify(quoteRows.map((v) => [v.chars, v.o200k, v.cl100k, v.claudeLegacy])));

// ---- vocabulary verdicts: the pre-registered rule, applied mechanically to EVERY symbol whose compact name differs from the human one.
// keep ⇔ saves ≥1 token in at least one EXACT tokenizer (o200k, cl100k) AND is not worse in either. claudeLegacy is reported, not gating (legacy, not a current Claude tokenizer).
import { PROP_SYMBOLS, COMPONENT_SYMBOLS } from './vocabulary.ts';
const verdicts: unknown[] = [];
const margin = (n: string) => { const c = T(`@box(gap="4", ${n}="6")`), b = T('@box(gap="4")'); return { o200k: c.o200k - b.o200k, cl100k: c.cl100k - b.cl100k, claudeLegacy: c.claudeLegacy - b.claudeLegacy }; };
for (const s of PROP_SYMBOLS) {
  if (s.human === s.compact) { verdicts.push({ id: s.id, human: s.human, compact: s.compact, keep: false, reason: 'identical names (nothing to abbreviate)' }); continue; }
  const h = margin(s.human), c = margin(s.compact); const save = { o200k: h.o200k - c.o200k, cl100k: h.cl100k - c.cl100k, claudeLegacy: h.claudeLegacy - c.claudeLegacy };
  const keep = (save.o200k >= 1 || save.cl100k >= 1) && save.o200k >= 0 && save.cl100k >= 0;
  verdicts.push({ id: s.id, human: s.human, compact: s.compact, tokens: { human: h, compact: c }, saving: save, keep, reason: keep ? 'saves ≥1 exact token, never worse' : save.o200k < 0 || save.cl100k < 0 ? 'WORSE in an exact tokenizer' : 'no saving in any exact tokenizer' });
}
for (const s of COMPONENT_SYMBOLS) {
  const f = (n: string) => T(`@${n}(gap="4") {\n  @badge("x")\n}`); const h = f(s.human), c = f(s.compact); const save = { o200k: h.o200k - c.o200k, cl100k: h.cl100k - c.cl100k, claudeLegacy: h.claudeLegacy - c.claudeLegacy };
  const keep = (save.o200k >= 1 || save.cl100k >= 1) && save.o200k >= 0 && save.cl100k >= 0;
  verdicts.push({ id: s.id, human: s.human, compact: s.compact, saving: save, keep, reason: keep ? 'saves ≥1 exact token, never worse' : 'no saving in any exact tokenizer' });
}
writeFileSync('docs/phase-2.7.4.2/data/vocabulary-verdicts.json', JSON.stringify(verdicts, null, 1));
console.log('\nVERDICTS'); for (const v of verdicts as any[]) console.log(String(v.keep).padEnd(6), v.id.padEnd(22), v.human.padEnd(14), v.compact.padEnd(8), JSON.stringify(v.saving ?? ''), v.reason);
