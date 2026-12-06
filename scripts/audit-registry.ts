/** Phase 2.7.5 / Milestone A — audits EVERY registered component against four layers: registry → validator → runtime → renderer (+ docs).
 *  Output: docs/phase-2.7.5/data/{component-inventory,audit-findings}.json. Deterministic; no model is called.
 *  Usage: npx tsx scripts/audit-registry.ts */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createDefaultRegistry } from '@nextmd/components';
import { STYLE_PROP_LIST, styleProp, UNIVERSAL_PROPS, positionalProps, isStyleProp, type ComponentSpec, type PropSpec } from '@nextmd/core';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { compile } from '@nextmd/runtime';

const reg = createDefaultRegistry();
const OUT = new URL('../docs/phase-2.7.5/data/', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const key = (s: ComponentSpec) => (s.scope ? `${s.scope}:${s.name}` : s.name);
const universalNames = new Set(UNIVERSAL_PROPS.map((p) => p.name));
const eventNames = new Set(reg.all().flatMap((s) => s.props.filter((p) => p.type === 'action').map((p) => p.name)));

// ---- sample values (typed) ----
const styleSample = (name: string, alt: number): string | undefined => {
  const d = styleProp(name); if (!d) return undefined;
  switch (d.type) {
    case 'color': case 'fill': return alt ? '"#0a0"' : '"#e11"';
    case 'spacing': case 'number': case 'int': case 'ratio': return alt ? '3' : '2';
    case 'length': return alt ? '"30%"' : '120';
    case 'bool': return alt ? 'false' : 'true';
    case 'enum': { const v = d.values?.[Math.min(alt, (d.values?.length ?? 1) - 1)]; return v === undefined ? undefined : JSON.stringify(v); }
    case 'radius': return alt ? '"full"' : '"md"';
    case 'shadow': return alt ? '"lg"' : '"md"';
    case 'font': return '"serif"';
    case 'list': return '[1, 2]';
    default: return undefined;
  }
};
const sample = (p: PropSpec, alt = 0): string | undefined => {
  if (p.universal) { const ss = styleSample(p.name, alt); if (ss !== undefined) return ss; if (p.name === 'style' || p.name === 'variant') return undefined; }
  switch (p.type) {
    case 'number': return alt ? '3' : '7';
    case 'boolean': return alt ? 'false' : 'true';
    case 'string': case 'url': return alt ? '"b"' : '"a"';
    case 'color': return alt ? '"#0a0"' : '"#e11"';
    case 'enum': return p.values ? (/^[a-z][\w-]*$/i.test(p.values[Math.min(alt, p.values.length - 1)]!) && !p.values[Math.min(alt, p.values.length - 1)]!.includes('-') ? p.values[Math.min(alt, p.values.length - 1)] : JSON.stringify(p.values[Math.min(alt, p.values.length - 1)])) : undefined;
    case 'array': return '[1, 2]';
    case 'any': return alt ? '2' : '1';
    default: return undefined;   // bind/action are exercised by the language tests
  }
};
const placeholder = (p: PropSpec): string => (p.type === 'number' ? '1' : p.type === 'boolean' ? 'true' : p.type === 'array' ? '[[0,0],[10,10],[0,10]]' : p.type === 'enum' && p.values ? JSON.stringify(p.values[0]) : p.type === 'color' ? '"#111"' : p.type === 'bind' ? 'n' : p.type === 'action' ? 'n += 1' : '"a"');
const source = (s: ComponentSpec, extra: string): string => {
  const req = positionalProps(s).filter((p) => p.required && p.type !== 'action').map(placeholder);
  const args = [...req, ...(extra ? [extra] : [])].join(', ');
  const el = `@${s.name}(${args})${s.body === 'nodes' || s.body === undefined ? '' : ''}`;
  const wrap = s.scope === 'canvas' ? `@canvas(100, 100) {\n${el}\n}` : el;
  const body = s.body === 'pairs' ? '  A: 3\n  B: 5\n' : s.body === 'lines' ? '  one\n  two\n' : s.body === 'rows' ? '  a | b\n  1 | 2\n' : '';
  return `@state n = 0\n${wrap.replace(/\n$/, '')}${s.body === 'pairs' || s.body === 'lines' || s.body === 'rows' ? ' {\n' + body + '}' : ''}\n`;
};
const baseHtml = new Map<string, string>();
const run = (src: string) => {
  let html = '', markup = '', rtd: string[] = [];
  try {
    const inst: any = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); inst.runtime.setSurface({ width: 800 });
    const r = inst.runtime.render(); rtd = r.diagnostics.map((d: any) => `${d.severity}:${d.code}:${d.message}`);
    markup = renderToStaticMarkup(createElement(NextMDView, { runtime: inst.runtime })); html = markup + JSON.stringify(r.nodes, (_k, v) => (typeof v === 'function' ? 'fn' : v));
  } catch (e) { rtd = [`throw:${String(e).slice(0, 80)}`]; }
  const sd = compile(src, reg).diagnostics.map((d) => `${d.severity}:${d.code}:${d.message}`);
  return { sd, rtd, html, markup };
};
const mentions = (diags: string[], prop: string) => diags.filter((d) => d.includes(`"${prop}"`) || d.includes(`'${prop}'`));
const REJECT = /unknown-prop|type-mismatch|invalid-enum|bad-value|invalid-value|expects/;

