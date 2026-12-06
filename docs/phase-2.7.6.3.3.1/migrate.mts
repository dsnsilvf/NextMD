/** Phase 2.7.6.3.3.1 — can the corpus be migrated automatically WITHOUT changing behaviour? Rewrites every bare word that currently resolves to a LITERAL into a quoted string (valid on the
 *  current runtime and on a "bare = variable" model), renders original and migrated documents on the CURRENT runtime and compares nodes + diagnostics. Also measures tokens for A1/A2.
 *  Read-only on the repo. Output: docs/phase-2.7.6.3.3.1/data/migrate.json */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { parse } from '@nextmd/parser';
import { createHost } from '@nextmd/host';
import { createDefaultRegistry } from '@nextmd/components';
import { findProp, positionalProps, isStyleProp } from '@nextmd/core';
import { GLOBAL_NAMES } from '@nextmd/runtime';
import { countTokens } from '@nextmd/tokens';

const reg = createDefaultRegistry();
const walkFiles = (dir: string, ok: (f: string) => boolean, out: string[] = []): string[] => { for (const e of readdirSync(dir)) { if (e === 'node_modules' || e === '.git') continue; const p = join(dir, e); if (statSync(p).isDirectory()) walkFiles(p, ok, out); else if (ok(p)) out.push(p); } return out; };
const h = (s: string) => createHash('sha1').update(s).digest('hex');
type Doc = { set: string; file: string; src: string }; const docs: Doc[] = []; const seen = new Set<string>();
const add = (set: string, file: string, src: string) => { const k = h(src); if (seen.has(k) || !/@\w/.test(src)) return; seen.add(k); docs.push({ set, file, src }); };
for (const f of walkFiles('.', (p) => p.endsWith('.mdx2'))) add(f.includes('benchmarks/') ? 'benchmarks-mdx2' : 'repo-examples', f, readFileSync(f, 'utf8'));
for (const f of walkFiles('docs', (p) => /\.(md|txt)$/.test(p) && !p.includes('snapshot-before'))) { const t = readFileSync(f, 'utf8'); for (const m of t.matchAll(/```[\w.-]*\n([\s\S]*?)```/g)) add('docs-blocks', f, m[1]!); }
const jdocs = (v: unknown, f: string) => { if (Array.isArray(v)) v.forEach((x) => jdocs(x, f)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if ((k === 'doc' || k === 'outputs' || k === 'output') && typeof x === 'string') add('ai-generated', f, x); else if (k === 'outputs' && Array.isArray(x)) x.forEach((y) => typeof y === 'string' && add('ai-generated', f, y)); else jdocs(x, f); } };
for (const f of walkFiles('benchmarks/ai-harness/results', (p) => p.endsWith('.json'))) { try { jdocs(JSON.parse(readFileSync(f, 'utf8')), f); } catch { /* skip */ } }

type Edit = { line: number; col: number; endCol: number; id: string; kind: 'lit' | 'ref' };
function edits(doc: any): Edit[] {
  const out: Edit[] = []; const scope0 = new Set<string>(); for (const n of doc.children) if (n.type === 'State' || n.type === 'Computed') scope0.add(n.name);
  const visit = (nodes: any[], scope: Set<string>) => { for (const n of nodes) {
    if (n.type === 'Element') { const spec = reg.get(n.name); if (spec) { const pos = positionalProps(spec); let pi = 0;
      for (const a of n.args) { const bp = a.name ? /^([A-Za-z]+)\.(.+)$/.exec(a.name) : null; const an = bp && /^(sm|md|lg)$/.test(bp[1]!) ? bp[2]! : a.name; const prop: any = an ? findProp(spec, an) : pos[pi++]; if (!prop) continue;
        const v = a.value; if (v.type !== 'Identifier' || ['true', 'false', 'null'].includes(v.name) || v.span.start.line !== v.span.end.line) continue;
        const textish = prop.type === 'enum' || prop.type === 'string' || prop.type === 'color' || prop.type === 'url' || (prop.universal && (prop.name === 'style' || isStyleProp(prop.name))); if (!textish) continue;
        const inScope = scope.has(v.name); let lit: boolean;
        if (prop.name === 'variant' && prop.type === 'enum') lit = !inScope;
        else if (prop.type === 'enum') lit = prop.values?.includes(v.name) ? true : !inScope;
        else lit = !inScope && !GLOBAL_NAMES.has(v.name);
        out.push({ line: v.span.start.line, col: v.span.start.col, endCol: v.span.end.col, id: v.name, kind: lit ? 'lit' : 'ref' }); }
      } visit(n.children ?? [], scope); }
    else if (n.type === 'For') visit(n.children, new Set([...scope, n.item, ...(n.index ? [n.index] : [])]));
    else if (n.type === 'If') for (const b of n.branches) visit(b.children, scope);
    else if (n.type === 'Component') visit(n.children, new Set([...scope, ...n.params.map((p: any) => p.name)])); } };
  visit(doc.children, scope0); return out;
}
function apply(src: string, es: Edit[], f: (e: Edit) => string | null): string | null {
  const lines = src.split('\n'); const sorted = [...es].sort((a, b) => b.line - a.line || b.col - a.col);
  for (const e of sorted) { const r = f(e); if (r === null) continue; const L = lines[e.line - 1]; if (L === undefined || L.slice(e.col - 1, e.endCol - 1) !== e.id) return null; lines[e.line - 1] = L.slice(0, e.col - 1) + r + L.slice(e.endCol - 1); }
  return lines.join('\n');
}
const strip = (v: any): any => Array.isArray(v) ? v.map(strip) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'span').map(([k, x]) => [k, strip(x)])) : v;
const strip2 = (v: any): any => Array.isArray(v) ? v.map(strip2) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'span' && k !== 'key').map(([k, x]) => [k, strip2(x)])) : v;
const render = (src: string) => { const i = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); i.runtime.setSurface({ width: 1200 }); const r: any = i.runtime.render();
  const codes = [...i.diagnostics, ...r.diagnostics].map((d: any) => `${d.severity}:${d.code}`).sort(); i.runtime.destroy?.(); return { nodes: JSON.stringify(strip(r.nodes)), nokey: JSON.stringify(strip2(r.nodes)), codes }; };

