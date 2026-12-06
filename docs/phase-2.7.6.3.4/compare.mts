/** Phase 2.7.6.3.4 — before/after on every stored AI-generated document (offline; no model, nothing written outside docs/phase-2.7.6.3.4/data/). */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'; import { join } from 'node:path'; import { createHash } from 'node:crypto';
import { createHost } from '@nextmd/host';
import { collectDiagnostics, collectDiagnosticsRaw } from '../../benchmarks/ai-harness/diagnostics';
const walk = (d: string, o: string[] = []): string[] => { for (const e of readdirSync(d)) { const p = join(d, e); if (statSync(p).isDirectory()) walk(p, o); else if (p.endsWith('.json')) o.push(p); } return o; };
const docs = new Map<string, string>(); const add = (f: string, s: string) => { if (!/@\w/.test(s)) return; docs.set(createHash('sha1').update(s).digest('hex'), f + ''); (add as any).m.set(createHash('sha1').update(s).digest('hex'), s); }; (add as any).m = new Map<string, string>();
const jd = (v: unknown, f: string) => { if (Array.isArray(v)) v.forEach((x) => (typeof x === 'string' ? undefined : jd(x, f))); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if ((k === 'doc') && typeof x === 'string') add(f, x); else if (k === 'outputs' && Array.isArray(x)) x.forEach((y) => typeof y === 'string' && add(f, y)); else jd(x, f); } };
for (const f of walk('benchmarks/ai-harness/results')) { try { jd(JSON.parse(readFileSync(f, 'utf8')), f); } catch { /* skip */ } }
const src: Map<string, string> = (add as any).m;
const nonInfo = (l: any[]) => l.filter((d) => d.severity !== 'info');
let n = 0, withDup = 0, rawTotal = 0, mergedTotal = 0, rawErr = 0, mergedErr = 0, cleanChanged = 0, errFlagChanged = 0, hintLost = 0, positionsKept = 0, lostDistinct = 0; const examples: any[] = []; const byCode: Record<string, number> = {};
for (const [h, s] of src) { let inst: any; try { inst = createHost({ security: { profile: 'trusted' } } as never).create({ source: s } as never); inst.runtime.setSurface({ width: 1200 }); } catch { continue; }
  const raw = nonInfo(collectDiagnosticsRaw(inst)), mer = nonInfo(collectDiagnostics(inst)); n++; rawTotal += raw.length; mergedTotal += mer.length;
  const re = raw.filter((d) => d.severity === 'error').length, me = mer.filter((d) => d.severity === 'error').length; rawErr += re; mergedErr += me;
  if ((raw.length === 0) !== (mer.length === 0)) cleanChanged++; if ((re === 0) !== (me === 0)) errFlagChanged++;
  if (raw.length !== mer.length) { withDup++; for (const d of raw) byCode[d.code] = (byCode[d.code] ?? 0) + 1; if (examples.length < 6) examples.push({ doc: s.split('\n').find((l) => l.trim())?.slice(0, 60), before: raw.map((d) => `${d.severity}:${d.code}@${d.span?.start?.line}:${d.span?.start?.col} [${d.phase}] hint=${d.hint ? 'Y' : '-'}`), after: mer.map((d) => `${d.severity}:${d.code}@${d.span?.start?.line}:${d.span?.start?.col} [${d.phase}] hint=${d.hint ? 'Y' : '-'}`) }); }
  // every distinct (code, range) of the raw list survives
  const key = (d: any) => `${d.code}|${d.span?.start?.line}:${d.span?.start?.col}-${d.span?.end?.line}:${d.span?.end?.col}`; const rk = new Set(raw.map(key)), mk = new Set(mer.map(key)); for (const k of rk) if (!mk.has(k)) lostDistinct++;
  // no hint lost: if any raw diagnostic of a (code, range) had a hint, the merged one has it
  for (const k of rk) { const hadHint = raw.some((d) => key(d) === k && d.hint); const has = mer.some((d) => key(d) === k && d.hint); if (hadHint && !has) hintLost++; } }
const out = { documents: n, documentsWithDuplicates: withDup, rawNonInfo: rawTotal, mergedNonInfo: mergedTotal, removed: rawTotal - mergedTotal, rawErrors: rawErr, mergedErrors: mergedErr, firstPassCleanClassificationChanged: cleanChanged, errorFlagChanged: errFlagChanged, distinctCodeRangeLost: lostDistinct, hintsLost: hintLost, duplicatedCodes: byCode, examples };
writeFileSync('docs/phase-2.7.6.3.4/data/compare.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1)); process.exit(0);