// ---- inventory ----
type Row = Record<string, unknown>;
const inventory: Row[] = []; const findings: Row[] = [];
const add = (f: Row) => findings.push(f);
const REPRESENTATIVE = ['box', 'row', 'column', 'card', 'button', 'text', 'input', 'image', 'badge', 'chart.bar', 'accordion', 'grid'];

for (const s of reg.all()) {
  const pos = positionalProps(s).map((p) => p.name);
  const own = s.props.filter((p) => !p.universal);
  const uni = s.props.filter((p) => p.universal);
  const shadow = own.filter((p) => universalNames.has(p.name)).map((p) => p.name);
  inventory.push({
    id: key(s), name: s.name, scope: s.scope ?? null, category: s.category, body: s.body ?? 'nodes', requires: s.requires ?? null, feature: s.feature ?? null,
    positional: pos, required: own.filter((p) => p.required).map((p) => p.name),
    properties: own.map((p) => ({ name: p.name, type: p.type, values: p.values ?? null, default: p.default ?? null, required: !!p.required, positional: p.positional !== false, bindsTo: p.bindsTo ?? null, hasDoc: !!p.doc?.trim() })),
    universalSupport: uni.length > 0, universalCount: uni.length, noUniversal: !!s.noUniversal, shadowsUniversal: shadow,
    allowChildren: s.allowChildren ?? null, slots: s.slots ?? null, aliases: s.aliases ?? null, states: s.states ?? null,
    events: own.filter((p) => p.type === 'action').map((p) => p.name), bindings: own.filter((p) => p.type === 'bind').map((p) => p.name),
    hasExample: !!s.example, hasA11y: !!s.a11y, hasDoc: !!s.doc?.trim(),
  });
  if (!s.doc?.trim()) add({ cls: 'Documentation defect', id: key(s), what: 'component has no doc string' });
  if (!s.example) add({ cls: 'Documentation defect', id: key(s), what: 'component has no example', severity: 'low' });
  for (const p of own) {
    if (!p.doc?.trim()) add({ cls: 'Documentation defect', id: key(s), prop: p.name, what: 'property has no doc string', severity: 'low' });
    if (p.type === 'enum' && p.default !== undefined && !(p.values ?? []).includes(String(p.default))) add({ cls: 'Confirmed defect', id: key(s), prop: p.name, what: `default "${String(p.default)}" is not one of its enum values` });
    if (p.required && p.positional === false) add({ cls: 'Ambiguous behavior', id: key(s), prop: p.name, what: 'required property is named-only' });
  }
  for (const n of shadow) add({ cls: 'Semantic inconsistency', id: key(s), prop: n, what: `own property "${n}" shadows the universal property of the same name (own wins; type/semantics may differ)`, own: own.find((p) => p.name === n)!.type, universal: UNIVERSAL_PROPS.find((p) => p.name === n)?.type });
}

// ---- layer probes: validator vs runtime vs renderer ----
let probes = 0;
for (const s of reg.all()) {
  const base = run(source(s, ''));
  baseHtml.set(key(s), base.html);
  const own = s.props.filter((p) => !p.universal && p.type !== 'bind' && p.type !== 'action' && p.name !== 'id' && !positionalProps(s).some((q) => q.name === p.name && q.required));
  const tested: PropSpec[] = [...own, ...(REPRESENTATIVE.includes(s.name) && !s.scope ? s.props.filter((p) => p.universal && !eventNames.has(p.name)) : [])];
  for (const p of tested) {
    const values = p.type === 'enum' ? (p.values ?? []).map((_, i) => i) : [0];
    let observable = false, firstRej: string | undefined;
    for (const i of values) {
      const v = sample(p, i); if (v === undefined) break;
      const named = positionalProps(s).some((q) => q.name === p.name) ? `${p.name}=${v}` : `${p.name}=${v}`;
      const r = run(source(s, named)); probes++;
      const sdm = mentions(r.sd, p.name).filter((d) => REJECT.test(d) && d.startsWith('error')); const rtm = mentions(r.rtd, p.name).filter((d) => /^(error|warning)/.test(d));
      if (sdm.length || rtm.length) { firstRej ??= `value ${v}: ${[...sdm, ...rtm][0]}`; add({ cls: p.type === 'enum' ? 'Confirmed defect' : 'Semantic inconsistency', id: key(s), prop: p.name, layer: sdm.length ? 'validator' : 'runtime', what: `documented ${p.type === 'enum' ? 'enum value' : 'sample value'} ${v} is rejected`, detail: [...sdm, ...rtm][0]!.slice(0, 160) }); }
      else if (r.html !== base.html) observable = true;
    }
    if (!firstRej && !observable && values.length) add({ cls: 'Ambiguous behavior', id: key(s), prop: p.name, what: 'accepted by validator and runtime but changes neither the resolved nodes nor the rendered HTML for any sampled value (dead property, or only effective in a context the probe does not build)', severity: 'review' });
  }
}

