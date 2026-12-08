/** Structured requirement verification for the AI harness (Phase 2.7.6.3.5, roadmap item 7 of the 2.7.6.1 report).
 *  Until now a B01–B10 generation "passed" when it had no error diagnostic and the required TEXT appeared. A document that renders the right words but omits a requested feature
 *  (a disabled control, an invalid state, a responsive grid, an area chart, a clip…) was a silent failure. Each scenario below lists machine-checkable requirements taken from the
 *  scenario manifest (`design`, `requirements`, `interactive`, `minSvgs`, `responsive`) and checked on the SOURCE structure (parsed AST) and the RENDERED output. Offline, deterministic, no model.
 *  The manifests themselves are historical artifacts and are not edited. The checks are deliberately about PRESENCE of a feature, never about taste or pixels. */
import { parse } from '@nextmd/parser';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createDefaultRegistry } from '@nextmd/components';

/** `structural`: presence of a feature in the source/rendered output. `functional`: a scripted interaction on a fresh instance (type, toggle, press, resize) and a check of what happens. */
export interface Requirement { id: string; text: string; kind?: 'structural' | 'functional'; check: (c: Ctx, act: () => Act) => boolean }
export interface RequirementResult { id: string; text: string; kind: 'structural' | 'functional'; ok: boolean }
/** A manifest requirement this harness CANNOT verify. It is never counted as met: it is listed in every report and cell. */
export interface Unverifiable { id: string; text: string; reason: string }
export interface RequirementReport { scenario: string; total: number; met: number; unmet: string[]; results: RequirementResult[]; unverifiable: Unverifiable[]; functional: { total: number; met: number } }
/** Scripted interaction on a fresh instance (what a user would do). */
export interface Act {
  text(): string; html(): string; width(w: number): void;
  /** a control with a live binding whose label, text or placeholder matches */ bound(re: RegExp): { set(v: unknown): void } | undefined;
  /** presses a button/navitem/tab/link whose text or label matches; false when there is none or it has no action */ press(re: RegExp): boolean; state(): Record<string, unknown>;
}
interface El { name: string; args: { name?: string; value: any }[]; line: number }
interface CompDef { name: string; params: string[]; els: El[] }
export interface Ctx {
  els: El[]; defs: string[]; compDefs: CompDef[]; themeBreakpoints: string[]; rnodes: any[]; html: string; text: string; src: string;
  /** elements whose name equals `n` (or starts with `n.` for a family such as `chart`) */
  all(n: string): El[]; count(...n: string[]): number; arg(n: string): El[]; argPrefixed(prefix: string): number; htmlCount(re: RegExp): number;
}
const reg = createDefaultRegistry();
const walk = (nodes: any[], out: El[], defs: string[], compDefs: CompDef[]) => { for (const n of nodes) {
  if (n.type === 'Element') { out.push({ name: n.name, args: n.args, line: n.span?.start?.line ?? 0 }); walk(n.children ?? [], out, defs, compDefs); }
  else if (n.type === 'Component') { defs.push(n.name); const body: El[] = []; walk(n.children, body, defs, compDefs); compDefs.push({ name: n.name, params: (n.params ?? []).map((p: any) => p.name), els: body }); out.push(...body); }
  else if (n.type === 'For') walk(n.children, out, defs, compDefs);
  else if (n.type === 'If') for (const b of n.branches) walk(b.children, out, defs, compDefs); } };
