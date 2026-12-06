/** Phase 2.7.6.3.3.1 — read-only census of how bare words (unquoted identifiers as component arguments) are used and resolved. No production file is touched; no model is called.
 *  Output: docs/phase-2.7.6.3.3.1/data/census.json   Usage: npx tsx docs/phase-2.7.6.3.3.1/scan.mts */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { parse } from '@nextmd/parser';
import { createDefaultRegistry } from '@nextmd/components';
import { findProp, positionalProps, isStyleProp } from '@nextmd/core';
import { GLOBAL_NAMES } from '@nextmd/runtime';
import { countTokens } from '@nextmd/tokens';

const reg = createDefaultRegistry();
const walkFiles = (dir: string, ok: (f: string) => boolean, out: string[] = []): string[] => { for (const e of readdirSync(dir)) { if (e === 'node_modules' || e === '.git') continue; const p = join(dir, e); const s = statSync(p); if (s.isDirectory()) walkFiles(p, ok, out); else if (ok(p)) out.push(p); } return out; };
const h = (s: string) => createHash('sha1').update(s).digest('hex');

// ---------- corpus ----------
type Doc = { set: string; file: string; src: string };
const docs: Doc[] = []; const seen = new Set<string>();
const add = (set: string, file: string, src: string) => { const k = h(src); if (seen.has(k) || !/@\w/.test(src)) return; seen.add(k); docs.push({ set, file, src }); };
for (const f of walkFiles('.', (p) => p.endsWith('.mdx2'))) add(f.includes('benchmarks/') ? 'benchmarks-mdx2' : 'repo-examples', f, readFileSync(f, 'utf8'));
for (const f of walkFiles('docs', (p) => /\.(md|txt)$/.test(p) && !p.includes('snapshot-before'))) { const t = readFileSync(f, 'utf8'); for (const m of t.matchAll(/```[\w.-]*\n([\s\S]*?)```/g)) add('docs-blocks', f, m[1]!); }
const jdocs = (v: unknown, f: string) => { if (Array.isArray(v)) v.forEach((x) => jdocs(x, f)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if ((k === 'doc' || k === 'outputs' || k === 'output') && typeof x === 'string') add('ai-generated', f, x); else if (k === 'outputs' && Array.isArray(x)) x.forEach((y) => typeof y === 'string' && add('ai-generated', f, y)); else jdocs(x, f); } };
for (const f of walkFiles('benchmarks/ai-harness/results', (p) => p.endsWith('.json'))) { try { jdocs(JSON.parse(readFileSync(f, 'utf8')), f); } catch { /* skip */ } }