// ---- style aliases: runtime accepts them, does the validator? ----
for (const d of STYLE_PROP_LIST) for (const a of d.aliases ?? []) {
  const r = run(`@box(${a}=${d.type === 'color' ? '"#e11"' : d.type === 'number' ? '12' : d.type === 'enum' ? JSON.stringify(d.values?.[0] ?? 'x') : '2'}) {\n@badge("x")\n}`);
  const v = mentions(r.sd, a).some((x) => /unknown-prop/.test(x)), canon = run(`@box(${d.name}=${d.type === 'color' ? '"#e11"' : d.type === 'number' ? '12' : d.type === 'enum' ? JSON.stringify(d.values?.[0] ?? 'x') : '2'}) {\n@badge("x")\n}`);
  add({ cls: v ? 'Dead property or alias' : 'Compatibility concern', id: 'style.' + d.name, alias: a, canonical: d.name, what: v ? `alias "${a}" is declared in STYLE_PROP_LIST and accepted by isStyleProp(), but the validator rejects it (unknown-prop): disagreement between layers` : `alias "${a}" accepted by every layer`, runtimeAccepts: isStyleProp(a), sameHtmlAsCanonical: r.markup === canon.markup });
}

// ---- docs vs registry ----
const docFiles = ['docs/ai/v2/core.txt', 'docs/ai/llms.txt', 'docs/ai/catalog.generated.txt'];
const allProps = new Set(reg.all().flatMap((s) => s.props.map((p) => p.name))); const allNames = new Set(reg.names());
const PFX = new Set(['sm', 'md', 'lg', 'xl', 'hover', 'focus', 'active', 'pressed', 'disabled', 'checked', 'selected', 'expanded', 'invalid', 'loading', 'readonly', 'dragging', 'locked', 'focusVisible']);
for (const f of docFiles) {
  let t = ''; try { t = readFileSync(new URL('../' + f, import.meta.url), 'utf8'); } catch { continue; }
  const unknownComp = new Set<string>(), unknownProp = new Set<string>();
  for (const m of t.matchAll(/(^|[^\w.])@([a-z][\w.]*)\(/g)) { const n = m[2]!; if (!allNames.has(n) && !['component', 'state', 'computed', 'if', 'else', 'for', 'use', 'slot', 'fill', 'style', 'theme', 'animation', 'variant', 'page', 'keyframes'].includes(n) && !/^[A-Z]/.test(n)) unknownComp.add(n); }
  for (const m of t.matchAll(/[(,]\s*(?:(\w+)\.)?([a-z][A-Za-z]*)=/g)) { const [, px, n] = m; if (px && !PFX.has(px)) continue; if (!allProps.has(n!) && !isStyleProp(n!) && !['key', 'if'].includes(n!)) unknownProp.add(n!); }
  for (const n of unknownComp) add({ cls: 'Documentation defect', doc: f, what: `documents @${n}( which is not a registered component` });
  for (const n of unknownProp) add({ cls: 'Documentation defect', doc: f, what: `shows named argument "${n}=" that no component declares (may be a state/parameter in an example: review)`, severity: 'review' });
}

// ---- summary ----
const by = (k: string) => findings.reduce<Record<string, number>>((a, f) => ((a[String(f[k])] = (a[String(f[k])] ?? 0) + 1), a), {});
const summary = {
  components: inventory.length, distinctNames: reg.names().length, categories: reg.categories().length, universalProps: UNIVERSAL_PROPS.length,
  ownPropertyDeclarations: inventory.reduce((n, r) => n + (r.properties as unknown[]).length, 0), distinctOwnPropertyNames: new Set(inventory.flatMap((r) => (r.properties as { name: string }[]).map((p) => p.name))).size,
  componentsWithoutUniversal: inventory.filter((r) => !r.universalSupport).length, shadowPairs: inventory.reduce((n, r) => n + (r.shadowsUniversal as string[]).length, 0), probes, findingsByClass: by('cls'), findingsTotal: findings.length,
};
writeFileSync(OUT + 'component-inventory.json', JSON.stringify({ generatedBy: 'scripts/audit-registry.ts', summary, components: inventory }, null, 1));
writeFileSync(OUT + 'audit-findings.json', JSON.stringify({ summary, findings }, null, 1));
console.log(JSON.stringify(summary, null, 1));
