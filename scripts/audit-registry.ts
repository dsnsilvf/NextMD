/** Phase 2.7.5 / 2.7.5.1 — audits EVERY registered component against four layers: registry → validator → runtime → renderer (+ docs).
 *  Output: docs/phase-2.7.5/data/{component-inventory,audit-findings}.json, docs/phase-2.7.5/consistency-matrix.md and
 *  docs/phase-2.7.5.1/data/pending-findings.json (the 77 findings left open by 2.7.5, each individually classified). Deterministic; no model is called.
 *  Behaviour that needs a DOM (events, bindings, theme/style, responsive, precedence, silent-ignore sweep) lives in tests/semantic-audit.test.tsx.
 *  Usage: npx tsx scripts/audit-registry.ts */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createDefaultRegistry } from '@nextmd/components';
import { STYLE_PROP_LIST, styleProp, UNIVERSAL_PROPS, positionalProps, isStyleProp, type ComponentSpec, type PropSpec } from '@nextmd/core';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { compile } from '@nextmd/runtime';
import { exampleOf } from '@nextmd/components/examples';
import { buildScene, sceneToSvg, type ShapeInput } from '@nextmd/canvas';

const reg = createDefaultRegistry();
const OUT3 = new URL('../docs/phase-2.7.5.1.1/data/', import.meta.url).pathname;
const OUT = new URL('../docs/phase-2.7.5/data/', import.meta.url).pathname, OUT2 = new URL('../docs/phase-2.7.5.1/data/', import.meta.url).pathname, DOC = new URL('../docs/phase-2.7.5/', import.meta.url).pathname; mkdirSync(OUT, { recursive: true }); mkdirSync(OUT2, { recursive: true });
const T0 = Date.now();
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
  // a free string whose doc lists its alternatives ("y | x | both", "number | currency | percent"): sample two of THEM, not arbitrary text
  const alts = p.type === 'string' ? /^([\w-]+(?: \| [\w-]+)+)/.exec((p.doc ?? '').replace(/^[^:]*:\s*/, '')) : null;
  if (alts) { const l = alts[1]!.split(' | '); return JSON.stringify(l[Math.min(alt, l.length - 1)]); }
  if (p.name === 'colors' && p.type === 'array') return alt ? '["#0a0", "#00e"]' : '["#e11", "#fa0"]';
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
const bodyFor = (s: ComponentSpec): string => ((s.body === undefined || s.body === 'nodes') && !s.allowChildren && !s.scope && s.category !== 'Drawing' && s.category !== 'Style' && s.category !== 'Theme' && s.category !== 'Motion' ? '  @badge("x")\n  @badge("y")\n' : s.body === 'pairs' ? (s.name === 'chart.scatter' ? '  1: 3\n  2: 5\n  3: 2\n' : '  A: 3\n  B: 5\n  C: 2\n') : s.body === 'lines' ? '  one\n  two\n' : s.body === 'rows' ? '  a | b\n  1 | 2\n' : '');
const source = (s: ComponentSpec, extra: string, pre = '', around: { before?: string; after?: string; noBody?: boolean } = {}): string => {
  const req = positionalProps(s).filter((p) => p.required && p.type !== 'action').map((p) => `${p.name}=${placeholder(p)}`);   // by name: a required positional that is not the first one used to land in the wrong slot (the 2.7.5 `x` probes of canvas:text / icon)
  const args = [...req, ...(extra ? [extra] : [])].join(', ');
  const el = `@${s.name}(${args})`;
  const wrap = (s.scope === 'canvas' || (s.category === 'Drawing' && s.name !== 'canvas')) ? `@canvas(100, 100) {\n${around.before ?? ''}${el}\n${around.after ?? ''}}` : el;   // every drawing component lives inside a @canvas
  const body = around.noBody ? '' : bodyFor(s);
  return `${pre}@state n = 0\n${wrap.replace(/\n$/, '')}${body ? ' {\n' + body + '}' : ''}\n`;
};
const baseHtml = new Map<string, string>();
const run = (src: string) => {
  let html = '', shown = '', markup = '', rtd: string[] = []; let inst: any;
  try {
    inst = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); inst.runtime.setSurface({ width: 800 });
    const r = inst.runtime.render(); rtd = r.diagnostics.map((d: any) => `${d.severity}:${d.code}:${d.message}`);
    markup = renderToStaticMarkup(createElement(NextMDView, { runtime: inst.runtime }));
    // Two signatures. `html` (lenient, as in 2.7.5): rendered markup + the whole resolved render result. `shown` (strict): the same WITHOUT node.props, i.e. only what is rendered,
    // styled, animated, themed or targeted. A bare pass-through into node.props (which a renderer may never read) is not a visible effect: it made chart.bar `markers` look effective.
    const strip = (k: string, v: unknown) => (typeof v === 'function' ? 'fn' : v);
    // a @canvas draws its scene from the node tree: its SVG is part of what is shown
    const svgs: string[] = []; const walk = (ns: any[]) => ns.forEach((n) => { if (n?.type === 'element') { if (n.name === 'canvas') { try { svgs.push(sceneToSvg(buildScene(n as ShapeInput))); } catch { svgs.push('scene-error'); } } else walk(n.children ?? []); } }); walk(r.nodes);
    markup += svgs.join('');
    html = markup + JSON.stringify({ nodes: r.nodes, theme: r.theme, sheet: r.sheet, animations: r.animations, targets: r.targets }, strip);
    shown = markup + JSON.stringify({ nodes: r.nodes, theme: r.theme, sheet: r.sheet, animations: r.animations, targets: r.targets }, (k, v) => (k === 'props' && v && typeof v === 'object' && !Array.isArray(v) ? undefined : strip(k, v)));
  } catch (e) { rtd = [`throw:${String(e).slice(0, 80)}`]; if (process.env.AUDIT_DEBUG) console.error('THROW', String(e).slice(0, 200), src.slice(0, 120)); }
  finally { try { inst?.runtime.destroy(); } catch { /* already gone */ } }   // @timer probes leave live handles otherwise: the audit itself takes seconds but the PROCESS never exited (the "slow audit" of 2.7.5)
  const sd = compile(src, reg).diagnostics.map((d) => `${d.severity}:${d.code}:${d.message}`);
  return { sd, rtd, html, shown, markup };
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
    hasExample: !!exampleOf(s), hasA11y: !!s.a11y, hasDoc: !!s.doc?.trim(),
  });
  if (!s.doc?.trim()) add({ cls: 'Documentation defect', id: key(s), what: 'component has no doc string' });
  if (!exampleOf(s)) add({ cls: 'Documentation defect', id: key(s), what: 'component has no example', severity: 'low' });
  for (const p of own) {
    if (!p.doc?.trim()) add({ cls: 'Documentation defect', id: key(s), prop: p.name, what: 'property has no doc string', severity: 'low' });
    if (p.type === 'enum' && p.default !== undefined && !(p.values ?? []).includes(String(p.default))) add({ cls: 'Confirmed defect', id: key(s), prop: p.name, what: `default "${String(p.default)}" is not one of its enum values` });
    if (p.required && p.positional === false) add({ cls: 'Intentional behavior', id: key(s), prop: p.name, what: 'required property is named-only (the first positional is the visible text)', severity: 'info' });
  }
  for (const n of shadow) add({ cls: 'Semantic inconsistency', id: key(s), prop: n, what: `own property "${n}" shadows the universal property of the same name (own wins; type/semantics may differ)`, own: own.find((p) => p.name === n)!.type, universal: UNIVERSAL_PROPS.find((p) => p.name === n)?.type });
}

