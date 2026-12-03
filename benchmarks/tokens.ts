/**
 * Token benchmark with REAL tokenizers (replaces the chars/4 estimate). Run: `npx tsx benchmarks/tokens.ts`
 *
 * Tokenizer families (what each number means):
 *  - o200k_base  — OpenAI GPT-4o / o-series family (gpt-tokenizer package)
 *  - cl100k_base — OpenAI GPT-4 / 3.5 family (gpt-tokenizer package)
 *  - claude-legacy — @anthropic-ai/tokenizer, the tokenizer of the original Claude 1/2 models. The tokenizers of current Claude models
 *    are NOT public, so this is a proxy only; treat it as "a BPE of similar vocabulary size", not as Claude 5 truth.
 * Absolute token counts differ per model; the RATIOS between formats are the stable signal, and they should be re-checked with the
 * tokenizer of the model you actually deploy (e.g. the provider's token-count endpoint).
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, parse as parsePath } from 'node:path';
import { encode as o200k } from 'gpt-tokenizer/encoding/o200k_base';
import { encode as cl100k } from 'gpt-tokenizer/encoding/cl100k_base';
import { countTokens as claudeLegacy } from '@anthropic-ai/tokenizer';
import { createNextMD } from '@nextmd/host';
import { parse } from '@nextmd/parser';

const root = new URL('..', import.meta.url).pathname;
const out: string[] = [];
const log = (s = '') => { out.push(s); console.log(s); };
const T = { o200k: (s: string) => o200k(s).length, cl100k: (s: string) => cl100k(s).length, claude: (s: string) => claudeLegacy(s) };
const row = (s: string) => [T.o200k(s), T.cl100k(s), T.claude(s), Math.ceil(s.length / 4)];

log('# Token benchmark (real tokenizers)'); log();
log('Families: **o200k** = OpenAI GPT-4o family · **cl100k** = OpenAI GPT-4 family · **claude-legacy** = `@anthropic-ai/tokenizer` (Claude 1/2 era; proxy only, current Claude tokenizers are not public) · **chars/4** = the old estimate.'); log();

// 1. documents
log('## 1. The same UI in different formats (benchmarks/samples)'); log();
const samples = join(root, 'benchmarks/samples');
const stems = new Map<string, Map<string, string>>();
for (const lang of readdirSync(samples).filter((d) => statSync(join(samples, d)).isDirectory())) for (const f of readdirSync(join(samples, lang))) {
  const stem = parsePath(f).name; if (!stems.has(stem)) stems.set(stem, new Map()); stems.get(stem)!.set(lang, readFileSync(join(samples, lang, f), 'utf8'));
}
for (const [stem, m] of stems) {
  log(`### ${stem}`); log('| format | chars | o200k | cl100k | claude-legacy | chars/4 | chars/4 error vs o200k |'); log('|---|---:|---:|---:|---:|---:|---:|');
  for (const [lang, src] of m) { const [a, b, c, d] = row(src); log(`| ${lang} | ${src.length} | ${a} | ${b} | ${c} | ${d} | ${(((d! - a!) / a!) * 100).toFixed(0)} % |`); }
  log();
}
log('> mdx/json-tree samples are hand-written approximations (see benchmarks/samples/README.md), and exclude the component library they rely on.'); log();

// 2. all NextMD examples by "document type"
log('## 2. NextMD examples: tokens per document and tokens per rendered component'); log();
log('| example | chars | o200k | cl100k | claude-legacy | components in doc | o200k tokens / component |'); log('|---|---:|---:|---:|---:|---:|---:|');
const exDir = join(root, 'examples');
const count = (src: string) => { let n = 0; const walk = (ns: { type: string; children?: unknown[] }[]) => { for (const x of ns) { if (x.type === 'Element') n++; if (x.children) walk(x.children as never); if (x.type === 'If') for (const b of (x as unknown as { branches: { children: never[] }[] }).branches) walk(b.children); } }; walk(parse(src).document.children as never); return n; };
for (const f of readdirSync(exDir).filter((x) => x.endsWith('.mdx2')).sort()) {
  const src = readFileSync(join(exDir, f), 'utf8'); const [a, b, c] = row(src); const n = count(src);
  log(`| ${f} | ${src.length} | ${a} | ${b} | ${c} | ${n} | ${(a! / Math.max(1, n)).toFixed(1)} |`);
}
log();

// 3. catalogs
log('## 3. Capability catalog (the teaching prompt)'); log();
const nm = createNextMD();
log('| catalog | chars | o200k | cl100k | claude-legacy | chars/4 |'); log('|---|---:|---:|---:|---:|---:|');
for (const p of ['basic', 'interactive', 'full'] as const) { const c = nm.catalog(p); const [a, b, d, e] = row(c); log(`| ${p} (all components) | ${c.length} | ${a} | ${b} | ${d} | ${e} |`); }
const used = (src: string) => { const s = new Set<string>(); const w = (ns: { type: string; name?: string; children?: unknown[] }[]) => { for (const x of ns) { if (x.type === 'Element' && x.name) s.add(x.name); if (x.children) w(x.children as never); if (x.type === 'If') for (const b of (x as unknown as { branches: { children: never[] }[] }).branches) w(b.children); } }; w(parse(src).document.children as never); return [...s]; };
const NEED: Record<string, string> = { 'dashboard (metrics + charts)': 'dashboard.mdx2', 'form (inputs + submit)': 'form-events.mdx2', 'diagram (canvas)': 'diagram.mdx2', 'service orders (interactive app)': 'service-orders.mdx2' };
for (const [name, f] of Object.entries(NEED)) {
  const names = used(readFileSync(join(exDir, f), 'utf8'));
  const c = nm.catalog('full', { components: names }); const [a, b, d, e] = row(c);
  log(`| need-based for ${name} (${names.length} components) | ${c.length} | ${a} | ${b} | ${d} | ${e} |`);
}
log();
log('> A need-based catalog lists full signatures only for the components the host expects (e.g. from the user\'s request or the conversation so far) and the rest by bare name. It saves tokens on every request; it costs the model the signatures of components it was not told about — the validity effect of that trade is NOT measured here (it needs live generations; see docs/performance.md, "Not measured").'); log();

// 4. verbosity of multi-step actions
log('## 4. Verbosity of multi-step actions (current syntax)'); log();
const forms: Record<string, string> = {
  'list of assignments  click=[a = 1, b = 2, c = 3]': '@button("x", click=[a = 1, b = 2, c = 3])',
  'three separate buttons-equivalent (one assignment each)': '@button("x", click=a = 1)\n@button("x", click=b = 2)\n@button("x", click=c = 3)',
  'with list ops  click=items = list.push(items, {n: 1})': '@button("x", click=items = list.push(items, { n: 1 }))',
};
log('| form | o200k | cl100k | claude-legacy |'); log('|---|---:|---:|---:|');
for (const [k, v] of Object.entries(forms)) { const [a, b, c] = row(v); log(`| \`${k}\` | ${a} | ${b} | ${c} |`); }
log(); log('> No new grammar is proposed: the existing list form is already the cheapest of these.'); log();
writeFileSync(join(root, 'benchmarks/results/tokens.md'), out.join('\n') + '\n');