const res: any = { docs: 0, withLit: 0, withRef: 0, withBoth: 0, identical: 0, nodesDiffer: 0, codesOnlyDiffer: 0, skipped: 0, diffExamples: [], codeDiffs: {}, tokens: {} };
const T: Record<string, { orig: number; a1: number; a2: number }> = {};
for (const d of docs) {
  let r: any; try { r = parse(d.src); } catch { continue; } if (r.diagnostics.some((x: any) => x.severity === 'error') && !r.document.children.length) continue;
  const es = edits(r.document); res.docs++; const lit = es.filter((e) => e.kind === 'lit'), ref = es.filter((e) => e.kind === 'ref');
  if (lit.length) res.withLit++; if (ref.length) res.withRef++; if (lit.length && ref.length) res.withBoth++;
  const a1 = apply(d.src, es, (e) => (e.kind === 'lit' ? JSON.stringify(e.id) : null)); if (a1 === null) { res.skipped++; continue; }
  const a2 = apply(d.src, es, (e) => (e.kind === 'ref' ? '$' + e.id : null)) ?? d.src;   // hypothetical sigil, tokens only
  const t = (T[d.set] ??= { orig: 0, a1: 0, a2: 0 }); t.orig += countTokens(d.src).o200k; t.a1 += countTokens(a1).o200k; t.a2 += countTokens(a2).o200k;
  if (!lit.length) { res.identical++; continue; }
  let A: any, B: any; try { A = render(d.src); B = render(a1); } catch { res.skipped++; continue; }
  if (A.nodes !== B.nodes && A.nokey === B.nokey) { res.keyOnlyDiffer = (res.keyOnlyDiffer ?? 0) + 1; (res.keyOnlyFiles ??= []).push(d.file); }
  if (A.nokey !== B.nokey) { res.nodesDiffer++; if (res.diffExamples.length < 12) { const a = JSON.parse(A.nodes), b = JSON.parse(B.nodes); const dif: string[] = []; const cmp = (x: any, y: any, path: string) => { if (dif.length > 3) return; if (JSON.stringify(x) === JSON.stringify(y)) return; if (x && y && typeof x === 'object' && typeof y === 'object') { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) cmp(x[k], y[k], path + '.' + k); } else dif.push(`${path}: ${JSON.stringify(x)} → ${JSON.stringify(y)}`); }; cmp(a, b, ''); res.diffExamples.push({ file: d.file, set: d.set, dif, edits: lit.map((e) => `${e.line}:${e.id}`).slice(0, 6) }); } }
  if (A.nokey === B.nokey && A.codes.join() !== B.codes.join()) { res.codesOnlyDiffer++; const gone = A.codes.filter((c: string) => !B.codes.includes(c)); const neu = B.codes.filter((c: string) => !A.codes.includes(c)); for (const c of gone) res.codeDiffs['-' + c] = (res.codeDiffs['-' + c] ?? 0) + 1; for (const c of neu) res.codeDiffs['+' + c] = (res.codeDiffs['+' + c] ?? 0) + 1; }
  if (A.nodes === B.nodes && A.codes.join() === B.codes.join()) res.identical++;
}
res.tokens = T; writeFileSync('docs/phase-2.7.6.3.3.1/data/migrate.json', JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1)); process.exit(0);