function themeBreakpointsOf(nodes: any[]): string[] {
  const out = new Set<string>();
  for (const n of nodes) {
    if (n.type !== 'Element' || n.name !== 'theme') continue;
    for (const a of n.args ?? []) { const m = a.name ? /^breakpoint\.([A-Za-z][A-Za-z0-9]*)$/.exec(a.name) : null; if (m) out.add(m[1]!); }
    for (const c of n.children ?? []) if (c.type === 'Markdown' && typeof c.raw === 'string') {
      for (const m of c.raw.matchAll(/^\s*breakpoint\.([A-Za-z][A-Za-z0-9]*)\s*:/gm)) out.add(m[1]!);
    }
  }
  return [...out];
}
export function contextOf(source: string): Ctx {
  const doc = parse(source).document; const els: El[] = [], defs: string[] = [], compDefs: CompDef[] = []; walk(doc.children, els, defs, compDefs);
  const themeBreakpoints = themeBreakpointsOf(doc.children);
  let html = '', text = ''; let rnodes: any[] = [];
  try { const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never); inst.runtime.setSurface({ width: 1200 }); const flat = (ns: any[], o: any[] = []): any[] => { for (const n of ns) if (n?.type === 'element') { o.push(n); flat(n.children ?? [], o); } return o; }; rnodes = flat(inst.runtime.render().nodes); html = renderToStaticMarkup(createElement(NextMDView, { runtime: inst.runtime })); text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); inst.runtime.destroy?.(); } catch { /* a document that cannot render meets no rendered requirement */ }
  const is = (e: El, n: string) => e.name === n || e.name.startsWith(n + '.');
  const nm = (x: string, n: string) => x === n || x.startsWith(n + '.');
  /** `count` = uses in the source or elements actually rendered, whichever is larger (a `@for` that renders three cards is three cards). */
  return { els, defs, compDefs, themeBreakpoints, rnodes, html, text, src: source, all: (n) => els.filter((e) => is(e, n)), count: (...n) => Math.max(els.filter((e) => n.some((x) => is(e, x))).length, rnodes.filter((e) => n.some((x) => nm(e.name, x))).length),
    arg: (n) => els.filter((e) => e.args.some((a) => a.name === n)), argPrefixed: (p) => els.reduce((s, e) => s + e.args.filter((a) => a.name?.startsWith(p + '.')).length, 0), htmlCount: (re) => (html.match(re) ?? []).length };
}
function makeAct(source: string): Act {
  const inst: any = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never); inst.runtime.setSurface({ width: 1200 });
  const flat = (ns: any[], o: any[] = []): any[] => { for (const n of ns) if (n?.type === 'element') { o.push(n); flat(n.children ?? [], o); } return o; };
  const nodes = () => flat(inst.runtime.render().nodes); const lab = (n: any) => [n.props?.label, n.props?.text, n.props?.placeholder].filter((x) => typeof x === 'string').join(' ');
  const html = () => renderToStaticMarkup(createElement(NextMDView, { runtime: inst.runtime }));
  return { text: () => html().replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), html, width: (w) => inst.runtime.setSurface({ width: w }), state: () => inst.runtime.snapshot().state,
    bound: (re) => { const n = nodes().find((x) => x.props?.bind && typeof x.props.bind.set === 'function' && re.test(lab(x))); return n ? { set: (v) => n.props.bind.set(v) } : undefined; },
    press: (re) => { const n = nodes().find((x) => ['button', 'navitem', 'tab', 'link', 'iconbutton'].includes(x.name) && re.test(lab(x)) && typeof x.props?.click === 'function'); if (!n) return false; n.props.click(); return true; } };
}
const custom = (c: Ctx, min: number) => c.defs.some((d) => c.els.filter((e) => e.name === d).length >= min);
/** Responsive breakpoint arguments (built-in sm/md/lg or custom `breakpoint.<name>` declared in `@theme`) or an expression on `surface.width`. */
const responsive = (c: Ctx) => c.argPrefixed('sm') + c.argPrefixed('md') + c.argPrefixed('lg') >= 1 || c.themeBreakpoints.some((bp) => c.argPrefixed(bp) >= 1) || /\bsurface\.width\b/.test(c.src);
const interactive = (c: Ctx) => c.htmlCount(/<(input|button|select|textarea)\b|<a\s[^>]*href/g);
const disabledCtl = (c: Ctx) => c.htmlCount(/<(input|button|select|textarea)\b[^>]*\sdisabled(?:=""|(?=\s|>))/g) >= 1;
const gridCols = (html: string): number[] => [...html.matchAll(/--cols:\s*(\d+)/g)].map((m) => Number(m[1]));
const pxNum = (v: unknown): number | undefined => { const m = typeof v === 'string' ? /^(\d+(?:\.\d+)?)px$/.exec(v.trim()) : null; return m ? Number(m[1]) : undefined; };
/** Behavioural card surface predicate (shared by B04 `cards` and B09 `card`): counts rendered `@card` elements and generic containers (`@box`/`@column`/`@row`/`@container`) rendered as padded card surfaces (bg or border + both-axis padding + radius/shadow/full border, excluding tiny icon chips/swatches). */
export function cardLike(c: Ctx): number {
  let n = 0;
  for (const r of c.rnodes) {
    if (r.name === 'card') { n++; continue; }
    if (!['box', 'column', 'row', 'container'].includes(r.name)) continue;
    if (!Array.isArray(r.children) || r.children.length === 0) continue;
    const self = r.sx?.self, box = r.sx?.box;
    if (!self) continue;
    const w = pxNum(box?.width), h = pxNum(box?.height);
    if ((w !== undefined && w <= 80) || (h !== undefined && h <= 80)) continue;
    const hasSurface = Boolean(self.background || self.backgroundColor || self.borderColor || self.borderStyle || (self.borderWidth && self.borderWidth !== '0px'));
    const hasPad = Boolean(self.padding || ((self.paddingLeft || self.paddingRight) && (self.paddingTop || self.paddingBottom)));
    const hasFinish = Boolean((self.borderRadius && self.borderRadius !== '0px') || (self.boxShadow && self.boxShadow !== 'none') || (self.borderWidth && self.borderWidth !== '0px'));
    if (hasSurface && hasPad && hasFinish) n++;
  }
  return n;
}
/** True when ≥ 3 buttons/navitems (or custom nav component calls, direct or parameter-forwarded) assign the same state variable to ≥ 3 distinct literal section values. */
function buttonSectionNav(c: Ctx): boolean {
  const byVar = new Map<string, Set<string>>();
  const record = (v: string, lit: string) => (byVar.get(v) ?? byVar.set(v, new Set()).get(v)!).add(lit);
  const collect = (x: any): void => {
    if (!x || typeof x !== 'object') return;
    if (x.type === 'Assign' && x.op === '=' && x.target?.type === 'Identifier' && x.value?.type === 'Literal' && (typeof x.value.value === 'string' || typeof x.value.value === 'number')) {
      record(x.target.name, String(x.value.value));
    } else if (x.type === 'Array' && Array.isArray(x.items)) x.items.forEach(collect);
    else if (x.type === 'Conditional') { collect(x.then); collect(x.else); }
  };
  for (const e of c.els) if (e.name === 'button' || e.name === 'navitem' || c.defs.includes(e.name)) for (const a of e.args) collect(a.value);
  // Also resolve `@component NavItem(label, target) { @button(..., click=section = target) }` called with ≥ 3 distinct literal target values.
  for (const d of c.compDefs) {
    const paramAssigns: { varName: string; paramName: string; idx: number }[] = [];
    const scanParam = (x: any): void => {
      if (!x || typeof x !== 'object') return;
      if (x.type === 'Assign' && x.op === '=' && x.target?.type === 'Identifier' && x.value?.type === 'Identifier') {
        const idx = d.params.indexOf(x.value.name);
        if (idx >= 0) paramAssigns.push({ varName: x.target.name, paramName: x.value.name, idx });
      } else if (x.type === 'Array' && Array.isArray(x.items)) x.items.forEach(scanParam);
      else if (x.type === 'Conditional') { scanParam(x.then); scanParam(x.else); }
    };
    for (const be of d.els) if (be.name === 'button' || be.name === 'navitem') for (const a of be.args) scanParam(a.value);
    if (!paramAssigns.length) continue;
    for (const call of c.els) if (call.name === d.name) {
      const pos = call.args.filter((a) => !a.name);
      for (const pa of paramAssigns) {
        const arg = call.args.find((a) => a.name === pa.paramName) ?? pos[pa.idx];
        if (arg?.value?.type === 'Literal' && (typeof arg.value.value === 'string' || typeof arg.value.value === 'number')) record(pa.varName, String(arg.value.value));
      }
    }
  }
  return [...byVar.values()].some((vals) => vals.size >= 3);
}
const SHAPES = ['rect', 'circle', 'ellipse', 'line', 'polygon', 'star', 'ngon', 'triangle', 'diamond', 'arc', 'sector', 'ring', 'arrow'];

