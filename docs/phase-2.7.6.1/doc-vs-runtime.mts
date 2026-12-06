/** Phase 2.7.6.1 — what the documentation teaches vs what the catalog says vs what the runtime accepts. Read-only: no production file is modified, no model is called.
 *  Output: docs/phase-2.7.6.1/data/doc-vs-runtime.json   Usage: npx tsx docs/phase-2.7.6.1/doc-vs-runtime.mts */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createDefaultRegistry } from '@nextmd/components';
import { findProp, type ComponentSpec } from '@nextmd/core';
import { createHost } from '@nextmd/host';
import { CHART_INAPPLICABLE } from '@nextmd/runtime';

const reg = createDefaultRegistry();
const diag = (source: string, width = 1200) => { const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never); inst.runtime.setSurface({ width });
  const out = [...inst.diagnostics, ...inst.runtime.render().diagnostics].filter((x: any) => x.severity !== 'info').map((x: any) => ({ severity: x.severity as string, code: x.code as string, message: String(x.message).slice(0, 170), hint: x.hint ? String(x.hint).slice(0, 170) : undefined }));
  inst.runtime.destroy?.(); return out; };

// ---------- S1: do the code blocks the docs teach compile on the current runtime? ----------
const files = ['docs/ai/llms.txt', 'docs/ai/catalog.generated.txt', 'docs/ai/guide.txt', 'docs/ai/v2/core.txt', 'docs/ai/v2/complete.txt', ...readdirSync('docs/ai/v2/modules').map((f) => `docs/ai/v2/modules/${f}`), ...readdirSync('docs/phase-2.7.4.2/references').filter((f) => f.endsWith('.txt') && f !== 'tokens.json').map((f) => `docs/phase-2.7.4.2/references/${f}`)];
const s1: any[] = [];
for (const f of files) { if (!existsSync(f)) continue; const t = readFileSync(f, 'utf8'); const blocks = [...t.matchAll(/```[\w.-]*\n([\s\S]*?)```/g)].map((m) => m[1]!);
  const bad = blocks.map((b, i) => ({ i, d: diag(b) })).filter((x) => x.d.length); s1.push({ file: f, blocks: blocks.length, withDiagnostics: bad.length, first: bad.slice(0, 2).map((x) => ({ block: x.i, diags: x.d.slice(0, 3) })) }); }

