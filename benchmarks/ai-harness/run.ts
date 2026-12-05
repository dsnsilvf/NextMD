/** Offline-verified harness: validates generated NextMD documents mechanically. Never calls a model unless a provider module is passed explicitly. */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

export interface Provider { complete(prompt: string): Promise<{ text: string; inputTokens: number; outputTokens: number }> }
export interface Check { ok: boolean; errors: string[]; missing: string[] }
const ROOT = join(import.meta.dirname, '..', 'expressiveness');

/** Mechanical validation of one NextMD solution against a scenario manifest. */
export function checkNextMD(source: string, requiredText: string[]): Check {
  const host = createHost({ security: { profile: 'trusted' } } as never); const inst = host.create({ source } as never);
  inst.runtime.setSurface({ width: 1200 });
  const diags = [...inst.diagnostics, ...inst.runtime.render().diagnostics].filter((d) => d.severity === 'error');
  const text = renderToStaticMarkup(createElement(NextMDView, { runtime: inst.runtime }));   // what the user would get: rendered text and accessible names
  return { ok: diags.length === 0 && requiredText.every((t) => text.includes(t)), errors: diags.map((d) => `${d.code}: ${d.message}`), missing: requiredText.filter((t) => !text.includes(t)) };
}
/** Reference gaps found by this harness (recorded, not hidden). */
const KNOWN: Record<string, string> = {
  B06: 'the pagination component labels itself in Portuguese ("Paginação"), so the required English text "Page" is absent; default UI strings are not localizable yet.',
  B10: 'Save / Cancel live inside a closed modal: a static render cannot see them (harness limitation: interaction-dependent text needs a browser pass).',
};
export const scenarios = () => readdirSync(join(ROOT, 'scenarios')).filter((d) => /^B\d\d$/.test(d)).map((id) => ({ id, ...JSON.parse(readFileSync(join(ROOT, 'scenarios', id, 'manifest.json'), 'utf8')) as { requiredText: string[]; title: string } }));

/** Pull the document out of a model answer (fenced block if present). */
export const extractDoc = (t: string) => (/```(?:mdx2|markdown|md|text)?\n([\s\S]*?)```/.exec(t)?.[1] ?? t).trim() + '\n';

export interface Cell { scenario: string; sample: number; rounds: number; pass: boolean; firstTryPass: boolean; inputTokens: number; outputTokens: number; ms: number; errors: string[] }
/** One generation + up to `repairs` repair rounds, graded ONLY by the mechanical check. Raw outputs are kept. */
export async function runCell(p: import('./providers').Provider, s: { id: string; title: string; requiredText: string[]; brief: string }, sample: number, repairs: number, ref: string): Promise<Cell & { outputs: string[] }> {
  const t0 = Date.now(); let prompt = `You write documents in NextMD (.mdx2). Use ONLY the reference below.\n\n${ref}\n\nTASK: ${s.brief}\nThe rendered page must contain these texts: ${JSON.stringify(s.requiredText)}.\nAnswer with ONE fenced code block containing the complete document and nothing else.`;
  const outputs: string[] = []; let inT = 0, outT = 0, chk: Check = { ok: false, errors: [], missing: [] }, first = false, rounds = 0;
  for (let r = 0; r <= repairs; r++) {
    const c = await p.complete(prompt); inT += c.inputTokens; outT += c.outputTokens; const doc = extractDoc(c.text); outputs.push(doc); rounds = r + 1;
    chk = checkNextMD(doc, s.requiredText); if (r === 0) first = chk.ok; if (chk.ok) break;
    prompt = `${prompt}\n\nYour previous document:\n\`\`\`mdx2\n${doc}\`\`\`\nValidation problems: ${[...chk.errors.slice(0, 8), ...chk.missing.map((m) => `missing text "${m}"`)].join(' | ')}\nReturn the corrected complete document in ONE fenced block.`;
  }
  return { scenario: s.id, sample, rounds, pass: chk.ok, firstTryPass: first, inputTokens: inT, outputTokens: outT, ms: Date.now() - t0, errors: [...chk.errors.slice(0, 5), ...chk.missing.map((m) => `missing:${m}`)], outputs };
}

if (process.argv[1]?.endsWith('run.ts') && process.argv.includes('--run')) {
  const { writeFileSync, mkdirSync, readFileSync: rf } = await import('node:fs'); const { anthropicApi, claudeCli, openaiApi } = await import('./providers');
  const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
  const model = arg('model', 'claude-sonnet-5-5'), samples = +arg('samples', '3'), repairs = +arg('repairs', '1'), only = arg('scenarios', 'B01,B02,B03,B04').split(','), maxCalls = +arg('max-calls', '40');
  const pv = arg('provider', 'api'); const provider = pv === 'cli' ? claudeCli(model) : pv === 'openai' ? openaiApi(model) : anthropicApi(model);
  const ref = rf(join(import.meta.dirname, '../../docs/ai/llms.txt'), 'utf8'); const out: unknown[] = []; let calls = 0;
  for (const s of scenarios().filter((x) => only.includes(x.id))) {
    const m = JSON.parse(rf(join(ROOT, 'scenarios', s.id, 'manifest.json'), 'utf8')) as { design: { layout: string; theme: string } };
    const brief = `${s.title}. Theme: ${m.design.theme}. Layout: ${m.design.layout}.`;
    for (let i = 0; i < samples; i++) { if (calls + 1 + repairs > maxCalls) break; const c = await runCell(provider, { ...s, brief }, i, repairs, ref); calls += c.rounds; out.push(c); console.log(`${s.id}#${i} pass=${c.pass} firstTry=${c.firstTryPass} rounds=${c.rounds} in=${c.inputTokens} out=${c.outputTokens} ${c.ms}ms ${c.errors.slice(0, 2).join('; ')}`); }
  }
  mkdirSync(join(import.meta.dirname, 'results'), { recursive: true });
  writeFileSync(join(import.meta.dirname, 'results', `run-${Date.now()}.json`), JSON.stringify({ provider: provider.id, model, temperature: provider === undefined ? null : 0, samples, repairs, referenceFile: 'docs/ai/llms.txt', cells: out }, null, 1));
  process.exit(0);
}

if (process.argv[1]?.endsWith('run.ts')) {
  if (!process.argv.includes('--dry-run')) { console.error('Refusing to run without --dry-run: calling a model needs the owner\'s authorization (see README).'); process.exit(2); }
  let bad = 0;
  for (const s of scenarios()) {
    const f = join(ROOT, 'implementations/nextmd', s.id, 'main.mdx2'); if (!existsSync(f)) { console.log(`${s.id} SKIP (no reference)`); continue; }
    const good = checkNextMD(readFileSync(f, 'utf8'), s.requiredText ?? []); const broken = checkNextMD('@card(widht=1\n', s.requiredText ?? []);
    console.log(`${s.id} reference ${good.ok ? 'PASS' : 'FAIL ' + [...good.errors, ...good.missing].slice(0, 3).join('; ')} | broken document ${broken.ok ? 'WRONGLY PASSED' : 'rejected'}`);
    if ((!good.ok && !KNOWN[s.id]) || broken.ok) bad++;
    if (!good.ok && KNOWN[s.id]) console.log(`   known gap: ${KNOWN[s.id]}`);
  }
  process.exit(bad ? 1 : 0);
}
