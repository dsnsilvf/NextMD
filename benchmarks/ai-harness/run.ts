/** Offline-verified harness: validates generated NextMD documents mechanically. Never calls a model unless a provider module is passed explicitly. */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { collectDiagnostics } from './diagnostics';
import { hiddenTextOf, verifyRequirements } from './requirements';

export interface Provider { complete(prompt: string): Promise<{ text: string; inputTokens: number; outputTokens: number }> }
export interface Check { ok: boolean; errors: string[]; missing: string[] }
const ROOT = join(import.meta.dirname, '..', 'expressiveness');

/** Mechanical validation of one NextMD solution against a scenario manifest. */
export let ENV = '';
export const setEnv = (e: string) => { ENV = e; };
export function checkNextMD(source: string, requiredText: string[]): Check {
  source = ENV ? `${ENV}\n${source}` : source;
  const host = createHost({ security: { profile: 'trusted' } } as never); const inst = host.create({ source } as never);
  inst.runtime.setSurface({ width: 1200 });
  const diags = collectDiagnostics(inst).filter((d) => d.severity === 'error');   // creation + render, deduplicated (2.7.6.3.4)
  const text = renderToStaticMarkup(createElement(NextMDView, { runtime: inst.runtime }));   // what the user would get: rendered text and accessible names
  return { ok: diags.length === 0 && requiredText.every((t) => text.includes(t)), errors: diags.map((d) => `${d.code}: ${d.message}`), missing: requiredText.filter((t) => !text.includes(t)) };
}
/** Reference gaps found by this harness (recorded, not hidden). */
const KNOWN: Record<string, string> = {
  B06: 'the pagination component labels itself in Portuguese ("Paginação"), so the required English text "Page" is absent; default UI strings are not localizable yet.',
  B10: 'Save / Cancel live inside a closed modal: a static render cannot see them (harness limitation: interaction-dependent text needs a browser pass).',
};
export const scenarios = () => readdirSync(join(ROOT, 'scenarios')).filter((d) => /^B\d\d$/.test(d)).map((id) => ({ id, ...JSON.parse(readFileSync(join(ROOT, 'scenarios', id, 'manifest.json'), 'utf8')) as { requiredText: string[]; title: string } }));

/** Mechanical check of a single-file HTML+CSS solution: parses, and every required text is in the visible text. (No diagnostics exist for HTML: strictness is lower than for NextMD.) */
export async function checkHtml(html: string, requiredText: string[]): Promise<Check> {
  const { Window } = await import('happy-dom'); const w = new Window(); w.document.write(html); const text = w.document.body.textContent ?? ''; await w.happyDOM.close();
  const missing = requiredText.filter((t) => !text.includes(t)); return { ok: missing.length === 0 && text.trim().length > 20, errors: [], missing };
}
/** Pull the document out of a model answer (fenced block if present). */
export const extractDoc = (t: string) => (/```(?:mdx2|html|markdown|md|text)?\n([\s\S]*?)```/.exec(t)?.[1] ?? t).trim() + '\n';

/** Evaluation + repair protocol. v1 (frozen, the default) = the historical rounds: a round ends when the document is CLEAN (no error, no warning, required text present); the repair prompt lists only diagnostics.
 *  v2 (2.7.6.4) = a round ends only on SUCCESS: clean AND every verifiable requirement and functional check met; the repair prompt also lists the unmet requirements (their task text, never a reference solution).
 *  Requirements this harness cannot verify are listed in every cell (`unverifiable`) and are NEVER counted as met. First-Pass Clean (`firstTryPass`) keeps its v1 meaning in both protocols. */
export const PROTOCOL_NAMES = { 1: 'bench-protocol-1', 2: 'bench-protocol-2' } as const;
export type ProtocolVersion = 1 | 2;
export type Verdict = 'verified-success' | 'failed-requirements' | 'failed-validation';
export const verdictOf = (clean: boolean, unmet: readonly string[]): Verdict => (!clean ? 'failed-validation' : unmet.length ? 'failed-requirements' : 'verified-success');
/** The task statement given to the model. v1 (historical, frozen): `Title. Theme: <design.theme>. Layout: <design.layout>.` — for B01–B06, whose manifests have no `design.theme`/`design.layout`, that reads
 *  "Theme: undefined. Layout: undefined." and the model never saw the design. v2 renders the WHOLE scenario spec (every `design` entry, responsive behaviour, interactive count, the feature list) from the manifest,
 *  so a requirement derived from the manifest is something the model was actually asked for. No reference solution is included. */
