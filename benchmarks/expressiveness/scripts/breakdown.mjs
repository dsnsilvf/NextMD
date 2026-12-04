// Round-2 cost decomposition for NextMD 2.7 documents (o200k_base tokens). Every number is a DIRECT measurement of a text transformation; no model was run.
//  total        : the document as written
//  theme        : the `@theme(...) { ... }` block + `@useTheme` line  (what a shared theme file would move out of the document: "shared environment", mode B)
//  styleArgs    : tokens attributable to inline appearance arguments (bg= fg= fs= rounded= pad= border= bw= bb= bt= shadow= weight= ta= gap= maxw= w= h= ...), measured by deleting them
//  defaultDesign: total - theme - styleArgs  = what the document costs when it accepts the default look from default components
// Reuse (B10): the `@component Stat` declaration + 3 calls vs the same three cards written out in full.
import { readFileSync, writeFileSync } from 'node:fs'; import { createRequire } from 'node:module';
const o200k = createRequire(new URL('../../../package.json', import.meta.url))('gpt-tokenizer/encoding/o200k_base'); const tok = (s) => o200k.encode(s).length;
const STYLE = /,\s*(?:bg|fg|fs|rounded|pad|border|bw|bb|bt|shadow|weight|ta|gap|maxw|minh|w|h|items|justify|overflow|place|grow)=(?:"[^"]*"|\[[^\]]*\]|[^,)\s]+)/g;
const rows = [];
for (const sc of ['B01', 'B02', 'B03', 'B04', 'B05', 'B06', 'B07', 'B08', 'B09', 'B10']) {
  let src; try { src = readFileSync(`implementations/nextmd/${sc}/main.mdx2`, 'utf8'); } catch { continue; }
  const themeBlock = (src.match(/^@theme[\s\S]*?^}\n/m)?.[0] ?? '') + (src.match(/^@useTheme.*\n/m)?.[0] ?? '');
  const noTheme = src.replace(themeBlock, ''); const noStyle = noTheme.replace(STYLE, '').replace(/\((\s*),/g, '(');
  const total = tok(src), theme = tok(themeBlock), styleArgs = tok(noTheme) - tok(noStyle);
  rows.push({ scenario: sc, total, theme, styleArgs, defaultDesign: total - theme - styleArgs, modeB: total - theme });
}
// reuse: B10 Stat component
const b10 = readFileSync('implementations/nextmd/B10/main.mdx2', 'utf8');
const decl = b10.match(/^@component Stat[\s\S]*?^}\n/m)[0], calls = [...b10.matchAll(/^\s*@Stat\(.*\)$/gm)].map((m) => m[0].trim());
const body = decl.split('\n').slice(1, -2).map((l) => l.replace(/^  /, '')).join('\n');
const expanded = calls.map((c) => { const a = [...c.matchAll(/"([^"]*)"/g)].map((m) => m[1]); return body.replace(/\blabel\b/g, JSON.stringify(a[0])).replace(/\bvalue\b/g, JSON.stringify(a[1])).replace(/\bdelta\b/g, JSON.stringify(a[2])).replace(/\bpts\b/g, JSON.stringify(a[3])); });
const reuse = { componentDecl: tok(decl), calls: calls.length, callTokens: calls.map(tok).reduce((a, b) => a + b, 0), withComponent: tok(decl) + calls.map(tok).reduce((a, b) => a + b, 0), writtenOut: expanded.map(tok).reduce((a, b) => a + b, 0), breakEvenInstances: Math.ceil(tok(decl) / Math.max(1, expanded.map(tok).reduce((a, b) => a + b, 0) / calls.length - calls.map(tok).reduce((a, b) => a + b, 0) / calls.length)) };
const syn = JSON.parse(readFileSync('results/syntax-impact.json', 'utf8')).filter((x) => /benchmark/.test(x.name)).map((x) => ({ name: x.name, tokens26syntax: x.old.o200k, tokens27syntax: x.neu.o200k, syntaxCost: x.neu.o200k - x.old.o200k, pct: +(100 * (x.neu.o200k - x.old.o200k) / x.old.o200k).toFixed(1) }));
writeFileSync('results/breakdown-round2.json', JSON.stringify({ rows, reuse, syntaxOnly: syn }, null, 1));
console.table(rows); console.log('reuse (B10 @component Stat)', reuse); console.table(syn);