export const REQUIREMENTS: Record<string, Requirement[]> = {
  B01: [{ id: 'icon', text: 'at least one icon (SVG) in the card (manifest minSvgs=1)', check: (c) => c.htmlCount(/<svg\b/g) >= 1 }],
  B02: [
    { id: 'interactive', text: 'at least 6 interactive elements (manifest interactive=6)', check: (c) => interactive(c) >= 6 },
    { id: 'invalid', text: 'the password field is in an invalid state (aria-invalid)', check: (c) => /aria-invalid="true"/.test(c.html) },
    { id: 'disabled', text: 'the SSO button is disabled', check: (c) => /<button\b[^>]*\bdisabled\b[^>]*>(?:(?!<\/button>).)*Continue with SSO/s.test(c.html) },
    { id: 'checkbox', text: '"Remember me" is a checkbox', check: (c) => c.count('checkbox', 'switch') >= 1 || /type="checkbox"/.test(c.html) },
  ],
  B03: [
    { id: 'area-chart', text: 'an area chart of monthly revenue', check: (c) => c.count('chart.area') >= 1 },
    { id: 'table-rows', text: 'a table with 6 data rows', check: (c) => c.htmlCount(/<tr\b/g) >= 7 },
    { id: 'metrics', text: 'four metric cards', check: (c) => c.count('metric', 'card') >= 4 },
    { id: 'responsive', text: 'responsive columns (breakpoint arguments)', check: responsive },
    { id: 'sidebar', text: 'a sidebar', check: (c) => c.count('sidebar', 'navigation') >= 1 },
    { id: 'status-chips', text: 'status chips (Paid / Pending / Failed)', check: (c) => c.count('badge', 'chip') >= 3 },
    { id: 'avatar', text: 'an avatar', check: (c) => c.count('avatar') >= 1 },
  ],
  B04: [
    { id: 'comparison-table', text: 'a plan comparison table', check: (c) => c.count('table') >= 1 },
    { id: 'faq', text: 'four FAQ questions', check: (c) => (c.text.match(/\?/g) ?? []).length >= 4 },
    { id: 'icons', text: 'icons on the three feature cards', check: (c) => c.htmlCount(/<svg\b/g) >= 3 },
    { id: 'responsive', text: '3 / 2 / 1 column layout by breakpoint', check: responsive },
    { id: 'cards', text: 'three feature cards and three plans', check: (c) => cardLike(c) >= 6 },
  ],
  B05: [
    { id: 'composer', text: 'a message composer (input)', check: (c) => c.count('input', 'textarea') >= 1 },
    { id: 'scroll', text: 'a scrolling messages area', check: (c) => c.count('scrollarea') >= 1 },
    { id: 'responsive', text: 'tablet/mobile behaviour (breakpoint arguments)', check: responsive },
    { id: 'avatars', text: 'avatars', check: (c) => c.count('avatar') >= 1 },
  ],
  B06: [
    { id: 'grid-4321', text: 'a product grid with columns changing at three breakpoints (4/3/2/1)', check: (c) => c.all('grid').some((g) => g.args.some((a) => a.name === 'cols')) && c.argPrefixed('lg') + c.argPrefixed('md') + c.argPrefixed('sm') >= 3 },
    { id: 'sold-out', text: 'a disabled button for the sold-out product', check: (c) => /<button\b[^>]*\sdisabled(?:=""|(?=\s|>))[^>]*>(?!\s*[‹›]\s*<\/button>)/s.test(c.html) },
    { id: 'in-stock', text: 'an in-stock toggle', check: (c) => c.count('switch', 'checkbox', 'toggle') >= 1 },
    { id: 'pagination', text: 'pagination', check: (c) => c.count('pagination') >= 1 },
    { id: 'search', text: 'a search input', check: (c) => c.count('input') >= 1 },
    { id: 'badges', text: 'badges (Sale, Sold out)', check: (c) => c.count('badge') >= 2 },
  ],
  B07: [
    { id: 'navigation', text: 'side navigation with sections (navigation/sidebar/tabs, or ≥ 3 buttons switching a section state)', check: (c) => c.count('navigation', 'sidebar', 'tabs') >= 1 || buttonSectionNav(c) },
    { id: 'text-inputs', text: 'text inputs', check: (c) => c.count('input', 'textarea') >= 2 },
    { id: 'selects', text: 'selects', check: (c) => c.count('select', 'combobox') >= 1 },
    { id: 'checkboxes', text: 'checkboxes', check: (c) => c.count('checkbox') >= 1 },
    { id: 'toggles', text: 'toggles', check: (c) => c.count('switch', 'toggle') >= 1 },
    { id: 'disabled', text: 'a disabled state', check: disabledCtl },
    { id: 'validation', text: 'validation messages (error expression)', check: (c) => c.arg('error').length >= 1 },
    { id: 'buttons', text: 'action buttons', check: (c) => c.count('button') >= 2 },
    { id: 'reusable', text: 'reusable structure (a component used twice, or a @for)', check: (c) => custom(c, 2) || /^\s*@for\b/m.test(c.src) },
  ],
  B08: [
    { id: 'shapes', text: 'at least four kinds of geometric shapes', check: (c) => SHAPES.filter((s) => c.count(s) > 0).length >= 4 },
    { id: 'path', text: 'a path', check: (c) => c.count('path') >= 1 },
    { id: 'transform', text: 'a transform (rotate / skew / scale)', check: (c) => ['rotate', 'skew', 'scale'].some((a) => c.arg(a).length) },
    { id: 'group', text: 'a group', check: (c) => c.count('group') >= 1 },
    { id: 'shadow', text: 'a shadow', check: (c) => c.arg('shadow').length >= 1 },
    { id: 'clip-or-mask', text: 'clipping or a mask', check: (c) => c.arg('clip').length + c.arg('mask').length >= 1 },
    { id: 'canvas', text: 'free positioning on a canvas', check: (c) => c.count('canvas') >= 1 },
  ],
  B09: [
    { id: 'theme', text: 'a custom theme applied', check: (c) => c.count('theme') >= 1 && c.count('useTheme') >= 1 },
    { id: 'styles', text: 'custom styles / variants', check: (c) => c.count('style', 'variant') >= 2 },
    { id: 'button-variants', text: 'solid / ghost / danger buttons', check: (c) => new Set(c.all('button').map((b) => { const a = b.args.find((x) => x.name === 'variant'); return a ? (a.value.name ?? a.value.value ?? 'expr') : 'primary'; })).size >= 3 },
    { id: 'disabled', text: 'a disabled button', check: disabledCtl },
    { id: 'input-error', text: 'an input with an error', check: (c) => c.all('input').some((e) => e.args.some((a) => a.name === 'error')) },
    { id: 'badge', text: 'a badge', check: (c) => c.count('badge') >= 1 },
    { id: 'card', text: 'a card', check: (c) => cardLike(c) >= 1 },
    { id: 'custom-component', text: 'a custom component', check: (c) => custom(c, 1) },
    { id: 'light-dark', text: 'light and dark presentations', check: (c) => /\b(dark|light)\b/i.test(c.text + ' ') && (c.count('theme') >= 2 || c.arg('mode').length + (/dark/i.test(c.text) ? 1 : 0) >= 1 || /\bmode\b/.test(c.html)) },
  ],
  B10: [
    { id: 'sidebar', text: 'a sidebar with internal navigation', check: (c) => c.count('sidebar', 'navigation') >= 1 },
    { id: 'tables', text: 'orders and overview tables', check: (c) => c.count('table') >= 1 },
    { id: 'modal', text: 'a modal overlay for New order', check: (c) => c.count('modal', 'drawer', 'popover') >= 1 },
    { id: 'form', text: 'a form inside the modal / settings', check: (c) => c.count('form', 'input') >= 1 },
    { id: 'stat-cards', text: 'three reusable stat cards', check: (c) => custom(c, 3) },
    { id: 'sparkline', text: 'a geometric sparkline', check: (c) => c.count('canvas', 'chart.line', 'chart.area', 'path', 'polygon') >= 1 },
    { id: 'search', text: 'a search input in the header', check: (c) => c.count('input') >= 1 },
  ],
};