export function briefFor(scenarioId: string, protocol: ProtocolVersion = 1): string {
  const m = JSON.parse(readFileSync(join(ROOT, 'scenarios', scenarioId, 'manifest.json'), 'utf8')) as { title: string; category?: string; design?: Record<string, string>; responsive?: string; interactive?: number; requirements?: string[]; minSvgs?: number };
  if (protocol === 1) return `${m.title}. Theme: ${m.design?.theme}. Layout: ${m.design?.layout}.`;
  const lines = [`${m.title}${m.category ? ` (${m.category})` : ''}.`, 'Design:', ...Object.entries(m.design ?? {}).map(([k, v]) => `- ${k}: ${v}`)];
  if (m.responsive) lines.push(`Responsive behaviour: ${m.responsive}.`);
  if (m.interactive) lines.push(`Interactive elements: at least ${m.interactive}.`);
  if (m.minSvgs) lines.push(`Icons: at least ${m.minSvgs} icon(s) drawn as SVG.`);
  if (m.requirements?.length) lines.push(`The result must demonstrate: ${m.requirements.join('; ')}.`);
  return lines.join('\n');
}
export interface Cell { tech: string; warnings: number; cleanPass: boolean; scenario: string; sample: number; rounds: number; pass: boolean; firstTryPass: boolean; protocol: ProtocolVersion;
  /** v2 only: First-Pass Success (clean + all verifiable requirements and functional checks, round 1) and final Success (same, any round). Absent in v1. */
  firstPassSuccess?: boolean; success?: boolean; successRound?: number;
  /** v2: `verified-success` = clean AND every verifiable requirement met (the unverifiable ones are listed beside it, never counted); `failed-requirements` = clean but a verifiable requirement failed; `failed-validation` = diagnostics or missing text. */
  verdict?: Verdict; firstPassVerdict?: Verdict; inputTokens: number; outputTokens: number; ms: number; errors: string[]; firstErrors?: string[]
  /** Structured requirement verification (2.7.6.3.5). Reporting only: it never changes `pass`, `firstTryPass` or `cleanPass`, so results stay comparable with earlier rounds. */
  requirements?: { total: number; met: number; unmet: string[]; firstTryMet: number; firstTryUnmet: string[]; silentFailure: boolean; firstTrySilentFailure: boolean; functional: { total: number; met: number }; /** verified part only: met / (met + failed); `coverage` = verifiable ÷ (verifiable + unverifiable mandatory requirements) */ status: { failedRequirements: string[]; unverifiedMandatory: string[]; coverage: number }; unverifiable: { id: string; text: string; reason: string }[] } }
