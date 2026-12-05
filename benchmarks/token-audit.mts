/** Phase 2.7.4 token audit: documentation layers and example documents, counted with the real @nextmd/tokens module (OpenAI o200k/cl100k exact; claudeLegacy is legacy and NOT valid for current Claude). */
import { readFileSync, readdirSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { countTokens, TOKENIZERS } from '@nextmd/tokens';
const rows: Record<string, unknown>[] = [];
const add = (kind: string, name: string, text: string) => { const c = countTokens(text); rows.push({ kind, name, chars: c.chars, bytes: c.bytes, o200k: c.o200k, cl100k: c.cl100k, claudeLegacy: c.claudeLegacy }); };
for (const f of process.argv.slice(2).filter((a) => !a.startsWith('--'))) if (existsSync(f)) add('doc', f, readFileSync(f, 'utf8'));
const dirs: [string, string][] = [['example', 'examples'], ['scenario', 'benchmarks/expressiveness/scenarios']];
for (const [kind, d] of dirs) if (existsSync(d)) for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isFile() && f.endsWith('.mdx2')) add(kind, p, readFileSync(p, 'utf8')); }
writeFileSync(process.env.OUT ?? 'docs/phase-2.7.4/token-audit.json', JSON.stringify({ tokenizers: TOKENIZERS, officialClaudeTokenizer: 'not available offline: benchmarks/tokens-official.ts needs ANTHROPIC_API_KEY (not run)', rows }, null, 1));
console.table(rows.map((r) => ({ name: r.name, chars: r.chars, o200k: r.o200k, cl100k: r.cl100k })));