const F = (id: string, text: string, check: Requirement['check']): Requirement => ({ id, text, kind: 'functional', check });
/** Functional requirements (scripted interactions). Appended to the structural list of the scenario. */
const FUNCTIONAL: Record<string, Requirement[]> = {
  B02: [
    F('email-editable', 'the Email field accepts input (it is bound to state)', (_c, a) => { const x = a(); const f = x.bound(/email/i); if (!f) return false; f.set('a@b.co'); return Object.values(x.state()).includes('a@b.co'); }),
    F('remember-toggles', 'the "Remember me" checkbox can be toggled', (_c, a) => { const x = a(); const f = x.bound(/remember/i); if (!f) return false; const before = JSON.stringify(x.state()); f.set(true); return JSON.stringify(x.state()) !== before || Object.values(x.state()).includes(true); }),
  ],
  B03: [
    F('grid-reflows', 'metric grid adapts columns from 4 (desktop) to 2 (tablet) to 1 (mobile) when resized', (_c, a) => { const x = a(); x.width(1200); const d = gridCols(x.html()); x.width(800); const t = gridCols(x.html()); x.width(480); const m = gridCols(x.html()); return d.includes(4) && t.includes(2) && m.includes(1); }),
  ],
  B04: [
    F('grid-reflows', 'grids adapt from 3 columns on desktop to 2 or 1 on tablet and 1 on mobile when resized', (_c, a) => { const x = a(); x.width(1200); const d = gridCols(x.html()); x.width(800); const t = gridCols(x.html()); x.width(480); const m = gridCols(x.html()); return d.includes(3) && t.some((n) => n === 1 || n === 2) && m.includes(1); }),
  ],
  B05: [F('composer-types', 'the message composer is bound and accepts text', (_c, a) => { const x = a(); const f = x.bound(/message/i); if (!f) return false; f.set('hello team'); return Object.values(x.state()).includes('hello team'); })],
  B06: [
    F('in-stock-toggles', 'the "In stock only" toggle changes state', (_c, a) => { const x = a(); const f = x.bound(/in stock/i); if (!f) return false; const before = JSON.stringify(x.state()); f.set(true); return JSON.stringify(x.state()) !== before; }),
    F('search-types', 'the search box is bound and accepts text', (_c, a) => { const x = a(); const f = x.bound(/search/i); if (!f) return false; f.set('lamp'); return Object.values(x.state()).includes('lamp'); }),
    F('grid-reflows', 'product grid adapts columns across desktop/lg/md/sm widths (4 → 3 → 2 → 1)', (_c, a) => { const x = a(); x.width(1400); const d = gridCols(x.html()); x.width(1200); const l = gridCols(x.html()); x.width(800); const m = gridCols(x.html()); x.width(480); const s = gridCols(x.html()); return d.includes(4) && l.includes(3) && m.includes(2) && s.includes(1); }),
  ],
  B07: [
    F('inputs-bound', 'at least two inputs are bound (editable)', (_c, a) => { const x = a(); const f = ['name', 'email', 'display', 'bio', 'phone', 'username'].filter((k) => x.bound(new RegExp(k, 'i'))); return f.length >= 2; }),
    F('navigation-switches', 'pressing a navigation item shows that section', (_c, a) => { const x = a(); const before = x.text(); if (!x.press(/notifications/i)) return false; return x.text() !== before; }),
  ],
  B10: [
    F('navigation-switches', 'pressing "Orders" in the sidebar changes the page', (_c, a) => { const x = a(); const before = x.text(); if (!x.press(/^orders$/i)) return false; return x.text() !== before; }),
  ],
};
for (const [k, v] of Object.entries(FUNCTIONAL)) REQUIREMENTS[k] = [...(REQUIREMENTS[k] ?? []), ...v];