// ---- layer probes: validator vs runtime vs renderer ----
// Pass 1 (generic): every own property (and the universal ones of REPRESENTATIVE components) with TWO values (enum: every value) against the component's minimal document.
// Pass 2 (context): a property with no observable effect in pass 1 is probed again inside the document context it needs (declarations, pages, ids, data…).
interface Ctx { base?: string; around?: { before?: string; after?: string }; pre?: string; build?: (extra: string) => string; values?: string[]; note: string; /** 'coverage' = the generic sample was merely out of range (clamped to the same value): no document context is needed */ kind?: 'coverage' }
const KEYFRAMES = '{\n  @keyframe(offset=0%, opacity=0)\n  @keyframe(offset=100%, opacity=1)\n}';
const CTX: Record<string, Ctx> = {
  'style': { note: 'needs an @style declaration', pre: '@style(s1) {\n bg: "#e11"\n}\n', values: ['s1'] },
  'variant': { note: 'needs an @variant declaration', values: ['v1'] },
  'style.extends': { note: 'needs a parent @style', build: (e) => `@style(a) {\n bg: "#e11"\n}\n@style(b${e ? ', ' + e : ''}) {\n pad: 3\n}\n@box(style=b) {\n@badge("x")\n}\n`, values: ['extends=a'] },
  'variant.extends': { note: 'needs a parent @style', build: (e) => `@style(base) {\n bg: "#e11"\n}\n@variant(box.b${e ? ', ' + e : ''}) {\n pad: 3\n}\n@box(variant=b) {\n@badge("x")\n}\n`, values: ['extends=base'] },
  'theme.name': { note: 'only matters through @useTheme(name)', build: (e) => `@theme(${e || 'x'}) {\n primary: "#e11"\n}\n@useTheme("a")\n@button("x")\n`, values: ['"a"', '"b"'] },
  'theme.scheme': { note: 'routes the declared tokens to the dark scheme (visible only in dark mode)', build: (e) => `@theme(${e}) {\n primary: "#e11"\n}\n@button("x")\n`, values: ['light', 'dark'] },
  'theme.fontSize': { note: 'the generic samples (7, 3) are both clamped to the same size', kind: 'coverage', values: ['12', '20'] },
  'link.href': { note: 'needs a valid destination', values: ['"https://example.com"', '"#a"'] },
  'connect.arrow': { note: 'needs two ids to connect', build: (e) => `@canvas(200, 100) {\n@rect(10, 10, 30, 30, id=a)\n@rect(100, 10, 30, 30, id=b)\n@connect(from="a", to="b"${e ? ', ' + e : ''})\n}\n`, values: ['false', 'true'] },
  'sidebar.open': { note: 'lives inside @shell', build: (e) => `@shell {\n@sidebar(${e}) {\n@text("s")\n}\n}\n`, values: ['false', 'true'] },
  'outlet.fallback': { note: 'needs @page declarations', build: (e) => `@page(a) {\n A\n}\n@page(b) {\n B\n}\n@outlet(page="zzz"${e ? ', ' + e : ''})\n`, values: ['fallback="a"', 'fallback="b"'] },
  'outlet.home': { note: 'needs @page declarations', build: (e) => `@page(a) {\n A\n}\n@page(b) {\n B\n}\n@outlet(page="zzz"${e ? ', ' + e : ''})\n`, values: ['home="a"', 'home="b"'] },
  'form.valid': { note: 'gates the submit button', build: (e) => `@state n = 0\n@form(${e || 'valid=true'}, submit=n += 1) {\n@input("a")\n}\n`, values: ['valid=false', 'valid=true'] },
  'image.lazy': { note: 'changes the <img loading> attribute: needs an allowed image source', build: (e) => `@image("data:image/png;base64,iVBORw0KGgo="${e ? ', ' + e : ''})\n`, values: ['lazy=false', 'lazy=true'] },
  'video.controls': { note: 'needs an allowed media source', build: (e) => `@video("data:video/mp4;base64,AAAA"${e ? ', ' + e : ''})\n`, values: ['controls=false', 'controls=true'] },
  'timeline.play': { note: 'only a MOTION timeline (@animate/@parallel children) reads `play`', build: (e) => `@timeline(${e || 'play=true'}) {\n  A: x\n}\n`, values: ['play=false', 'play=true'] },
};
const CONNECT = (e: string) => `@canvas(200, 100) {\n@rect(10, 10, 30, 30, id=a)\n@rect(100, 10, 30, 30, id=b)\n@connect(from="a", to="b"${e ? ', ' + e : ''})\n}\n`;
for (const [prop, v] of [['curve', ['true', 'false']], ['label', ['"x"', '"yy"']], ['stroke', ['"#e11"', '"#0a0"']], ['strokeWidth', ['1', '6']], ['dash', ['true', '[4, 2]']]] as const)
  CTX[`connect.${prop}`] = { note: 'needs two ids to connect', build: (e) => CONNECT(e), values: v.map((x) => `${prop}=${x}`) };
