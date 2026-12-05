/** Phase 2.7.4.2 — offline measurements (no model): document-level tokens per syntax, whitespace-convention variants, diagnostics tokens, conversion/compile overhead,
 *  engineering-cost counters. Output: docs/phase-2.7.4.2/data/measurements.json. exact = o200k/cl100k (OpenAI encodings, PROXIES for Claude); claudeLegacy = legacy BPE. */
import { readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse, printDocument, printExpr, quote } from '@nextmd/parser';
import { createDefaultRegistry } from '@nextmd/components';
import { createRuntime } from '@nextmd/runtime';
import { countTokens } from '@nextmd/tokens';
import { convert, check, toCanonicalSource, tight, type Syntax } from './index.ts';
import { Adapter } from './adapter.ts';
import { SCENARIOS } from '../../benchmarks/ai-harness/lab/scenarios.ts';
import { PROP_SYMBOLS, COMPONENT_SYMBOLS, COMPACT_FROZEN } from './vocabulary.ts';

const HERE = import.meta.dirname; const FX = join(HERE, 'fixtures');
const docs: Record<string, string> = {}; for (const f of readdirSync(FX).sort()) docs[f.replace('.mdx2', '')] = readFileSync(join(FX, f), 'utf8'); for (const s of SCENARIOS) docs[s.id] = s.reference;
const SY: Syntax[] = ['canonical', 'human', 'compact', 'lean', 'quoted'];
const sum = (xs: { o200k: number; cl100k: number; claudeLegacy: number; chars: number }[]) => ({ o200k: xs.reduce((a, b) => a + b.o200k, 0), cl100k: xs.reduce((a, b) => a + b.cl100k, 0), claudeLegacy: xs.reduce((a, b) => a + b.claudeLegacy, 0), chars: xs.reduce((a, b) => a + b.chars, 0) });
const tok = (t: string) => { const c = countTokens(t); return { o200k: c.o200k, cl100k: c.cl100k, claudeLegacy: c.claudeLegacy, chars: c.chars }; };
void quote; void printDocument;
const perSyntax: Record<string, ReturnType<typeof sum>> = {}, perDoc: Record<string, Record<string, ReturnType<typeof tok>>> = {};
for (const s of SY) { const rows = Object.entries(docs).map(([id, d]) => { const t = convert(d, 'canonical', s).text; (perDoc[id] ??= {})[s] = tok(t); return perDoc[id]![s]!; }); perSyntax[s] = sum(rows); }
const tightRows: Record<string, ReturnType<typeof sum>> = {}; for (const s of SY) tightRows[s + '+tight'] = sum(Object.values(docs).map((d) => tok(tight(convert(d, 'canonical', s).text))));
const rel = (a: number, b: number) => +(100 * (b - a) / a).toFixed(2);
const vs = (x: string, y: string, T: Record<string, ReturnType<typeof sum>>) => ({ o200k: rel(T[x]!.o200k, T[y]!.o200k), cl100k: rel(T[x]!.cl100k, T[y]!.cl100k), claudeLegacy: rel(T[x]!.claudeLegacy, T[y]!.claudeLegacy), chars: rel(T[x]!.chars, T[y]!.chars) });
const all = { ...perSyntax, ...tightRows };
// ---- diagnostics tokens: production message+hint text vs machine-readable profile diagnostic
const bad: [string, Syntax][] = [['@box(backgroud="red", gap="4")', 'human'], ['@col(gap=4, padding="6")', 'compact'], ['@row(justify="between")', 'human'], ['@box(bg="red", background="blue")', 'human'], ['@colum(gap="4")', 'human'], ['@box(width="abc", opacity="9x")', 'human']];
const diagRows = bad.map(([s, syn]) => { const r = check(s, syn); const prod = [...r.production.map((d) => `${d.span.start.line}:${d.span.start.col} ${d.severity} ${d.code} ${d.message}${d.hint ? ' → ' + d.hint : ''}`), ...r.profile.map((d) => `${d.span.start.line}:${d.span.start.col} ${d.severity} ${d.code} ${d.message}`)].join('\n');
  const mach = JSON.stringify(r.profile.map((d) => ({ code: d.code, range: [d.range.start, d.range.end], ...(d.suggestion ? { suggestion: d.suggestion } : {}), ...(d.replacement ? { replacement: d.replacement } : {}) })));
  return { src: s, syntax: syn, humanReadable: tok(prod), machineReadable: tok(mach) }; });
