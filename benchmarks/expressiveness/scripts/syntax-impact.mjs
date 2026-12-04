// Token/byte/line impact of the explicit-block syntax: the SAME documents at the Phase 2.6 baseline (git fd261cc / 1e0d649, indentation) vs now ({ }).
import { execSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../../package.json', import.meta.url));
const { encode: o200 } = require('gpt-tokenizer/encoding/o200k_base');
const { encode: cl100 } = require('gpt-tokenizer/encoding/cl100k_base');
const root = execSync('git rev-parse --show-toplevel').toString().trim();
const BASE = 'fd261cc';
const sets = [
  ...['B01', 'B02', 'B03', 'B07', 'B08', 'B09'].map((s) => [`benchmark ${s}`, `benchmarks/expressiveness/implementations/nextmd/${s}/main.mdx2`]),
  ...readdirSync(`${root}/examples`).filter((f) => f.endsWith('.mdx2') && !['errors.mdx2', 'strict-tolerant.mdx2', 'streaming.mdx2'].includes(f)).map((f) => [`example ${f}`, `examples/${f}`]),
];
const rows = [];
for (const [name, path] of sets) {
  let old; try { old = execSync(`git show ${BASE}:${path}`, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch { continue; }
  const neu = readFileSync(`${root}/${path}`, 'utf8');
  const m = (t) => ({ o200k: o200(t).length, cl100k: cl100(t).length, bytes: Buffer.byteLength(t), lines: t.split('\n').length });
  rows.push({ name, old: m(old), neu: m(neu) });
}
const sum = (k, w) => rows.reduce((a, r) => a + r[w][k], 0);
const pct = (a, b) => ((b - a) / a * 100).toFixed(1) + '%';
let md = `# Token impact of explicit blocks (Phase 2.7)\n\nSame documents, indentation syntax (commit ${BASE}) vs explicit \`{ }\` blocks (this branch). Tokenizers: gpt-tokenizer o200k_base and cl100k_base. No model was run; these are counts of the source text.\n\n| document | o200k old → new | cl100k old → new | bytes old → new | lines old → new |\n|---|---|---|---|---|\n`;
for (const r of rows) md += `| ${r.name} | ${r.old.o200k} → ${r.neu.o200k} (${pct(r.old.o200k, r.neu.o200k)}) | ${r.old.cl100k} → ${r.neu.cl100k} (${pct(r.old.cl100k, r.neu.cl100k)}) | ${r.old.bytes} → ${r.neu.bytes} | ${r.old.lines} → ${r.neu.lines} |\n`;
md += `| **TOTAL (${rows.length} documents)** | ${sum('o200k', 'old')} → ${sum('o200k', 'neu')} (${pct(sum('o200k', 'old'), sum('o200k', 'neu'))}) | ${sum('cl100k', 'old')} → ${sum('cl100k', 'neu')} (${pct(sum('cl100k', 'old'), sum('cl100k', 'neu'))}) | ${sum('bytes', 'old')} → ${sum('bytes', 'neu')} | ${sum('lines', 'old')} → ${sum('lines', 'neu')} |\n`;
mkdirSync(`${root}/docs/phase-2.7`, { recursive: true });
writeFileSync(`${root}/docs/phase-2.7/token-impact.md`, md);
writeFileSync(`${root}/benchmarks/expressiveness/results/syntax-impact.json`, JSON.stringify(rows, null, 1));
console.log(md.split('\n').filter((l) => l.startsWith('| benchmark') || l.startsWith('| **')).join('\n'));