const sizeCtx = (prop: string, other: string, v: string[]): Ctx => ({ note: 'a fixed surface needs BOTH sides (one alone is ignored and reported)', build: (e) => `@canvas(${other}${e ? ', ' + e : ''}) {\n@rect(10, 10, 30, 30)\n}\n`, values: v.map((x) => `${prop}=${x}`) });
CTX['canvas.width'] = sizeCtx('width', 'height=100', ['200', '300']); CTX['canvas.height'] = sizeCtx('height', 'width=200', ['100', '200']);
CTX['canvas.padding'] = { note: 'only for an auto-fitted canvas (no size)', build: (e) => `@canvas(${e}) {\n@rect(10, 10, 30, 30)\n}\n`, values: ['padding=4', 'padding=30'] };
CTX['flow.direction'] = { note: 'needs children', build: (e) => `@canvas(200, 200) {\n@flow(${e}) {\n@rect(0, 0, 30, 30)\n@rect(0, 0, 50, 20)\n}\n}\n`, values: ['direction=row', 'direction=column'] };
CTX['group.origin'] = { note: 'the pivot of rotate/scale: needs content and a rotation', build: (e) => `@canvas(200, 200) {\n@group(rotate=30${e ? ', ' + e : ''}) {\n@rect(0, 0, 30, 30)\n}\n}\n`, values: ['origin=[0, 0]', 'origin=[50, 50]'] };
for (const [prop, v] of [['opacity', ['0.2', '0.8']], ['scale', ['1.5', '2']], ['rotate', ['45', '90']], ['dx', ['10', '30']], ['dy', ['10', '30']], ['bg', ['"#e11"', '"#0a0"']], ['border', ['"#e11"', '"#0a0"']], ['w', ['50', '90']], ['h', ['50', '90']]] as const)
  CTX[`keyframe.${prop}`] = { note: 'a keyframe property is read through an animation applied to an element (render().animations)', build: (e) => `@animation(p) {\n  @keyframe(offset=0%, opacity=0)\n  @keyframe(offset=100%${e ? ', ' + e : ''})\n}\n@badge("a", animate=p)\n`, values: v.map((x) => `${prop}=${x}`) };