/** Manifest requirements this harness cannot verify mechanically. NEVER counted as met; reported in every cell and summary. Visual fidelity is measured by the separate regrade tooling, outside the generation loop. */
const VIS = (what: string): Unverifiable => ({ id: 'visual-fidelity', text: what, reason: 'exact colours, sizes, radii and spacing are not checked in the generation loop (pixel comparison is a separate offline step)' });
export const UNVERIFIABLE: Record<string, Unverifiable[]> = {
  B01: [VIS('card width 360, colours, 32px bold value, icon chip, pill growth'), { id: 'centering', text: 'card centered horizontally at every viewport', reason: 'layout geometry is not measured without a browser' }],
  B02: [VIS('card 400px, input height 40, red invalid border, indigo primary'), { id: 'mobile-padding', text: 'page padding 24px (16px on mobile)', reason: 'computed geometry is not measured' }],
  B03: [VIS('dark theme palette, 220px sidebar, 56px header'), { id: 'sidebar-hidden-below-900', text: 'sidebar hidden below 900px', reason: 'the hiding is done by CSS in the renderer shell; a static render keeps the text, so it needs a browser' }, { id: 'chart-data', text: 'area chart plots the same 12 monthly values', reason: 'data fidelity of the chart is not checked' }],
  B04: [VIS('light theme, section backgrounds, highlighted Pro plan'), { id: 'pro-highlight', text: 'the Pro plan is highlighted', reason: 'subjective/visual' }],
  B05: [VIS('dark palette, rail 72px, channels 240px, members 240px'), { id: 'tablet-mobile-panels', text: 'tablet hides the member list; mobile shows rail + chat only', reason: 'panel visibility per breakpoint is not checked' }],
  B06: [VIS('light theme, teal accent, product cards'), { id: 'price-filter', text: 'price filter in the sidebar', reason: 'price filters can use varied controls (slider, select, inputs, chips) whose behaviour is not asserted structurally' }],
  B07: [VIS('neutral light application, accent #2563eb'), { id: 'sidebar-collapse', text: 'the sidebar collapses above the content on narrow surfaces', reason: 'responsive reflow is not measured' }, { id: 'validation-behaviour', text: 'validation messages appear for invalid values', reason: 'only the presence of an error expression is checked' }],
  B08: [{ id: 'composition-quality', text: 'a composed illustration; no simplified shapes', reason: 'aesthetic quality is subjective' }, { id: 'scales-with-viewport', text: 'the composition scales with the viewport', reason: 'not measured' }, { id: 'hit-testing', text: 'hit-testing where equivalent', reason: 'pointer behaviour of shapes is not exercised' }],
  B09: [{ id: 'distinct-identity', text: 'an identity clearly different from the default look', reason: 'subjective; needs visual comparison' }, { id: 'hover-states', text: 'hover/disabled visual states of buttons', reason: 'visual states are not rendered in the loop' }],
  B10: [VIS('dark-teal palette, sidebar sections, toolbar'), { id: 'sparkline-geometry', text: 'a geometric sparkline matching the overview data', reason: 'only its presence is checked' }, { id: 'nested-layouts', text: 'nested layouts', reason: 'structural depth is not asserted' }],
};
/** Mandatory texts that live inside an element that STARTS hidden (a closed modal, a section behind a tab). A static render can never contain them, so v2 does not require them in the static
 *  text check; it requires them as a FUNCTIONAL requirement instead: press `reveal`, then every text must be visible. Nothing is weakened: the texts are still mandatory, and are now
 *  checked where they can actually appear. (v1 keeps its historical behaviour, including the known B10 gap.) */