// ---------- S2: signatures (what the catalog tells the AI) vs the registry ----------
const topSplit = (s: string): string[] => { const out: string[] = []; let d = 0, cur = ''; for (const ch of s) { if ('([{'.includes(ch)) d++; if (')]}'.includes(ch)) d--; if (ch === ',' && d === 0) { out.push(cur.trim()); cur = ''; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; };
const sigRe = /@([A-Za-z][\w.]*)\(((?:[^()]|\([^()]*\))*)\)/g;
const universalNames = new Set(['visible', 'tooltip', 'bg', 'border', 'rounded', 'pad', 'w', 'h', 'opacity']);
function sigCheck(label: string, text: string) {
  const unknown: Record<string, string[]> = {}; let sigs = 0;
  for (const line of text.split('\n')) { const m = /^\s*(?:-\s+)?(?:[A-Za-z]+:\s+)?(@[\w.]+\()/.exec(line); if (!m && !/^- @/.test(line) && !/^[A-Z][A-Za-z ]+: @/.test(line)) continue;
    for (const g of line.matchAll(sigRe)) { const spec = reg.get(g[1]!); if (!spec) continue; sigs++; for (const tok of topSplit(g[2]!)) { const n = /^([A-Za-z][\w.]*)/.exec(tok)?.[1]; if (!n) continue; if (!findProp(spec, n.replace(/^[a-z]+\./, ''))) (unknown[g[1]!] ??= []).push(n); } } }
  return { label, signaturesParsed: sigs, unknownProps: unknown };
}
const FULL: string = (createHost({ security: { profile: 'trusted' } } as never) as any).catalog('full');
const s2 = [sigCheck('host.catalog(full) live', FULL), ...['docs/ai/llms.txt', 'docs/ai/catalog.generated.txt', 'docs/ai/v2/core.txt', 'docs/ai/v2/complete.txt', 'docs/ai/v2/modules/canvas.txt', 'docs/ai/v2/modules/charts.txt', 'docs/phase-2.7.4.2/references/A-current.txt'].map((f) => sigCheck(f, readFileSync(f, 'utf8')))];

// ---------- S3: options advertised in a signature that the kind does not use (CHART_INAPPLICABLE, 2.7.5.1.1) ----------
const adv: Record<string, string[]> = {}; for (const [name, nope] of Object.entries(CHART_INAPPLICABLE)) { const spec = reg.get(name); if (!spec) continue; adv[name] = nope.filter((o) => spec.props.some((p) => p.name === o)); }
const s3 = { advertisedButInapplicable: adv, total: Object.values(adv).reduce((a, b) => a + b.length, 0), inCoreSignatureOfBar: (/@chart\.bar\([^)]*\)/.exec(readFileSync('docs/ai/v2/core.txt', 'utf8'))?.[0] ?? '').match(/\b(markers|curve|legend|stroke)\b/g) };

// ---------- S4: claims (quoted from the docs/catalog) vs behaviour ----------
interface Claim { id: string; source: string; claim: string; probe: string; width?: number }
const claims: Claim[] = [
  { id: 'C1', source: 'host.catalog() / docs/ai/llms.txt line 8 (still present)', claim: 'Any component also takes bg= border= w= h=', probe: '@canvas(100, 100) {\n  @circle(50, 50, 20, bg="#e11d48")\n}' },
  { id: 'C2', source: 'same sentence, border= on a shape', claim: 'border= is taken by "any component"', probe: '@canvas(100, 100) {\n  @rect(10, 10, 40, 40, border="#111")\n}' },
  { id: 'C3', source: 'docs/phase-2.7.4.2/references/A-current.txt:43 (the prompt of the 2.7.4.2 canonical arm)', claim: '`w=`/`h=` are NOT accepted on @canvas/@rect', probe: '@canvas(w=100, h=100) {\n  @rect(w=20, h=10)\n}' },
  { id: 'C4', source: 'core.txt: "Never `cols=1, md.cols=…`" / max-width rule', claim: 'mobile-first ladder is diagnosed', probe: '@grid(cols=1, md.cols=2, lg.cols=4) {\n  @card("1")\n  @card("2")\n}' },
  { id: 'C5', source: 'core.txt: "A hyphen is subtraction: never space-between"', claim: 'space-between is rejected with a pointer to `between`', probe: '@row(justify=space-between) {\n  @badge("a")\n}' },
  { id: 'C6', source: 'core.txt: "Text next to { on the same line is an error"', claim: 'text after { is an error', probe: '@box { hi }' },
  { id: 'C7', source: 'core.txt: String ARGS are not interpolated', claim: '`{{ }}` inside a string arg is diagnosed', probe: '@state n = 1\n@badge("Items: {{ n }}")' },
  { id: 'C8', source: 'core.txt: never `@use` for a local component', claim: '@use of a local component gives a pointer to @Name', probe: '@component Tag(label) {\n  @badge(label)\n}\n@use Tag("a")' },
  { id: 'C9', source: 'core.txt: polygon takes a LIST of pairs', claim: 'string points rejected with the list form', probe: '@canvas(100, 100) {\n  @polygon("10,10 50,10 30,40", fill="#e11")\n}' },
  { id: 'C10', source: 'core.txt: shapes use fill/stroke, not bg/border (same as C1, with a hint)', claim: 'bg on a shape is diagnosed with fill', probe: '@canvas(100, 100) {\n  @rect(0, 0, 10, 10, bg="#e11")\n}' },
  { id: 'C11', source: 'core.txt: `@text` in a flow vs canvas (two vocabularies)', claim: '@text(bold=true) outside a canvas', probe: '@text("hi", bold=true)' },
  { id: 'C12', source: 'core.txt: font= is a family name', claim: 'font="Georgia, serif"', probe: '@text("hi", font="Georgia, serif")' },
  { id: 'C13', source: 'core.txt: declarations ONE PER LINE', claim: '@style(x) { bg: "#fff" } on one line is diagnosed', probe: '@style(x) { bg: "#fff" }\n@box(style=x) {\n  @badge("a")\n}' },
  { id: 'C14', source: 'core.txt: `str.*`/methods list; unlisted methods are errors', claim: 'email.contains("@") → unknown-method with suggestion', probe: '@state e = "a@b"\n@text(e.contains("@") ? "y" : "n")' },
  { id: 'C15', source: 'core.txt: bare words are only names/enums; llms/catalog: "bare words are strings (color=blue)"', claim: 'a bare word as a TEXT argument', probe: '@card(title=Hello) {\n  x\n}' },
  { id: 'C16', source: 'core.txt: `@else` on the closing brace line', claim: '@else on its own line', probe: '@state a = true\n@if a {\n  @badge("a")\n}\n@else {\n  @badge("b")\n}' },
  { id: 'C17', source: 'core.txt: numbers/booleans are written bare', claim: 'quoted numbers (cols="2") are accepted', probe: '@grid(cols="2", gap="3") {\n  @badge("a")\n}' },
  { id: 'C18', source: 'core.txt chart.bar signature lists markers/curve/legend/stroke', claim: '@chart.bar(markers=false, curve=true) changes the chart', probe: '@chart.bar(markers=false, curve=true) {\n  A: 3\n  B: 5\n}' },
  { id: 'C19', source: 'core.txt: @form(submitText=(="Enviar")) in an English reference', claim: 'default submit label', probe: '@form(submit=1) {\n  @input("a")\n}' },
  { id: 'C20', source: 'v2/modules/canvas.txt: flow @text takes fg/weight; canvas @text takes color/size/bold', claim: 'canvas @text(fg=, fs=) alias (2.7.5.1.1) vs doc', probe: '@canvas(100, 50) {\n  @text(10, 10, "a", fg="#e11", fs=12)\n}' },
  { id: 'C21', source: 'core.txt: `@grid(cols=4, md.cols=2, sm.cols=1)` (the rule works at 641..1024px)', claim: 'responsive columns at 800 px', probe: '@grid(cols=4, md.cols=2, sm.cols=1) {\n  @badge("a")\n}', width: 800 },
];
const s4 = claims.map((c) => { let res: any; try { res = diag(c.probe, c.width); } catch (e) { res = [{ severity: 'throw', code: 'throw', message: String(e).slice(0, 100) }]; } return { ...c, diagnostics: res }; });
const src = (id: string) => s4.find((c) => c.id === id)!;
writeFileSync('docs/phase-2.7.6.1/data/doc-vs-runtime.json', JSON.stringify({ generatedBy: 'docs/phase-2.7.6.1/doc-vs-runtime.mts', s1_codeBlocks: s1, s2_signatures: s2, s3_inapplicableAdvertised: s3, s4_claims: s4 }, null, 1));
for (const r of s1) console.log('S1', r.file.padEnd(48), r.blocks, 'blocks', r.withDiagnostics, 'with diagnostics');
for (const r of s2) console.log('S2', r.label.padEnd(48), r.signaturesParsed, 'sigs; unknown:', JSON.stringify(r.unknownProps).slice(0, 300));
console.log('S3 advertised-but-inapplicable options', s3.total, JSON.stringify(s3.inCoreSignatureOfBar));
for (const c of s4) console.log('S4', c.id, c.diagnostics.map((d: any) => `${d.severity}:${d.code}`).join(',') || 'clean', '|', c.claim.slice(0, 60));
process.exit(0);