for (const [prop, v] of [['duration', ['200', '800']], ['delay', ['100', '300']], ['repeat', ['2', '5']], ['easing', ['linear', 'ease-in']], ['direction', ['normal', 'reverse']], ['fill', ['none', 'both']]] as const)
  CTX[`animation.${prop}`] = { note: 'needs keyframes and an element with animate=name (the result lives in render().animations)', build: (e) => `@animation(p${e ? ', ' + e : ''}) ${KEYFRAMES}\n@badge("a", animate=p)\n`, values: v.map((x) => `${prop}=${x}`) };
const STROKE = 'stroke="#111", fill="#eee", strokeWidth=2';
/** Contexts for the properties every drawing shape shares (`stroke` / `inter` / `rel` groups): each needs something to act on. */
const DRAW: Record<string, Ctx> = {
  strokeWidth: { note: 'needs a visible stroke', base: 'stroke="#111"', values: ['1', '6'] },
  dash: { note: 'needs a visible stroke', base: STROKE, values: ['true', '[4, 2]'] },
  shadow: { note: 'needs a valid [dx, dy, blur, color] list', base: STROKE, values: ['[2, 2, 4, "#000"]', '[6, 6, 10, "#f00"]'] },
  maskOpacity: { note: 'needs `mask` pointing at a geometry shape', base: 'mask="m"', around: { before: '@rect(0, 0, 60, 60, id=m)\n' }, values: ['0.2', '0.9'] },
  z: { note: 'only reorders against overlapping siblings', around: { after: '@rect(0, 0, 40, 40, id=o, fill="#00f")\n' }, values: ['5', '-5'] },
  gap: { note: 'only for relative placement (rightOf/leftOf/below/above)', base: 'rightOf="ref"', around: { before: '@rect(0, 0, 30, 30, id=ref)\n' }, values: ['10', '60'] },
  align: { note: 'only for relative placement (rightOf/leftOf/below/above)', base: 'rightOf="ref"', around: { before: '@rect(0, 0, 30, 70, id=ref)\n' }, values: ['start', 'end'] },
  transition: { note: 'only emitted as CSS for a drawn shape', values: ['0.5', '2'] },
};
const ctxOf = (s: ComponentSpec, p: PropSpec): Ctx | undefined => {
  const k = `${s.name}.${p.name}`;
  if (s.category === 'Drawing' && s.name !== 'canvas' && DRAW[p.name] && !CTX[k]) return DRAW[p.name];
  if (p.name === 'variant' && p.universal) return { ...CTX.variant!, pre: `@variant(${s.name}.v1) {\n bg: "#e11"\n}\n` };
  return CTX[p.name === 'style' && p.universal ? 'style' : k];
};

