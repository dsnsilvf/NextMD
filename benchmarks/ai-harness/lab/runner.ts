/** Phase 2.7.4.1 — crash-safe, resumable experiment runner. A model is called ONLY when a provider is passed explicitly (see CLI guard below).
 *  Every completed call is persisted immediately (atomic tmp+rename) under results/lab/<runId>/<config>/<scenario>-<sample>/round-<n>.json with:
 *  full prompt, raw response, extracted document, grade (all metrics), usage, wall time, model/provider/config, and — for a repaired cell — the repair prompt.
 *  Re-running with the same runId skips every completed round and resumes incomplete cells; an interruption loses at most the single in-flight call. */
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { extract, grade, type Grade } from './grade.ts';

export interface Provider { id: string; complete(prompt: string): Promise<{ text: string; inputTokens: number; outputTokens: number }> }
export interface Task { id: string; title: string; brief: string; requiredText: string[]; check?: (e: any) => string | null }
export interface Config { name: string; reference: string; env?: string; temperature: number | null; note?: string; /** dual-syntax experiments: the syntax this configuration is written/graded in */ syntax?: string }
export interface Round { round: number; prompt: string; raw: string; doc: string; grade: Grade | ({ legacyClean: boolean } & Record<string, any>); inputTokens: number; outputTokens: number; ms: number; startedAt: string; provider: string; config: string; task: string; sample: number }
const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const atomic = (p: string, data: string) => { writeFileSync(`${p}.tmp`, data); renameSync(`${p}.tmp`, p); };

export const buildPrompt = (ref: string, t: Task) => `You write documents in NextMD (.mdx2). Use ONLY the reference below.\n\n${ref}\n\nTASK: ${t.brief}\nThe rendered page must contain these texts: ${JSON.stringify(t.requiredText)}.\nAnswer with ONE fenced code block containing the complete document and nothing else.`;
export const repairPrompt = (prev: string, doc: string, g: Grade) => `${prev}\n\nYour previous answer:\n\`\`\`\n${doc}\`\`\`\nProblems found: ${[...g.syntaxErrors, ...g.semanticErrors, ...g.warnings].slice(0, 8).map((d) => `${d.code}: ${d.message}`).concat(g.missingAbsentFromSource.concat(g.missingHiddenByState).map((m) => `missing text "${m}"`)).join(' | ')}\nReturn the corrected complete document in ONE fenced block.`;