/** One generation + up to `repairs` repair rounds, graded ONLY by the mechanical check. Raw outputs are kept. */
export async function runCell(p: import('./providers').Provider, s: { id: string; title: string; requiredText: string[]; brief: string }, sample: number, repairs: number, ref: string, tech: 'nextmd' | 'html' = 'nextmd', opts: { protocol?: ProtocolVersion } = {}): Promise<Cell & { outputs: string[] }> {
  const t0 = Date.now(); const protocol: ProtocolVersion = tech === 'nextmd' ? opts.protocol ?? 1 : 1;
  const head = tech === 'nextmd' ? `You write documents in NextMD (.mdx2). Use ONLY the reference below.\n\n${ref}\n\nTASK: ${s.brief}` : `You write ONE self-contained HTML file (inline <style>, no external resources, no JavaScript frameworks; small inline <script> allowed only if needed for interaction).\n\nTASK: ${s.brief}`;
  let prompt = `${head}\nThe rendered page must contain these texts: ${JSON.stringify(s.requiredText)}.\n${protocol === 2 && hiddenTextOf(s.id).length ? `Some of these texts (${hiddenTextOf(s.id).map((t) => JSON.stringify(t)).join(', ')}) live in an element that starts hidden (for example a modal) and must be visible once the user opens it.\n` : ''}Answer with ONE fenced code block containing the complete ${tech === 'nextmd' ? 'document' : 'HTML file'} and nothing else.`;
  const outputs: string[] = []; let inT = 0, outT = 0, chk: Check = { ok: false, errors: [], missing: [] }, first = false, rounds = 0, warnings = 0, firstErrors: string[] = [], rq0: ReturnType<typeof verifyRequirements> | undefined, rq: ReturnType<typeof verifyRequirements> | undefined, firstClean = false, firstSuccess = false, firstVerdict: Verdict | undefined, verdict: Verdict | undefined, success = false, successRound = 0;
  for (let r = 0; r <= repairs; r++) {
    const c = await p.complete(prompt); inT += c.inputTokens; outT += c.outputTokens; const doc = extractDoc(c.text); outputs.push(doc); rounds = r + 1;
    if (tech === 'nextmd') { chk = checkNextMD(doc, protocol === 2 ? s.requiredText.filter((t) => !hiddenTextOf(s.id).includes(t)) : s.requiredText); const w = warningsOf(doc); warnings = w.length; if (w.length) chk = { ...chk, errors: [...new Set([...chk.errors.map((e) => e.replace(/^([\w-]+): /, 'error:$1: ')), ...w])] }; } else chk = await checkHtml(doc, s.requiredText);
    const clean = chk.ok && warnings === 0; if (tech === 'nextmd') { rq = verifyRequirements(s.id, ENV ? `${ENV}\n${doc}` : doc); if (r === 0) { rq0 = rq; firstClean = clean; } } if (r === 0) { first = clean; firstErrors = [...chk.errors, ...chk.missing.map((m) => `missing:${m}`)]; }
    const ok2 = clean && !!rq && rq.unmet.length === 0; if (protocol === 2) { verdict = verdictOf(clean, rq?.unmet ?? []); if (r === 0) { firstSuccess = ok2; firstVerdict = verdict; } if (ok2) { success = true; successRound = r + 1; } }
    if (protocol === 2 ? ok2 : clean) break;   // STRICT: warnings count as failing a round (v2: so does any unmet requirement)
    if (protocol === 2) {
      const unmet = (rq?.results ?? []).filter((x) => !x.ok).map((x) => `- ${x.text}`);
      prompt = `${prompt}\n\nYour previous answer:\n\`\`\`\n${doc}\`\`\`\nProblems found: ${[...chk.errors.slice(0, 8), ...chk.missing.map((m) => `missing text "${m}"`)].join(' | ') || 'none reported by the validator'}${unmet.length ? `\nRequirements of the task that the document does not meet yet:\n${unmet.join('\n')}` : ''}\nReturn the corrected complete document in ONE fenced block, keeping everything that already works.`; continue;
    }
    prompt = `${prompt}\n\nYour previous answer:\n\`\`\`\n${doc}\`\`\`\nProblems found: ${[...chk.errors.slice(0, 8), ...chk.missing.map((m) => `missing text "${m}"`)].join(' | ')}\nReturn the corrected complete ${tech === 'nextmd' ? 'document' : 'file'} in ONE fenced block.`;
  }
  const pass = chk.ok; return { tech, warnings, cleanPass: pass && warnings === 0, scenario: s.id, sample, rounds, pass, firstTryPass: first, protocol, ...(protocol === 2 ? { firstPassSuccess: firstSuccess, success, successRound, verdict, firstPassVerdict: firstVerdict } : {}), inputTokens: inT, outputTokens: outT, ms: Date.now() - t0, ...(rq && rq0 ? { requirements: { total: rq.total, met: rq.met, unmet: rq.unmet, firstTryMet: rq0.met, firstTryUnmet: rq0.unmet, silentFailure: pass && warnings === 0 && rq.unmet.length > 0, firstTrySilentFailure: firstClean && rq0.unmet.length > 0, functional: rq.functional, status: { failedRequirements: rq.unmet, unverifiedMandatory: rq.unverifiable.map((u) => u.id), coverage: +((rq.total) / (rq.total + rq.unverifiable.length || 1)).toFixed(2) }, unverifiable: rq.unverifiable } } : {}), errors: [...chk.errors.slice(0, 5), ...chk.missing.map((m) => `missing:${m}`)], firstErrors, outputs };
}
/** Non-info diagnostics of a NextMD document (warnings and errors), as strings. */
export function warningsOf(source: string): string[] {
  source = ENV ? `${ENV}\n${source}` : source;
  const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never); inst.runtime.setSurface({ width: 1200 });
  return collectDiagnostics(inst).filter((d) => d.severity !== 'info').map((d) => `${d.severity}:${d.code}: ${d.message}${d.hint ? ` — ${d.hint}` : ''}`);
}