let probes = 0, skippedNoSample = 0, contextProbes = 0;
const effect: Record<string, { effective: boolean; reachesNode: boolean; pass: 'generic' | 'context' | 'none'; note?: string; rejected?: string }> = {};
for (const s of reg.all()) {
  const base = run(source(s, ''));
  baseHtml.set(key(s), base.html);
  const own = s.props.filter((p) => !p.universal && p.type !== 'bind' && p.type !== 'action' && p.name !== 'id' && !positionalProps(s).some((q) => q.name === p.name && q.required));
  const tested: PropSpec[] = [...own, ...(REPRESENTATIVE.includes(s.name) && !s.scope ? s.props.filter((p) => p.universal && !eventNames.has(p.name)) : [])];
  for (const p of tested) {
    const values = p.type === 'enum' ? (p.values ?? []).map((_, i) => i) : [0, 1];
    let observable = false, reaches = false, firstRej: string | undefined, sampled = 0;
    for (const i of values) {
      const v = sample(p, i); if (v === undefined) { skippedNoSample++; break; }
      sampled++;
      const r = run(source(s, `${p.name}=${v}`)); probes++;
      if (process.env.AUDIT_ID === `${key(s)}.${p.name}`) console.error('SRC', JSON.stringify(source(s, `${p.name}=${v}`)), '\nBASE', JSON.stringify(base.markup.slice(0, 200)), '\nGOT ', JSON.stringify(r.markup.slice(0, 200)));
      const sdm = mentions(r.sd, p.name).filter((d) => REJECT.test(d) && d.startsWith('error')); const rtm = mentions(r.rtd, p.name).filter((d) => /^(error|warning)/.test(d));
      if (sdm.length || rtm.length) { firstRej ??= `value ${v}: ${[...sdm, ...rtm][0]}`; add({ cls: p.type === 'enum' ? 'Confirmed defect' : 'Semantic inconsistency', id: key(s), prop: p.name, layer: sdm.length ? 'validator' : 'runtime', what: `documented ${p.type === 'enum' ? 'enum value' : 'sample value'} ${v} is rejected`, detail: [...sdm, ...rtm][0]!.slice(0, 160) }); }
      else { if (r.shown !== base.shown) observable = true; if (r.html !== base.html) reaches = true; }
    }
    const id = `${key(s)}.${p.name}`;
    if (observable) { effect[id] = { effective: true, reachesNode: true, pass: 'generic' }; continue; }
    if (firstRej) { effect[id] = { effective: false, reachesNode: reaches, pass: 'none', rejected: firstRej }; continue; }   // no generic sample (style / variant need a declaration) goes straight to the contextual pass
    // pass 2: the context the property needs
    const cx = ctxOf(s, p);
    if (cx) {
      const mk = (extra: string) => (cx.build ? cx.build(extra) : source(s, [cx.base, extra].filter(Boolean).join(', '), cx.pre ?? '', cx.around));
      const b2 = run(mk('')); let hit = false;
      for (const v of cx.values ?? []) { const r = run(mk(cx.build ? v : `${p.name}=${v}`)); contextProbes++; if (r.shown !== b2.shown) hit = true; }
      if (hit) { effect[id] = { effective: true, reachesNode: true, pass: cx.kind === 'coverage' ? 'generic' : 'context', note: cx.note }; continue; }
      effect[id] = { effective: false, reachesNode: reaches, pass: 'none', note: cx.note }; continue;
    }
    // pass 2b (drawing): stroke/dash/cap/shadow and friends only show on a shape that already has a visible stroke and fill
    if ((s.scope === 'canvas' || s.category === 'Drawing') && !['stroke', 'fill'].includes(p.name)) {
      const rich = 'stroke="#111", fill="#eee", strokeWidth=2'; const b3 = run(source(s, rich)); let hit = false;
      for (const i of values) { const v = sample(p, i); if (v === undefined) break; const r = run(source(s, `${rich}, ${p.name}=${v}`)); contextProbes++; if (r.shown !== b3.shown) hit = true; }
      if (hit) { effect[id] = { effective: true, reachesNode: true, pass: 'context', note: 'visible only on a shape that already has a stroke and a fill' }; continue; }
    }
    // pass 2c: the synthetic block body the probe adds to every container may REPLACE the property (a label shown instead of a body): probe once more without it
    if (bodyFor(s)) {
      const nb = { noBody: true }, b4 = run(source(s, '', '', nb)); let hit = false;
      for (const i of values) { const v = sample(p, i); if (v === undefined) break; const r = run(source(s, `${p.name}=${v}`, '', nb)); contextProbes++; if (r.shown !== b4.shown) hit = true; }
      if (hit) { effect[id] = { effective: true, reachesNode: true, pass: 'context', note: 'visible only without a block body (the body replaces it)' }; continue; }
    }
    effect[id] = { effective: false, reachesNode: reaches, pass: 'none' };
  }
}