export interface RunOpts { /** builds the repair prompt of a configuration (default: the 2.7.4 raw-diagnostics prompt) */ repairFn?: (cfg: Config, prev: string, doc: string, g: Grade) => string; /** custom grader (syntax-aware); default = the 2.7.4.1 multi-metric grader */ gradeDoc?: (doc: string, t: Task, cfg: Config, ex: { fences: number; extracted: boolean }) => Round['grade']; /** configurations rotated per (task, sample) instead of config-major order */ interleave?: boolean; /** 'stop' = persist what exists and return when the provider fails N times in a row (default: throw on first failure) */ onError?: 'throw' | 'stop'; maxConsecutiveErrors?: number; root: string; runId: string; provider: Provider; configs: Config[]; tasks: Task[]; samples: number; repairs: number; maxCalls: number; read: (f: string) => string; onCall?: (r: Round) => void }
export async function run(o: RunOpts): Promise<{ calls: number; skipped: number; stopped: boolean; reason?: string }> {
  const base = join(o.root, o.runId); mkdirSync(base, { recursive: true });
  const manifestP = join(base, 'manifest.json');
  const manifest = { runId: o.runId, provider: o.provider.id, configs: o.configs.map((c) => ({ ...c, referenceSha: sha(o.read(c.reference)), referenceChars: o.read(c.reference).length })), samples: o.samples, repairs: o.repairs, maxCalls: o.maxCalls, promptTemplateSha: sha(buildPrompt('<REF>', { id: '', title: '', brief: '<B>', requiredText: [] })), createdAt: new Date().toISOString(),
    caveat: 'temperature is recorded as configured; providers that cannot set it (claude CLI) run at their default and the field is informational only' };
  if (!existsSync(manifestP)) atomic(manifestP, JSON.stringify(manifest, null, 1));
  let calls = 0, skipped = 0, consecutive = 0;
  type Job = { cfg: Config; t: Task; s: number };
  const jobs: Job[] = [];
  if (o.interleave) { for (const [ti, t] of o.tasks.entries()) for (let s = 0; s < o.samples; s++) for (let k = 0; k < o.configs.length; k++) jobs.push({ cfg: o.configs[(k + ti + s) % o.configs.length]!, t, s }); }
  else for (const cfg of o.configs) for (const t of o.tasks) for (let s = 0; s < o.samples; s++) jobs.push({ cfg, t, s });
  for (const { cfg, t, s } of jobs) {
    const dir = join(base, cfg.name, `${t.id}-${s}`); mkdirSync(dir, { recursive: true });
    const ref = o.read(cfg.reference); const env = cfg.env ? o.read(cfg.env) : '';
    let prompt = buildPrompt(ref, t);
    for (let r = 0; r <= o.repairs; r++) {
      const f = join(dir, `round-${r}.json`);
      if (existsSync(f)) { const prev = JSON.parse(readFileSync(f, 'utf8')) as Round; skipped++; if (prev.grade.legacyClean || r >= o.repairs) break; prompt = (o.repairFn ?? ((_c, p, d, g) => repairPrompt(p, d, g)))(cfg, prompt, prev.doc, prev.grade as Grade); continue; }
      if (calls >= o.maxCalls) return { calls, skipped, stopped: true, reason: 'maxCalls' };
      const t0 = Date.now(), startedAt = new Date().toISOString();
      let c; try { c = await o.provider.complete(prompt); consecutive = 0; } catch (e) { if (o.onError !== 'stop') throw e; if (++consecutive >= (o.maxConsecutiveErrors ?? 3)) return { calls, skipped, stopped: true, reason: `provider failed ${consecutive}x: ${(e as Error).message.slice(0, 120)}` }; r--; continue; }
      calls++;
      const ex = extract(c.text); const g = o.gradeDoc ? o.gradeDoc(ex.doc, t, cfg, ex) : grade(ex.doc, t.requiredText, env, ex);
      const round: Round = { round: r, prompt, raw: c.text, doc: ex.doc, grade: g, inputTokens: c.inputTokens, outputTokens: c.outputTokens, ms: Date.now() - t0, startedAt, provider: o.provider.id, config: cfg.name, task: t.id, sample: s };
      atomic(f, JSON.stringify(round, null, 1)); o.onCall?.(round);
      if (g.legacyClean || r >= o.repairs) break; prompt = (o.repairFn ?? ((_c, p, d, gg) => repairPrompt(p, d, gg)))(cfg, prompt, ex.doc, g as Grade);
    }
  }
  return { calls, skipped, stopped: false };
}
/** Summarise a results directory, tolerant of incomplete cells. */
export function summarise(base: string) {
  const out: Record<string, { cells: number; firstTryLegacyClean: number; firstTrySyntaxValid: number; firstTrySemanticValid: number; firstTryNoWarnings: number; firstTryRequirements: number; finalLegacyClean: number }> = {};
  for (const cfg of readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory())) for (const cell of readdirSync(join(base, cfg.name))) {
    const rounds = readdirSync(join(base, cfg.name, cell)).filter((f) => /^round-\d+\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(join(base, cfg.name, cell, f), 'utf8')) as Round); if (!rounds.length) continue;
    const a = (out[cfg.name] ??= { cells: 0, firstTryLegacyClean: 0, firstTrySyntaxValid: 0, firstTrySemanticValid: 0, firstTryNoWarnings: 0, firstTryRequirements: 0, finalLegacyClean: 0 }); const g = rounds[0]!.grade;
    a.cells++; a.firstTryLegacyClean += +g.legacyClean; a.firstTrySyntaxValid += +g.syntaxValid; a.firstTrySemanticValid += +g.semanticValid; a.firstTryNoWarnings += +g.noWarnings; a.firstTryRequirements += +g.requirementsMet; a.finalLegacyClean += +rounds.at(-1)!.grade.legacyClean;
  }
  return out;
}