if (process.argv[1]?.endsWith('run.ts') && process.argv.includes('--run')) {
  const { writeFileSync, mkdirSync, readFileSync: rf } = await import('node:fs'); const { anthropicApi, claudeCli, openaiApi, agyCli } = await import('./providers');
  const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
  const model = arg('model', 'claude-sonnet-5-5'), samples = +arg('samples', '3'), repairs = +arg('repairs', '1'), only = arg('scenarios', 'B01,B02,B03,B04').split(','), techs = arg('techs', 'nextmd').split(',') as ('nextmd' | 'html')[], maxCalls = +arg('max-calls', '40'), protocol = (+arg('protocol', '1') === 2 ? 2 : 1) as ProtocolVersion;
  const pv = arg('provider', 'api'); const provider = pv === 'cli' ? claudeCli(model) : pv === 'cli-isolated' ? claudeCli(model, { isolate: true }) : pv === 'agy' ? agyCli(model) : pv === 'openai' ? openaiApi(model) : anthropicApi(model);
  const refFiles = arg('reference', 'docs/ai/llms.txt').split(','), label = arg('label', 'unlabelled'); setEnv(arg('env', '') ? rf(join(import.meta.dirname, '../..', arg('env', '')), 'utf8') : '');
  const modAuto = arg('modules', '') === 'auto'; const modMap = JSON.parse(rf(join(import.meta.dirname, 'modules.json'), 'utf8')) as Record<string, string[]>;
  const refFor = (sid: string) => [...refFiles, ...(modAuto ? (modMap[sid] ?? []).map((m) => `docs/ai/v2/modules/${m}.txt`) : [])].map((f) => rf(join(import.meta.dirname, '../..', f), 'utf8')).join('\n\n');
  const ref = refFiles.map((f) => rf(join(import.meta.dirname, '../..', f), 'utf8')).join('\n\n'); const out: unknown[] = []; let calls = 0;
  for (const s of scenarios().filter((x) => only.includes(x.id))) {
    const brief = briefFor(s.id, protocol);
    for (const tech of techs) for (let i = 0; i < samples; i++) { if (calls + 1 + repairs > maxCalls) break; const c = await runCell(provider, { ...s, brief }, i, repairs, refFor(s.id), tech, { protocol }); calls += c.rounds; out.push(c); console.log(`${tech} ${s.id}#${i} pass=${c.pass} clean=${c.cleanPass} warn=${c.warnings} firstTry=${c.firstTryPass}${protocol === 2 ? ` firstPassSuccess=${c.firstPassSuccess} success=${c.success}` : ''} rounds=${c.rounds} in=${c.inputTokens} out=${c.outputTokens} ${c.ms}ms ${c.errors.slice(0, 2).join('; ')}`); }
  }
  mkdirSync(join(import.meta.dirname, 'results'), { recursive: true });
  writeFileSync(join(import.meta.dirname, 'results', `run-${Date.now()}.json`), JSON.stringify({ protocol: PROTOCOL_NAMES[protocol], provider: provider.id, model, temperature: provider === undefined ? null : 0, samples, repairs, label, referenceFiles: refFiles, referenceChars: ref.length, cells: out }, null, 1));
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