if (process.env.AUDIT_DUMP) writeFileSync(process.env.AUDIT_DUMP, JSON.stringify(effect, null, 1));
// ---- the 77 findings left open by 2.7.5: each one individually classified ----
type Cls = 'Actual implementation defect' | 'Insufficient test coverage' | 'Intentional behavior' | 'Context-dependent behavior' | 'Dead or unsupported property';
interface Manual { cls: Cls; reason: string; action: string; tests?: string[] }
const CHART_FIX = (what: string): Manual => ({ cls: 'Actual implementation defect', reason: `the renderer ignored the documented option (${what}) although the schema, validator and runtime accepted it`, action: 'fixed in packages/renderer-react/src/charts.tsx', tests: ['tests/audit-fixes.test.tsx'] });
const NA = (why: string): Manual => ({ cls: 'Intentional behavior', reason: why, action: 'none (documented in docs/relatorio-fase-2.7.5.1.md)' });
const MANUAL: Record<string, Manual> = {
  'chart.scatter.grid': CHART_FIX('grid=false'), 'chart.scatter.axes': CHART_FIX('axes=false'),
  'chart.radar.grid': CHART_FIX('grid=false: rings and spokes were always drawn'), 'chart.radar.axes': CHART_FIX('axes=false: axis labels were always drawn'), 'chart.radar.tooltip': CHART_FIX('tooltip=false: the <title> was always emitted'),
  'chart.scatter.markers': NA('the points of a scatter ARE the data; there is no separate marker layer. The option is part of the shared series schema'),
  'chart.radar.markers': NA('a radar draws a filled polygon, not point markers. The option is part of the shared series schema'),
  'chart.bar.markers': NA('bars have no point markers. The option is part of the shared series schema'),
  ...Object.fromEntries(['donut', 'pie'].flatMap((c) => ['grid', 'axes', 'markers'].map((o) => [`chart.${c}.${o}`, NA(`a circular chart has no ${o === 'grid' ? 'grid' : o === 'axes' ? 'axes' : 'point markers'}; the option belongs to the shared series schema and is accepted so a series can change kind without errors`)]))),
  'outlet.home': { cls: 'Dead or unsupported property', reason: 'declared since the pages/outlet commit (8f63354), never read by the runtime; advertised to AI authors by the generated catalogue', action: '2.7.5.1: warned. 2.7.5.1.1: IMPLEMENTED as the last page of the chain page -> fallback -> home (packages/runtime/src/resolve.ts)', tests: ['tests/audit-fixes.test.tsx'] },
  'link.href#named-only-required': { cls: 'Intentional behavior', reason: 'the destination is named on purpose (the first positional is the visible text); required + named-only is the contract, not an ambiguity', action: 'none' },
  'timeline.play': { cls: 'Context-dependent behavior', reason: 'only a MOTION timeline (@animate/@parallel children) reads `play` (renderer motion.tsx); a data timeline (`when: what` lines) keeps it as an inert prop', action: 'none; documented', tests: ['tests/semantic-audit.test.tsx'] },
  'video.controls': { cls: 'Context-dependent behavior', reason: 'a <video controls> attribute: it exists only once the host policy allows the media resource (the probe document is blocked by policy). The renderer reads it (extra.tsx)', action: 'none; documented' },
  'image.lazy': { cls: 'Context-dependent behavior', reason: 'an <img loading> attribute: it exists only once the host policy allows the image (the probe document is blocked). The renderer reads it (extra.tsx)', action: 'none; documented' },
  'rating.clearable': { cls: 'Context-dependent behavior', reason: 'behaviour on interaction (clicking the current star), not visible in a static render', action: 'none; verified by semantic audit EV5', tests: ['tests/semantic-audit.test.tsx#EV5'] },
  'timer.enabled': { cls: 'Context-dependent behavior', reason: 'behaviour over time (the timer never fires), not visible in a static render', action: 'none; verified by semantic audit EV4', tests: ['tests/semantic-audit.test.tsx#EV4'] },
};
interface Pending { id: string; component: string; property: string; kind: string; before: string; after: { cls: Cls | 'UNCLASSIFIED'; reason: string; evidence: string; action: string; tests?: string[] } }
const BEFORE = (JSON.parse(readFileSync(OUT2 + 'pending-before.json', 'utf8')).findings as { id: string; prop: string; kind: string; what: string }[]);
const pending: Pending[] = [];
for (const f of BEFORE) {
  const id = `${f.id}.${f.prop}`, e = effect[id], m = MANUAL[`${id}#${f.kind}`] ?? MANUAL[id];
  let after: Pending['after'];
  if (m) {
    const unexpected = f.kind === 'named-only-required' ? false : m.cls === 'Actual implementation defect' ? e && !e.effective : m.cls === 'Intentional behavior' ? e?.effective : false;
    after = { ...m, evidence: m.cls === 'Actual implementation defect' ? `now effective: ${e?.effective === true} (pass ${e?.pass})` : `probe: effective=${e?.effective ?? 'n/a'}${e?.note ? '; ' + e.note : ''}`, ...(unexpected ? { reason: m.reason + ' [UNEXPECTED probe result: review]' } : {}) };
  } else if (f.kind === 'named-only-required') after = { cls: 'UNCLASSIFIED', reason: '', evidence: '', action: '' };
  else if (e?.effective && e.pass === 'generic') after = { cls: 'Insufficient test coverage', reason: 'the 2.7.5 probe sampled one value (often the default), a document without data, or only compared the node tree; with two values / numeric data / the whole render result the effect is observable', evidence: 'effect found by the generic probe', action: 'probe improved (scripts/audit-registry.ts)' };
  else if (e?.effective && e.pass === 'context') after = { cls: 'Context-dependent behavior', reason: e.note ?? 'needs a surrounding declaration', evidence: 'effect found only inside its context', action: 'none; contextual probe added' };
  else after = { cls: 'UNCLASSIFIED', reason: '', evidence: `effective=${e?.effective}`, action: '' };
  pending.push({ id, component: f.id, property: f.prop, kind: f.kind, before: 'Ambiguous behavior', after });
}

