/**
 * OFFICIAL token counts for Claude models through Anthropic's `POST /v1/messages/count_tokens` endpoint (the only verifiable tokenizer for current Claude models).
 * NOT run in CI and not run by default: it needs network access, an API key and sends the sample documents to the API.
 *   ANTHROPIC_API_KEY=... NMD_COUNT_MODEL=<model id> npx tsx benchmarks/tokens-official.ts
 * Output: benchmarks/results/tokens-official-<model>.md. Compare with benchmarks/results/tokens.md (OpenAI tokenizers + legacy Claude tokenizer, which are proxies only).
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const key = process.env.ANTHROPIC_API_KEY, model = process.env.NMD_COUNT_MODEL;
if (!key || !model) { console.error('Set ANTHROPIC_API_KEY and NMD_COUNT_MODEL (a current model id). Nothing was sent.'); process.exit(2); }
const dir = join(process.cwd(), 'examples');
const rows: string[] = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith('.mdx2')).sort()) {
  const text = readFileSync(join(dir, f), 'utf8');
  const r = await fetch('https://api.anthropic.com/v1/messages/count_tokens', { method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model, messages: [{ role: 'user', content: text }] }) });
  if (!r.ok) { console.error(f, r.status, (await r.text()).slice(0, 200)); process.exit(1); }
  const { input_tokens } = (await r.json()) as { input_tokens: number };
  rows.push(`| ${f} | ${text.length} | ${input_tokens} |`);
}
writeFileSync(`benchmarks/results/tokens-official-${model}.md`, `# Official token counts (${model}) — ${new Date().toISOString()}\n\n| example | chars | tokens |\n|---|---:|---:|\n${rows.join('\n')}\n`);
console.log(rows.join('\n'));