// ---------- classification ----------
type Cls = 'enum-literal' | 'enum-collision' | 'enum-ref' | 'enum-unknown' | 'variant-ref' | 'variant-builtin' | 'variant-unknown' | 'style-ref' | 'style-bare' | 'text-ref' | 'text-bare' | 'text-global' | 'color-ref' | 'color-bare' | 'url-ref' | 'url-bare' | 'expr-prop';
const tally: Record<string, number> = {}; const bySet: Record<string, Record<string, number>> = {};
const ex: Record<string, string[]> = {};
const comp: Record<string, number> = {}; const quoted: Record<string, Record<string, number>> = {};
let parsed = 0, failed = 0, withBare = 0;
const countQ = (set: string, k: string) => { ((quoted[set] ??= {})[k] ??= 0); quoted[set]![k]!++; };
function classify(set: string, file: string, name: string, prop: any, id: string, scope: Set<string>, text: string) {
  const inScope = scope.has(id); let c: Cls;
  const bare = (k: Cls) => { tally[k] = (tally[k] ?? 0) + 1; ((bySet[set] ??= {})[k] ??= 0); bySet[set]![k]!++; const l = (ex[k] ??= []); if (l.length < 4) l.push(`${file}: ${text}`); (comp[k + '|' + name] = (comp[k + '|' + name] ?? 0) + 1); if (k.startsWith('style') || k.startsWith('color')) { const pk = k + '|prop:' + prop.name; comp[pk] = (comp[pk] ?? 0) + 1; } };
  if (prop.name === 'variant' && prop.type === 'enum') c = inScope ? 'variant-ref' : prop.values?.includes(id) ? 'variant-builtin' : 'variant-unknown';
  else if (prop.type === 'enum') c = prop.values?.includes(id) ? (inScope ? 'enum-collision' : 'enum-literal') : inScope ? 'enum-ref' : 'enum-unknown';
  else if (prop.universal && (prop.name === 'style' || isStyleProp(prop.name))) c = inScope ? 'style-ref' : 'style-bare';
  else if (prop.type === 'string') c = inScope ? 'text-ref' : GLOBAL_NAMES.has(id) ? 'text-global' : 'text-bare';
  else if (prop.type === 'color') c = inScope ? 'color-ref' : 'color-bare';
  else if (prop.type === 'url') c = inScope ? 'url-ref' : 'url-bare';
  else c = 'expr-prop';
  bare(c);
}
function visit(set: string, file: string, nodes: any[], scope: Set<string>) {
  for (const n of nodes) {
    if (n.type === 'Element') {
      const spec = reg.get(n.name);
      if (spec) { const pos = positionalProps(spec); let pi = 0;
        for (const a of n.args) { const bp = a.name ? /^([A-Za-z]+)\.(.+)$/.exec(a.name) : null; const an = bp && /^(sm|md|lg)$/.test(bp[1]!) ? bp[2]! : a.name; const prop = an ? findProp(spec, an) : pos[pi++]; if (!prop) continue;
          const v = a.value; const isTextish = prop.type === 'enum' || prop.type === 'string' || prop.type === 'color' || prop.type === 'url' || (prop.universal && isStyleProp(prop.name));
          if (v.type === 'Identifier' && !['true', 'false', 'null'].includes(v.name)) classify(set, file, n.name, prop, v.name, scope, `@${n.name}(${an ? an + '=' : ''}${v.name})`);
          else if (v.type === 'Literal' && typeof v.value === 'string' && isTextish) countQ(set, prop.type === 'enum' ? 'quoted-enum' : prop.type === 'color' ? 'quoted-color' : prop.universal && isStyleProp(prop.name) ? 'quoted-style' : prop.type === 'url' ? 'quoted-url' : 'quoted-text');
        } }
      visit(set, file, n.children ?? [], scope);
    } else if (n.type === 'For') visit(set, file, n.children, new Set([...scope, n.item, ...(n.index ? [n.index] : [])]));
    else if (n.type === 'If') for (const b of n.branches) visit(set, file, b.children, scope);
    else if (n.type === 'Component') visit(set, file, n.children, new Set([...scope, ...n.params.map((p: any) => p.name)]));
  }
}
const perDoc: any[] = [];
for (const d of docs) {
  let r: any; try { r = parse(d.src); } catch { failed++; continue; }
  if (r.diagnostics.some((x: any) => x.severity === 'error') && !r.document.children.length) { failed++; continue; } parsed++;
  const scope = new Set<string>(); const top = (ns: any[]) => { for (const n of ns) { if (n.type === 'State' || n.type === 'Computed') scope.add(n.name); } }; top(r.document.children);
  const before = Object.values(tally).reduce((a, b) => a + b, 0); visit(d.set, d.file, r.document.children, scope);
  if (Object.values(tally).reduce((a, b) => a + b, 0) > before) withBare++;
  perDoc.push({ set: d.set, file: d.file, tokens: countTokens(d.src).o200k });
}
const sets = Object.fromEntries([...new Set(docs.map((d) => d.set))].map((s) => [s, docs.filter((d) => d.set === s).length]));
writeFileSync('docs/phase-2.7.6.3.3.1/data/census.json', JSON.stringify({ generatedBy: 'docs/phase-2.7.6.3.3.1/scan.mts', corpus: { documents: docs.length, parsed, unparseable: failed, withBareArgs: withBare, sets }, tally, bySet, quoted, byComponent: Object.fromEntries(Object.entries(comp).sort((a, b) => b[1] - a[1]).slice(0, 400)), examples: ex }, null, 1));
console.log(JSON.stringify({ docs: docs.length, parsed, failed, withBare, sets }), '\n', JSON.stringify(tally), '\n', JSON.stringify(bySet), '\n', JSON.stringify(quoted));
process.exit(0);