export const HIDDEN_TEXT: Record<string, { texts: string[]; reveal: RegExp; revealLabel: string }> = {
  B10: { texts: ['Save', 'Cancel'], reveal: /new order/i, revealLabel: 'New order' },
};
export const hiddenTextOf = (scenario: string): string[] => HIDDEN_TEXT[scenario]?.texts ?? [];
for (const [sid, h] of Object.entries(HIDDEN_TEXT)) REQUIREMENTS[sid] = [...(REQUIREMENTS[sid] ?? []), F('hidden-content', `${h.texts.map((t) => `"${t}"`).join(' and ')} become visible after pressing "${h.revealLabel}"`, (_c, a) => { const x = a(); if (!x.press(h.reveal)) return false; const t = x.text(); return h.texts.every((w) => t.includes(w)); })];
export const requirementsFor = (scenario: string): Requirement[] => REQUIREMENTS[scenario] ?? [];
/** Checks every requirement of `scenario` on `source` (a document that does not parse/render simply meets fewer). */
export function verifyRequirements(scenario: string, source: string): RequirementReport {
  const rs = requirementsFor(scenario); const ctx = contextOf(source);
  const results: RequirementResult[] = rs.map((r) => { let ok = false; try { ok = !!r.check(ctx, () => makeAct(source)); } catch { ok = false; } return { id: r.id, text: r.text, kind: r.kind ?? 'structural', ok }; });
  const fn = results.filter((r) => r.kind === 'functional');
  return { scenario, total: rs.length, met: results.filter((r) => r.ok).length, unmet: results.filter((r) => !r.ok).map((r) => r.id), results, unverifiable: UNVERIFIABLE[scenario] ?? [], functional: { total: fn.length, met: fn.filter((r) => r.ok).length } };
}
void reg;
