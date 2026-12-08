/**
 * Manual benchmark helper: run a scenario by hand against any chat model (no API, no CLI).
 *   npx tsx benchmarks/ai-harness/manual.ts prompt B02 > prompt.txt          # round-1 prompt (protocol 2, core + auto modules)
 *   npx tsx benchmarks/ai-harness/manual.ts check  B02 answer.txt            # verdict; prints the repair prompt when it is not a success
 * `answer.txt` is the model's raw reply (fenced block or bare document). The repair prompt mirrors runCell (protocol 2).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { briefFor, scenarios, extractDoc, checkNextMD, warningsOf, verdictOf } from './run';
import { verifyRequirements, hiddenTextOf } from './requirements';

const [cmd, id, file] = process.argv.slice(2);
const root = join(import.meta.dirname, '../..');
const s = scenarios().find((x) => x.id === id);
if (!cmd || !s) { console.error('usage: manual.ts prompt|check <B01..B14> [answer.txt]'); process.exit(2); }
const mods = (JSON.parse(readFileSync(join(import.meta.dirname, 'modules.json'), 'utf8')) as Record<string, string[]>)[s.id] ?? [];
const ref = ['docs/ai/v2/core.txt', ...mods.map((m) => `docs/ai/v2/modules/${m}.txt`)].map((f) => readFileSync(join(root, f), 'utf8')).join('\n\n');
const hidden = hiddenTextOf(s.id);
const head = `You write documents in NextMD (.mdx2). Use ONLY the reference below.\n\n${ref}\n\nTASK: ${briefFor(s.id, 2)}`;
const prompt = `${head}\nThe rendered page must contain these texts: ${JSON.stringify(s.requiredText)}.\n${hidden.length ? `Some of these texts (${hidden.map((t) => JSON.stringify(t)).join(', ')}) live in an element that starts hidden (for example a modal) and must be visible once the user opens it.\n` : ''}Answer with ONE fenced code block containing the complete document and nothing else.`;

if (cmd === 'prompt') { process.stdout.write(prompt + '\n'); process.exit(0); }
if (!file) { console.error('check needs the answer file'); process.exit(2); }
const doc = extractDoc(readFileSync(file, 'utf8'));
const required = s.requiredText.filter((t) => !hidden.includes(t));
let chk = checkNextMD(doc, required);
const w = warningsOf(doc);
if (w.length) chk = { ...chk, errors: [...new Set([...chk.errors.map((e) => e.replace(/^([\w-]+): /, 'error:$1: ')), ...w])] };
const clean = chk.ok && w.length === 0;
const rq = verifyRequirements(s.id, doc);
const verdict = verdictOf(clean, rq.unmet);
console.log(`scenario ${s.id} | verdict: ${verdict} | clean: ${clean} | requirements ${rq.met}/${rq.total} | unverifiable (not counted): ${rq.unverifiable.length}`);
for (const e of [...chk.errors, ...chk.missing.map((m) => `missing text "${m}"`)]) console.log(`  - ${e}`);
for (const r of rq.results.filter((x) => !x.ok)) console.log(`  - requirement not met: ${r.text}`);
if (verdict !== 'verified-success') {
  const unmet = rq.results.filter((x) => !x.ok).map((x) => `- ${x.text}`);
  const repair = `${prompt}\n\nYour previous answer:\n\`\`\`\n${doc}\`\`\`\nProblems found: ${[...chk.errors.slice(0, 8), ...chk.missing.map((m) => `missing text "${m}"`)].join(' | ') || 'none reported by the validator'}${unmet.length ? `\nRequirements of the task that the document does not meet yet:\n${unmet.join('\n')}` : ''}\nReturn the corrected complete document in ONE fenced block, keeping everything that already works.`;
  console.log('\n===== REPAIR PROMPT (send this as the next message in a NEW chat) =====\n' + repair);
}
