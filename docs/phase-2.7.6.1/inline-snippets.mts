/** Phase 2.7.6.1 — prose snippets (backtick spans, outside fenced blocks) that the shipped AI references present as examples: do they pass the SYNTAX phase of the current parser?
 *  Only syntax-phase errors are counted (they do not depend on surrounding state). Read-only. Output: docs/phase-2.7.6.1/data/inline-snippets.json */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHost } from '@nextmd/host';
const files = ['docs/ai/llms.txt', 'docs/ai/guide.txt', 'docs/ai/v2/core.txt', 'docs/ai/v2/complete.txt', ...readdirSync('docs/ai/v2/modules').map((f) => `docs/ai/v2/modules/${f}`)];
const syn = (src: string) => { const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); const d = inst.diagnostics.filter((x: any) => x.severity === 'error' && x.phase === 'syntax').map((x: any) => `${x.code}`); inst.runtime.destroy?.(); return d; };
const out: any[] = []; let total = 0;
for (const f of files) { const t = readFileSync(f, 'utf8').replace(/```[\s\S]*?```/g, ''); for (const m of t.matchAll(/`(@[A-Za-z][^`\n]{6,})`/g)) { const s = m[1]!; const o = (s.match(/\{/g) ?? []).length, c = (s.match(/\}/g) ?? []).length; const p = (s.match(/\(/g) ?? []).length, q = (s.match(/\)/g) ?? []).length; if (o !== c || p !== q) continue; total++; const d = syn(s); if (d.length) out.push({ file: f, snippet: s.slice(0, 120), errors: [...new Set(d)] }); } }
writeFileSync('docs/phase-2.7.6.1/data/inline-snippets.json', JSON.stringify({ generatedBy: 'docs/phase-2.7.6.1/inline-snippets.mts', balancedSnippetsChecked: total, withSyntaxErrors: out }, null, 1));
console.log('checked', total, 'with syntax errors', out.length); for (const o of out) console.log(' ', o.file.replace('docs/ai/', ''), '|', o.snippet, '|', o.errors.join(','));
process.exit(0);