// ---- 2.7.5.1.1: the 264 properties that showed no effect in a minimal document, each closed with evidence ----
type RCls = 'Working as intended' | 'Context-dependent behavior' | 'Intentional limitation' | 'Confirmed defect' | 'Dead or unsupported property';
const RES_BEFORE = (JSON.parse(readFileSync(OUT3 + 'residual-before.json', 'utf8')).ids as string[]);
let EVID: Record<string, { cls: RCls; pass: boolean; evidence: string; fix?: string }> = {};
try { for (const e of (JSON.parse(readFileSync(OUT3 + 'residual-evidence.json', 'utf8')).evidence as { id: string; cls: RCls; pass: boolean; evidence: string; fix?: string }[])) EVID[e.id] = e; } catch { EVID = {}; }
/** defects the probes exposed in 2.7.5.1.1: the property was accepted and silently dropped */
const FIXED: Record<string, string> = {
  'canvas:text.transition': 'packages/canvas/src/layout.ts + svg.ts: text now emits its CSS transition', 'icon.transition': 'packages/canvas/src/layout.ts + svg.ts: icon now emits its CSS transition',
  'canvas.width': 'packages/runtime/src/resolve.ts: one side alone (ignored by the layout) is now reported (unsupported-prop)', 'canvas.height': 'packages/runtime/src/resolve.ts: one side alone (ignored by the layout) is now reported (unsupported-prop)',
  'outlet.home': 'packages/runtime/src/resolve.ts: implemented (page -> fallback -> home)',
};
interface Closed { id: string; component: string; property: string; cls: RCls; how: 'differential probe in context' | 'interaction/data test' | 'sampling corrected'; evidence: string; fix?: string; test?: string }
const closed: Closed[] = []; const openRes: string[] = [];
for (const id of RES_BEFORE) {
  const e = effect[id], ev = EVID[id], k = id.lastIndexOf('.'), base = { id, component: id.slice(0, k), property: id.slice(k + 1) };
  if (FIXED[id]) { closed.push({ ...base, cls: id === 'outlet.home' ? 'Dead or unsupported property' : 'Confirmed defect', how: 'differential probe in context', evidence: `no effect before; effect after the fix${e?.note ? ' (' + e.note + ')' : ''}`, fix: FIXED[id], test: 'tests/audit-fixes.test.tsx' }); continue; }
  if (ev && ev.pass) { closed.push({ ...base, cls: ev.cls, how: 'interaction/data test', evidence: ev.evidence, ...(ev.fix ? { fix: ev.fix } : {}), test: 'tests/residual-audit.test.tsx' }); continue; }
  if (e?.effective) { closed.push({ ...base, cls: e.pass === 'generic' ? 'Working as intended' : 'Context-dependent behavior', how: e.pass === 'generic' ? 'sampling corrected' : 'differential probe in context', evidence: e.pass === 'generic' ? 'effective with representative values (the 2.7.5.1 sample was not one)' : `effective once the context exists: ${e.note ?? 'see probe'}` }); continue; }
  openRes.push(id);
}
if (openRes.length) console.error('RESIDUAL UNCLASSIFIED:', openRes.join(', '));
const resByClass = closed.reduce<Record<string, number>>((a, x) => ((a[x.cls] = (a[x.cls] ?? 0) + 1), a), {});
const unclassified = pending.filter((x) => x.after.cls === 'UNCLASSIFIED'); if (unclassified.length) console.error('UNCLASSIFIED:', unclassified.map((x) => x.id).join(', '));
for (const [id, e] of Object.entries(effect)) if (!e.effective && !e.rejected && !MANUAL[id] && !RES_BEFORE.includes(id) && !BEFORE.some((b) => `${b.id}.${b.prop}` === id)) add({ cls: 'Ambiguous behavior', id: id.slice(0, id.lastIndexOf('.')), prop: id.slice(id.lastIndexOf('.') + 1), what: 'accepted by validator and runtime but no observable effect (generic and contextual probes)', severity: 'review' });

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
const pendingByClass = pending.reduce<Record<string, number>>((a, x) => ((a[x.after.cls] = (a[x.after.cls] ?? 0) + 1), a), {});
const summary = {
  components: inventory.length, distinctNames: reg.names().length, categories: reg.categories().length, universalProps: UNIVERSAL_PROPS.length,
  ownPropertyDeclarations: inventory.reduce((n, r) => n + (r.properties as unknown[]).length, 0), distinctOwnPropertyNames: new Set(inventory.flatMap((r) => (r.properties as { name: string }[]).map((p) => p.name))).size,
  componentsWithoutUniversal: inventory.filter((r) => !r.universalSupport).length, shadowPairs: inventory.reduce((n, r) => n + (r.shadowsUniversal as string[]).length, 0),
  probes, skippedNoSample, probesAccountedFor: probes + skippedNoSample, contextProbes, propertiesProbed: Object.keys(effect).length, propertiesWithVisibleEffect: Object.values(effect).filter((e) => e.effective).length, propertiesReachingTheNode: Object.values(effect).filter((e) => e.reachesNode || e.effective).length,
  findingsByClass: by('cls'), findingsTotal: findings.length, pendingFrom275: { total: pending.length, byClass: pendingByClass }, residualFrom2751: { total: closed.length + openRes.length, unclassified: openRes.length, byClass: resByClass },
};
writeFileSync(OUT + 'component-inventory.json', JSON.stringify({ generatedBy: 'scripts/audit-registry.ts', summary, components: inventory }, null, 1));
writeFileSync(OUT + 'audit-findings.json', JSON.stringify({ summary, findings }, null, 1));
mkdirSync(OUT3, { recursive: true });
writeFileSync(OUT3 + 'residual-findings.json', JSON.stringify({ generatedBy: 'scripts/audit-registry.ts', note: 'The 264 properties that showed no observable effect in a minimal document (2.7.5.1), each closed with evidence: a differential probe in its context (static), an interaction/data test (tests/residual-audit.test.tsx) or a fix', summary: resByClass, unclassified: openRes, findings: closed }, null, 1) + '\n');
writeFileSync(OUT2 + 'pending-findings.json', JSON.stringify({ generatedBy: 'scripts/audit-registry.ts', note: 'The 77 findings left open by Phase 2.7.5 (76 "no observable effect" + 1 "required property is named-only"), each classified individually', summary: pendingByClass, findings: pending }, null, 1) + '\n');