// ---- overhead (wall time, this machine, node, warm)
const REG = createDefaultRegistry(); const big = Object.values(docs).join('\n').replace(/^@state .*$/gm, '').replace(/^@computed .*$/gm, ''); const N = 400;
const time = (f: () => void) => { for (let i = 0; i < 30; i++) f(); const t0 = performance.now(); for (let i = 0; i < N; i++) f(); return +((performance.now() - t0) / N).toFixed(4); };
const f13 = docs['f13-dashboard']!, f13h = convert(f13, 'canonical', 'human').text, f13c = convert(f13, 'canonical', 'compact').text;
const perf = { unit: 'ms per operation, mean of ' + N, doc: 'f13-dashboard', parseOnly_canonical: time(() => { parse(f13, { comments: true }); }),
  parseAndAdapt_human: time(() => { const p = parse(f13h, { comments: true }); new Adapter({ profile: 'human', source: f13h }).run(p.document, 'toCanonical'); }),
  parseAndAdapt_compact: time(() => { const p = parse(f13c, { comments: true }); new Adapter({ profile: 'compact', source: f13c }).run(p.document, 'toCanonical'); }),
  checkFull_canonical: time(() => { check(f13, 'canonical'); }), checkFull_human: time(() => { check(f13h, 'human'); }), checkFull_compact: time(() => { check(f13c, 'compact'); }),
  runtimeCreateAndRender_canonical: time(() => { const r = createRuntime(parse(f13).document, REG); r.setSurface({ width: 1200 }); r.render(); }),
  runtimeCreateAndRender_viaHuman: time(() => { const p = parse(f13h).document; new Adapter({ profile: 'human', source: f13h }).run(p, 'toCanonical'); const r = createRuntime(p, REG); r.setSurface({ width: 1200 }); r.render(); }),
  convert_human_to_compact: time(() => { convert(f13h, 'human', 'compact'); }) }; void big;
// ---- engineering cost counters
const loc = (f: string) => readFileSync(join(HERE, f), 'utf8').split('\n').filter((l) => l.trim() && !l.trim().startsWith('//') && !l.trim().startsWith('*') && !l.trim().startsWith('/*')).length;
const cost = { experimentalFiles: ['vocabulary.ts', 'adapter.ts', 'index.ts', 'cli.ts', 'gen-references.ts', 'tokenizer-study.mts', 'measure.mts'].map((f) => ({ file: 'experiments/authoring-profiles/' + f, nonCommentLines: loc(f) })), symbolMappings: { componentSymbols: COMPONENT_SYMBOLS.length, propertySymbols: PROP_SYMBOLS.length, valueMaps: 1, valueMapEntries: 3, compactFrozenSymbols: COMPACT_FROZEN.size }, productionFilesModified: 0, grammarRulesAdded: 0, parserLinesChanged: 0,
  specialCases: ['own prop spelled like a profile name wins (identity)', 'text.color context rule (own `color` vs universal fg → textColor)', 'canonical-spelling fallback when a symbol name collides with another own prop', 'shadowed universal props (own+universal duplicates) are non-expressible in Compact (15 spec/prop pairs)', 'language forms (slot/fill/use/module/render/main) pass through', 'user components never renamed; typed number/boolean params follow the literal rule', 'enum values inside conditional/?? results mapped; other expression strings untouched', 'canvas `padding` (px) deliberately NOT unified with `padding` (scale)', 'positional args and structured values never quoted'] };
const out = { exactNote: 'o200k/cl100k are exact for OpenAI encodings and PROXIES for Claude; claudeLegacy is legacy', docs: Object.keys(docs).length, perSyntax: all, relativeTo_human: { compact: vs('human', 'compact', all), lean: vs('human', 'lean', all), compactTight: vs('human', 'compact+tight', all), humanTight: vs('human', 'human+tight', all) }, relativeTo_canonical: { human: vs('canonical', 'human', all), compact: vs('canonical', 'compact', all), lean: vs('canonical', 'lean', all), quoted: vs('canonical', 'quoted', all), humanVsQuoted: vs('quoted', 'human', all) }, perDoc, diagRows, perf, cost };
writeFileSync('docs/phase-2.7.4.2/data/measurements.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify({ perSyntax: all, relativeTo_human: out.relativeTo_human, relativeTo_canonical: out.relativeTo_canonical, perf, diag: diagRows.map((d) => [d.syntax, d.humanReadable.o200k, d.machineReadable.o200k]) }, null, 1));
void statSync; void toCanonicalSource;