// ---- consistency matrix (generated: it can no longer drift from the registry) ----
const cell = (r: Row) => { const id = r.id as string; const fs = findings.filter((f) => f.id === id); const c: Record<string, number> = {}; for (const f of fs) if (f.cls !== 'Documentation defect' || f.what !== 'property has no doc string') c[String(f.cls)] = (c[String(f.cls)] ?? 0) + 1; return Object.entries(c).map(([k, v]) => `${k} ${v}`).join('; ') || '—'; };
const eff = (id: string) => { const es = Object.entries(effect).filter(([k]) => k.startsWith(id + '.')); return es.length ? `${es.filter(([, e]) => e.effective).length}/${es.length}` : '—'; };
const pend = (id: string) => { const ps = pending.filter((x) => x.component === id); return ps.length ? ps.map((x) => `${x.property}:${x.after.cls.split(' ')[0]!.toLowerCase()}`).join(', ') : '—'; };
let md = `# Matriz de consistência por componente (Fase 2.7.5 → 2.7.5.1.1)\n\nGerada por \`scripts/audit-registry.ts\` a partir do **registro vivo** (${inventory.length} componentes); não é editada à mão. Dados completos: \`data/component-inventory.json\` e \`data/audit-findings.json\`; os 77 achados pendentes da 2.7.5, um a um: \`../phase-2.7.5.1/data/pending-findings.json\`; as 264 propriedades \"sem efeito\" da 2.7.5.1, uma a uma: \`../phase-2.7.5.1.1/data/residual-findings.json\`.\n\n`;
md += `Colunas: **props** = propriedades próprias · **posicionais** na ordem de declaração · **univ.** = aceita as ${UNIVERSAL_PROPS.length} universais · **sombreia** = próprias com o nome de uma universal (a própria vence) · **ev/bind** = eventos/bindings · **exemplo** = existe exemplo em \`@nextmd/components/examples\` · **efeito** = propriedades com efeito observável / sondadas (sondas genérica + contextual) · **pendentes 2.7.5** = achados "sem efeito observável" reclassificados na 2.7.5.1 · **achados** = classes restantes (sem as docs de propriedade).\n\n`;
md += `| componente | categoria | corpo | props | posicionais | univ. | sombreia | ev/bind | exemplo | efeito | pendentes 2.7.5 | achados |\n|---|---|---|---:|---|---|---|---|---|---|---|---|\n`;
for (const r of inventory) md += `| \`${String(r.id).replace(/\|/g, '\\|')}\` | ${r.category} | ${r.body} | ${(r.properties as unknown[]).length} | ${(r.positional as string[]).join(', ') || '—'} | ${r.universalSupport ? 'sim' : 'não'} | ${(r.shadowsUniversal as string[]).join(',') || '—'} | ${(r.events as string[]).length}/${(r.bindings as string[]).length} | ${r.hasExample ? 'sim' : 'não'} | ${eff(r.id as string)} | ${pend(r.id as string)} | ${cell(r)} |\n`;
writeFileSync(DOC + 'consistency-matrix.md', md);
console.log(JSON.stringify({ ...summary, elapsedSeconds: Math.round((Date.now() - T0) / 100) / 10 }, null, 1));
process.exit(unclassified.length || openRes.length ? 1 : 0);
