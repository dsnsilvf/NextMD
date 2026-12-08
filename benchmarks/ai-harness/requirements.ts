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
export interface BoundCtl { label: string; name: string; value: unknown; options?: string[]; set(v: unknown): void }
export interface ClickCtl { label: string; name: string; disabled: boolean; click(): boolean }
export interface Act {
  text(): string; html(): string; width(w: number): void;
  /** a control with a live binding whose label, text or placeholder matches */ bound(re: RegExp): { set(v: unknown): void } | undefined;
  /** presses a button/navitem/tab/link whose text or label matches; false when there is none or it has no action */ press(re: RegExp): boolean; state(): Record<string, unknown>;
  /** flattened rendered element tree at current state */ nodes(): any[];
  /** all live bound controls, optionally filtered by label/text/placeholder */ boundAll(re?: RegExp): BoundCtl[];
  /** all rendered clickable controls (respecting disabled), optionally filtered by label/text/child text */ buttons(re?: RegExp): ClickCtl[];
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
export function makeAct(source: string): Act {
  const inst: any = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never); inst.runtime.setSurface({ width: 1200 });
  const flat = (ns: any[], o: any[] = []): any[] => { for (const n of ns) if (n?.type === 'element') { o.push(n); flat(n.children ?? [], o); } return o; };
  const deepText = (n: any): string => {
    if (!n) return '';
    if (typeof n === 'string') return n;
    if (n.type === 'text' || n.type === 'markdown') return String(n.text ?? n.raw ?? '');
    const own = [n.props?.label, n.props?.text, n.props?.placeholder, n.props?.ariaLabel].filter((x) => typeof x === 'string').join(' ');
    const kids = Array.isArray(n.children) ? n.children.map(deepText).join(' ') : '';
    return `${own} ${kids}`.replace(/\s+/g, ' ').trim();
  };
  const nodes = () => flat(inst.runtime.render().nodes); const lab = (n: any) => [n.props?.label, n.props?.text, n.props?.placeholder].filter((x) => typeof x === 'string').join(' ');
  const html = () => renderToStaticMarkup(createElement(NextMDView, { runtime: inst.runtime }));
  const optStrings = (o: unknown): string[] | undefined => Array.isArray(o) ? o.map((x) => (typeof x === 'string' || typeof x === 'number' ? String(x) : typeof x === 'object' && x && 'value' in x ? String((x as any).value) : typeof x === 'object' && x && 'label' in x ? String((x as any).label) : '')).filter(Boolean) : undefined;
  return { text: () => html().replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), html, width: (w) => inst.runtime.setSurface({ width: w }), state: () => inst.runtime.snapshot().state, nodes,
    bound: (re) => { const n = nodes().find((x) => x.props?.bind && typeof x.props.bind.set === 'function' && re.test(lab(x))); return n ? { set: (v) => n.props.bind.set(v) } : undefined; },
    boundAll: (re) => nodes().filter((x) => x.props?.bind && typeof x.props.bind.set === 'function' && (!re || re.test(lab(x)) || re.test(deepText(x)))).map((x) => ({ label: lab(x) || deepText(x), name: x.name, value: x.props.bind.value, options: optStrings(x.props.options), set: (v: unknown) => x.props.bind.set(v) })),
    buttons: (re) => nodes().filter((x) => (['button', 'navitem', 'tab', 'link', 'iconbutton'].includes(x.name) || (x.name === 'chip' && typeof x.props?.click === 'function')) && (!re || re.test(deepText(x)))).map((x) => ({ label: deepText(x), name: x.name, disabled: Boolean(x.props?.disabled), click: () => { if (x.props?.disabled || typeof x.props?.click !== 'function') return false; x.props.click(); return true; } })),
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
  B11: [
    { id: 'three-columns', text: 'three columns: To do, In progress, and Done', check: (c) => /\bto\s*do\b/i.test(c.text) && /\bin\s*progress\b/i.test(c.text) && /\bdone\b/i.test(c.text) },
    { id: 'six-cards', text: 'at least 6 initial task cards', check: (c) => cardLike(c) >= 6 },
  ],
  B12: [
    { id: 'progress-indicator', text: 'a visible 3-step progress indicator (Dates, Room, Summary)', check: (c) => /\bdates\b/i.test(c.text) && /\broom\b/i.test(c.text) && /\bsummary\b/i.test(c.text) },
  ],
  B13: [
    { id: 'eight-rows', text: 'at least 8 initial employee rows with status (Active/Inactive) and salaries', check: (c) => ((c.text.match(/\b(Active|Inactive)\b/g) ?? []).length >= 8) && extractSalaries(c.text).length >= 8 },
  ],
  B14: [
    { id: 'habit-rows', text: 'four initial habits named Read, Run, Water and Sleep early, each row showing a calculated "n/7 days" count', check: (c) => ['read', 'run', 'water', 'sleep early'].every((n) => c.text.toLowerCase().includes(n)) && b14Counts(c.text).length >= 4 },
    { id: 'day-labels', text: 'seven day toggles labelled Mon to Sun', check: (c) => ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].every((d) => new RegExp(`\\b${d}\\b`, 'i').test(c.text)) },
  ],
};

// ---- Held-out behavioral helpers (B11–B13, component-agnostic) ----
const colCount = (txt: string, heading: RegExp): number | undefined => {
  const g = new RegExp(heading.source + String.raw`\s*[(\[]?\s*(\d+)\b`, 'i');
  const m = g.exec(txt);
  return m ? Number(m[1]) : undefined;
};
const headingIdx = (txt: string, heading: RegExp): number => txt.search(new RegExp(heading.source + String.raw`\s*[(\[]?\s*\d+\b`, 'i'));
const b11Counts = (txt: string): [number, number, number] | undefined => {
  const a = colCount(txt, /\bto\s*do\b/i), b = colCount(txt, /\bin\s*progress\b/i), d = colCount(txt, /\bdone\b/i);
  return a !== undefined && b !== undefined && d !== undefined ? [a, b, d] : undefined;
};
const EMPTY_MSG_RE = /\b(no\s+(tasks|cards|items|employees|results|rows|matches|records|data)|empty|nothing\s+(here|found|in)|all\s+clear|none\s+yet|0\s+(tasks|results|matches)|no\s+matching)\b/i;

function b12SetDates(x: Act, checkIn: string, checkOut: string): boolean {
  const all = x.boundAll().filter((c) => typeof c.value === 'string');
  const ci = all.find((c) => /check[\s-]*in|start|arrival|from/i.test(c.label)) ?? all[0];
  const co = all.find((c) => c !== ci && /check[\s-]*out|end|depart|until|to\b/i.test(c.label)) ?? all.find((c) => c !== ci);
  if (!ci || !co) return false;
  ci.set(checkIn); co.set(checkOut);
  return true;
}
function extractMoney(txt: string): number[] {
  const out: number[] = [];
  for (const m of txt.matchAll(/\$\s*([\d,]+(?:\.\d+)?)/g)) {
    const v = Number(m[1]!.replace(/,/g, ''));
    if (Number.isFinite(v) && v > 0) out.push(v);
  }
  return out;
}
function extractSalaries(txt: string): number[] {
  // Locale-tolerant: "$148,000", "148,000.00", "US$ 148.000,00", "148 000", "148000".
  const out: number[] = [];
  for (const m of txt.matchAll(/\d{1,3}(?:[.,\u00a0\s]\d{3})+(?:[.,]\d{1,2})?|\d{4,8}(?:[.,]\d{1,2})?/g)) {
    const tok = m[0].replace(/[\u00a0\s]/g, '');
    const lastSep = Math.max(tok.lastIndexOf('.'), tok.lastIndexOf(','));
    const tail = lastSep >= 0 ? tok.length - lastSep - 1 : 0;
    const intPart = lastSep >= 0 && tail <= 2 ? tok.slice(0, lastSep) : tok;
    const v = Number(intPart.replace(/[.,]/g, ''));
    if (Number.isFinite(v) && v >= 1000) out.push(v);
  }
  return out;
}
function splitSalariesAndTotal(txt: string): { rows: number[]; total: number } | undefined {
  const nums = extractSalaries(txt);
  if (nums.length < 2) return undefined;
  // A total may be shown more than once (a summary tile and a table footer): find a value T such that all OTHER values add up to T.
  for (const t of [...new Set(nums)].reverse()) {
    const rows = nums.filter((n) => n !== t);
    if (rows.length >= 1 && Math.abs(rows.reduce((a, b) => a + b, 0) - t) <= 1) return { rows, total: t };
  }
  return undefined;
}
const b13RowCount = (txt: string): number => (txt.match(/\b(Active|Inactive)\b/g) ?? []).length;
const b13SearchCtl = (x: Act): BoundCtl | undefined => {
  const all = x.boundAll();
  return all.find((c) => typeof c.value === 'string' && !c.options?.length && /search|name|find|query|filter/i.test(c.label))
    ?? all.find((c) => typeof c.value === 'string' && !c.options?.length);
};
const b13DeptCtl = (x: Act): BoundCtl | undefined =>
  x.boundAll().find((c) => (c.options?.length ?? 0) >= 2 && (/dept|department|team|all/i.test(c.label) || c.options!.some((o) => /^all\b/i.test(o))));
const isSortedAsc = (a: number[]) => a.length >= 2 && a.every((v, i) => i === 0 || v >= a[i - 1]!);
const isSortedDesc = (a: number[]) => a.length >= 2 && a.every((v, i) => i === 0 || v <= a[i - 1]!);
// ---- Held-out behavioral helpers (B14, component-agnostic) ----
/** Row counts "n/7 days". A summary that restates the leader's count ("Best habit: Water, 6/7 days") is not a habit row, so a match preceded by best/top/leader/highest/most within 40 characters is skipped. */
const b14Counts = (txt: string): number[] => [...txt.matchAll(/(\d+)\s*\/\s*7\s*days?/gi)].filter((m) => !/(best|top|leader|highest|most)[^.\n]{0,40}$/i.test(txt.slice(Math.max(0, m.index! - 40), m.index!))).map((m) => Number(m[1]));
const b14Total = (txt: string): { x: number; cap: number } | undefined => { const m = /(\d+)\s+of\s+(\d+)/i.exec(txt); return m ? { x: Number(m[1]), cap: Number(m[2]) } : undefined; };
const b14Goals = (txt: string): number => (txt.match(/goal\s+met/gi) ?? []).length;
const sum = (a: number[]) => a.reduce((p, q) => p + q, 0);
const B14_ADMIN = /add\s*habit|reset|new\s*habit/i;
/** Day toggles: clickable controls that are not the admin buttons, or boolean-bound controls as a fallback. Re-queried after each press. */
const b14Toggles = (x: Act): { n: number; flip(i: number): boolean } => {
  const btns = () => x.buttons().filter((b) => !B14_ADMIN.test(b.label));
  if (btns().length >= 28) return { n: btns().length, flip: (i) => btns()[i]?.click() ?? false };
  const bools = () => x.boundAll().filter((c) => typeof c.value === 'boolean');
  return { n: bools().length, flip: (i) => { const c = bools()[i]; if (!c) return false; c.set(!c.value); return true; } };
};
const B14_PROGRESS = /aria-valuenow="([\d.]+)"|<progress[^>]*\bvalue="([\d.]+)"|width:\s*([\d.]+)%/g;
const b14Progress = (html: string): number[] => [...html.matchAll(B14_PROGRESS)].map((m) => Number(m[1] ?? m[2] ?? m[3]));
const b14ConsistentGoals = (txt: string): boolean => b14Goals(txt) === b14Counts(txt).filter((n) => n >= 5).length;
const B13_STOPWORDS = new Set(['ledger', 'name', 'department', 'salary', 'status', 'active', 'inactive', 'total', 'all', 'sort', 'dark', 'light', 'theme', 'mode', 'search', 'filter', 'employee', 'employees', 'directory', 'showing', 'clear', 'reset', 'engineering', 'design', 'sales', 'marketing', 'finance', 'operations', 'product', 'legal', 'support', 'people', 'human', 'resources']);
function b13CandidateTerms(txt: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of txt.matchAll(/\b([A-Z][a-z]{2,})\b/g)) {
    const w = m[1]!;
    if (!B13_STOPWORDS.has(w.toLowerCase()) && !seen.has(w)) { seen.add(w); out.push(w); }
  }
  return out;
}
function b13DeptFilterApply(x: Act, n0: number): { filtered: number; resetOk: boolean } | undefined {
  const ctl = b13DeptCtl(x);
  if (ctl && ctl.options) {
    const allOpt = ctl.options.find((o) => /^all\b/i.test(o));
    const specific = ctl.options.find((o) => !/^all\b/i.test(o));
    if (!specific) return undefined;
    ctl.set(specific);
    const filtered = b13RowCount(x.text());
    let resetOk = true;
    if (allOpt) { ctl.set(allOpt); resetOk = b13RowCount(x.text()) === n0; ctl.set(specific); }
    return { filtered, resetOk };
  }
  // Alternative: department filter implemented as clickable buttons (e.g. All, Engineering, Design, ...)
  const btns = x.buttons();
  const allBtn = btns.find((b) => /^all(\s+departments)?$/i.test(b.label.trim()));
  for (const b of btns) {
    if (b === allBtn || /sort|salary|dark|light|theme|clear|reset/i.test(b.label)) continue;
    if (!b.click()) continue;
    const filtered = b13RowCount(x.text());
    if (filtered > 0 && filtered < n0) {
      let resetOk = true;
      if (allBtn) { allBtn.click(); resetOk = b13RowCount(x.text()) === n0; b.click(); }
      return { filtered, resetOk };
    }
  }
  return undefined;
}
const b13VisualSig = (x: Act): string => {
  const h = x.html();
  const scheme = /data-nmd-scheme="(light|dark)"/.exec(h)?.[1] ?? '';
  const bgVar = /--nmd-bg:([^;"]+)/.exec(h)?.[1] ?? '';
  const nodeBgs = x.nodes().slice(0, 8).map((n) => n.sx?.self?.background ?? n.sx?.self?.backgroundColor ?? '').join('|');
  return `${scheme}|${bgVar}|${nodeBgs}`;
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
  B11: [
    F('add-task', 'typing a title and pressing "New task" adds a new card to the To do column', (_c, a) => {
      const x = a();
      const inp = x.boundAll().find((c) => typeof c.value === 'string' && /task|title|new|add|todo/i.test(c.label)) ?? x.boundAll().find((c) => typeof c.value === 'string');
      if (!inp) return false;
      const beforeState = JSON.stringify(x.state());
      const marker = 'Audit security logs';
      inp.set(marker);
      const addBtn = x.buttons(/new\s*task|add\s*task|^add$/i).find((b) => !b.disabled);
      if (!addBtn || !addBtn.click()) return false;
      const txt = x.text();
      const idxMarker = txt.indexOf(marker);
      const idxTodo = headingIdx(txt, /\bto\s*do\b/i), idxProg = headingIdx(txt, /\bin\s*progress\b/i);
      // Column placement uses the column HEADINGS (a title followed by its counter), not any occurrence of the words: card buttons such as "Move to In progress" must not confuse it.
      if (idxTodo >= 0 && idxProg >= 0) return JSON.stringify(x.state()) !== beforeState && idxMarker > idxTodo && idxMarker < idxProg;
      const idxInProg = txt.search(/\bin\s*progress\b/i);
      return JSON.stringify(x.state()) !== beforeState && idxMarker >= 0 && (idxInProg < 0 || idxMarker < idxInProg);
    }),
    F('move-card', 'pressing a card move action advances the card to the next column and updates state', (_c, a) => {
      const x = a();
      const beforeState = JSON.stringify(x.state());
      const beforeText = x.text();
      const btn = x.buttons().find((b) => !b.disabled && !/new\s*task|add\s*task/i.test(b.label) && /move|next|advance|start|complete|done|progress|→|->|>/i.test(b.label))
        ?? x.buttons().find((b) => !b.disabled && !/new\s*task|add\s*task/i.test(b.label));
      if (!btn || !btn.click()) return false;
      return JSON.stringify(x.state()) !== beforeState && x.text() !== beforeText;
    }),
    F('column-counts', 'each column displays a live task counter that increments when a task is added to To do', (_c, a) => {
      const x = a();
      const c0 = b11Counts(x.text());
      if (!c0 || c0[0] + c0[1] + c0[2] < 6) return false;
      const inp = x.boundAll().find((c) => typeof c.value === 'string' && /task|title|new|add|todo/i.test(c.label)) ?? x.boundAll().find((c) => typeof c.value === 'string');
      if (!inp) return false;
      inp.set('Write release notes');
      const addBtn = x.buttons(/new\s*task|add\s*task|^add$/i).find((b) => !b.disabled);
      if (!addBtn || !addBtn.click()) return false;
      const c1 = b11Counts(x.text());
      return !!c1 && c1[0] === c0[0] + 1 && c1[1] === c0[1] && c1[2] === c0[2];
    }),
    F('empty-column-state', 'an empty column displays an empty-state message', (_c, a) => {
      const x = a();
      const initCounts = b11Counts(x.text());
      if (initCounts && initCounts.some((n) => n === 0) && EMPTY_MSG_RE.test(x.text())) return true;
      for (let step = 0; step < 15; step++) {
        const btn = x.buttons().find((b) => !b.disabled && !/new\s*task|add\s*task/i.test(b.label) && /move|next|advance|start|complete|done|progress|→|->|>/i.test(b.label))
          ?? x.buttons().find((b) => !b.disabled && !/new\s*task|add\s*task/i.test(b.label));
        if (!btn || !btn.click()) break;
        const c = b11Counts(x.text());
        if (c && c.some((n) => n === 0)) return EMPTY_MSG_RE.test(x.text());
      }
      return false;
    }),
  ],
  B12: [
    F('guests-stepper', 'guests counter increments with + and decrements with -, clamped between 1 and 6', (c, a) => {
      const x = a();
      // A built-in counter control declared with literal min=1 and max=6 and bound to state IS a clamped +/- stepper (its buttons are not exposed as separate controls).
      if (!x.buttons(/^\+$|increase|plus|add\s*guest/i).length && c.all('counter').some((e) => { const lit = (n: string) => e.args.find((q) => q.name === n)?.value?.value; return lit('min') === 1 && lit('max') === 6 && e.args.some((q) => q.name === 'bind'); })) return true;
      const inc = () => x.buttons(/^\+$|increase|plus|add\s*guest/i).find((b) => !b.disabled);
      const dec = () => x.buttons(/^[-−–]$|decrease|minus|remove\s*guest/i).find((b) => !b.disabled);
      const st0 = x.state();
      // First press + (or - if already at 6) to locate the numeric guest state variable
      const firstInc = inc();
      let key: string | undefined;
      if (firstInc && firstInc.click()) {
        const st1 = x.state();
        key = Object.keys(st1).find((k) => typeof st0[k] === 'number' && typeof st1[k] === 'number' && st1[k] === (st0[k] as number) + 1);
      }
      if (!key) {
        const firstDec = dec();
        if (firstDec && firstDec.click()) {
          const st1 = x.state();
          key = Object.keys(st1).find((k) => typeof st0[k] === 'number' && typeof st1[k] === 'number' && st1[k] === (st0[k] as number) - 1);
        }
      }
      if (!key) return false;
      for (let i = 0; i < 8; i++) inc()?.click();
      const maxVal = x.state()[key];
      const hasSix = maxVal === 6 && x.text().includes('6');
      for (let i = 0; i < 8; i++) dec()?.click();
      const minVal = x.state()[key];
      const hasOne = minVal === 1 && x.text().includes('1');
      return hasSix && hasOne;
    }),
    F('step1-validation', 'Next does not advance past step 1 when dates are missing, and advances once valid dates are entered', (_c, a) => {
      const x = a();
      if (!b12SetDates(x, '', '')) return false;
      const beforeText = x.text();
      const nextBtn = x.buttons(/^next\b|continue/i)[0];
      if (!nextBtn) return false;
      if (!nextBtn.disabled) nextBtn.click();
      // Must still be on step 1 (date inputs still rendered, did not reach step 2 rooms)
      const stillOnStep1 = x.boundAll(/check[\s-]*in|check[\s-]*out|start|arrival/i).length >= 1 && x.buttons(/^back\b|previous/i).filter((b) => !b.disabled).length === 0;
      if (!stillOnStep1) return false;
      // Now enter valid dates and advance
      if (!b12SetDates(x, '2026-06-10', '2026-06-13')) return false;
      const nextNow = x.buttons(/^next\b|continue/i).find((b) => !b.disabled);
      if (!nextNow || !nextNow.click()) return false;
      const step2Text = x.text();
      return step2Text !== beforeText && extractMoney(step2Text).length >= 3;
    }),
    F('step2-rooms-and-back', 'step 2 shows 3 rooms with nightly prices, allows choosing a room, and Back returns to step 1', (_c, a) => {
      const x = a();
      if (!b12SetDates(x, '2026-06-10', '2026-06-13')) return false;
      if (!x.buttons(/^next\b|continue/i).find((b) => !b.disabled)?.click()) return false;
      const prices = extractMoney(x.text());
      if (prices.length < 3) return false;
      // Change selected room via select/radio or clickable room button
      const stBefore = JSON.stringify(x.state());
      let changed = false;
      const roomCtl = x.boundAll().find((c) => (c.options?.length ?? 0) >= 3);
      if (roomCtl && roomCtl.options) {
        const alt = roomCtl.options.find((o) => o !== String(roomCtl.value));
        if (alt) { roomCtl.set(alt); changed = JSON.stringify(x.state()) !== stBefore; }
      }
      if (!changed) {
        for (const b of x.buttons()) {
          if (b.disabled || /^back\b|^next\b|continue|previous|confirm/i.test(b.label)) continue;
          b.click();
          if (JSON.stringify(x.state()) !== stBefore) { changed = true; break; }
        }
      }
      // Verify Back returns to step 1
      const backBtn = x.buttons(/^back\b|previous/i).find((b) => !b.disabled);
      if (!backBtn || !backBtn.click()) return false;
      return changed && x.boundAll(/check[\s-]*in|check[\s-]*out|start|arrival/i).length >= 1;
    }),
    F('step3-calculated-total', 'step 3 displays the calculated total (nights x nightly price) that updates when nights change', (_c, a) => {
      const x = a();
      if (!b12SetDates(x, '2026-06-10', '2026-06-13')) return false;
      if (!x.buttons(/^next\b|continue/i).find((b) => !b.disabled)?.click()) return false;
      const roomPrices = [...new Set(extractMoney(x.text()).filter((p) => p >= 20))];
      if (roomPrices.length < 3) return false;
      if (!x.buttons(/^next\b|continue/i).find((b) => !b.disabled)?.click()) return false;
      const totals3 = extractMoney(x.text());
      // Go back to step 1, change to 5 nights, advance back to step 3
      if (!x.buttons(/^back\b|previous/i).find((b) => !b.disabled)?.click()) return false;
      if (!x.buttons(/^back\b|previous/i).find((b) => !b.disabled)?.click()) return false;
      if (!b12SetDates(x, '2026-06-10', '2026-06-15')) return false;
      if (!x.buttons(/^next\b|continue/i).find((b) => !b.disabled)?.click()) return false;
      if (!x.buttons(/^next\b|continue/i).find((b) => !b.disabled)?.click()) return false;
      const totals5 = extractMoney(x.text());
      return roomPrices.some((p) => totals3.includes(p * 3) && totals5.includes(p * 5));
    }),
    F('confirm-booking', 'pressing Confirm on step 3 shows a confirmation message and disables the Confirm button', (_c, a) => {
      const x = a();
      if (!b12SetDates(x, '2026-06-10', '2026-06-13')) return false;
      if (!x.buttons(/^next\b|continue/i).find((b) => !b.disabled)?.click()) return false;
      if (!x.buttons(/^next\b|continue/i).find((b) => !b.disabled)?.click()) return false;
      const before = x.text();
      const confirmBtn = x.buttons(/confirm/i).find((b) => !b.disabled);
      if (!confirmBtn || !confirmBtn.click()) return false;
      const after = x.text();
      const confirmAfter = x.buttons(/confirm/i);
      const disabledNow = confirmAfter.some((b) => b.disabled);
      return after !== before && /\b(confirmed|booked|success|reserved|thank)\b/i.test(after) && disabledNow;
    }),
  ],
  B13: [
    F('search-filters', 'searching by employee name narrows the visible rows to matching entries', (_c, a) => {
      const x = a();
      const inp = b13SearchCtl(x);
      if (!inp) return false;
      const initText = x.text();
      const n0 = b13RowCount(initText);
      if (n0 < 8) return false;
      for (const term of b13CandidateTerms(initText).slice(0, 20)) {
        inp.set(term);
        const n = b13RowCount(x.text());
        if (n > 0 && n < n0) return true;
      }
      return false;
    }),
    F('department-filter', 'filtering by department restricts visible rows and All restores all rows', (_c, a) => {
      const x = a();
      const n0 = b13RowCount(x.text());
      if (n0 < 8) return false;
      const res = b13DeptFilterApply(x, n0);
      return !!res && res.filtered > 0 && res.filtered < n0 && res.resetOk;
    }),
    F('sort-salary', 'pressing the sort-by-salary button toggles visible rows between ascending and descending salary', (_c, a) => {
      const x = a();
      const sortBtn = () => x.buttons(/sort|salary|asc|desc|↑|↓/i).find((b) => !b.disabled);
      if (!sortBtn()?.click()) return false;
      const r1 = splitSalariesAndTotal(x.text())?.rows ?? extractSalaries(x.text());
      if (r1.length < 8) return false;
      const asc1 = isSortedAsc(r1), desc1 = isSortedDesc(r1);
      if (!asc1 && !desc1) return false;
      if (!sortBtn()?.click()) return false;
      const r2 = splitSalariesAndTotal(x.text())?.rows ?? extractSalaries(x.text());
      if (r2.length < 8) return false;
      const flipped = (asc1 && isSortedDesc(r2)) || (desc1 && isSortedAsc(r2));
      return flipped && r1[0] !== r2[0];
    }),
    F('dynamic-total', 'the total row equals the sum of currently visible salaries and updates when filtered', (_c, a) => {
      const x = a();
      const t0 = splitSalariesAndTotal(x.text());
      if (!t0 || t0.rows.length < 8) return false;
      const n0 = b13RowCount(x.text());
      const res = b13DeptFilterApply(x, n0);
      if (!res || res.filtered <= 0 || res.filtered >= n0) return false;
      const t1 = splitSalariesAndTotal(x.text());
      return !!t1 && t1.rows.length === res.filtered && t1.total < t0.total;
    }),
    F('empty-filter-state', 'filtering to zero matches shows an empty-state message', (_c, a) => {
      const x = a();
      const inp = b13SearchCtl(x);
      if (!inp) return false;
      const initEmpty = EMPTY_MSG_RE.test(x.text());
      inp.set('zzzzzz_no_match');
      const txt = x.text();
      return b13RowCount(txt) === 0 && !initEmpty && EMPTY_MSG_RE.test(txt);
    }),
    F('theme-toggle', 'toggling the light/dark switch changes the page theme appearance', (_c, a) => {
      const x = a();
      const sig0 = b13VisualSig(x);
      const st0 = JSON.stringify(x.state());
      const sw = x.boundAll().find((c) => typeof c.value === 'boolean' && /dark|light|theme|mode/i.test(c.label))
        ?? x.boundAll().find((c) => typeof c.value === 'boolean');
      if (sw) {
        sw.set(!sw.value);
      } else {
        const btn = x.buttons(/dark|light|theme/i).find((b) => !b.disabled);
        if (!btn || !btn.click()) return false;
      }
      return JSON.stringify(x.state()) !== st0 && b13VisualSig(x) !== sig0;
    }),
  ],
  B14: [
    F('day-toggle-updates-totals', 'pressing a day toggle changes the state and moves both the row counts and the weekly total by exactly one', (_c, a) => {
      const x = a(); const t = b14Toggles(x); if (t.n < 28) return false;
      const s0 = JSON.stringify(x.state()); const c0 = sum(b14Counts(x.text())); const tot0 = b14Total(x.text());
      if (!tot0 || tot0.x !== c0 || !t.flip(0)) return false;
      const c1 = sum(b14Counts(x.text())); const tot1 = b14Total(x.text());
      return JSON.stringify(x.state()) !== s0 && !!tot1 && Math.abs(c1 - c0) === 1 && tot1.x === c1 && tot1.cap === tot0.cap;
    }),
    F('initial-state-and-goal-badge', 'initially some days are marked, one habit meets its goal and one has zero days; "Goal met" shows exactly for habits with 5 or more days', (_c, a) => {
      const x = a(); const n = b14Counts(x.text());
      return n.length >= 4 && n.some((v) => v >= 5) && n.some((v) => v === 0) && n.some((v) => v > 0 && v < 5) && b14ConsistentGoals(x.text()) && b14Goals(x.text()) >= 1;
    }),
    F('goal-badge-follows-count', 'while toggling every day in turn, "Goal met" always matches the rows with 5+ days and appears/disappears at least once', (_c, a) => {
      const x = a(); const t = b14Toggles(x); if (t.n < 28) return false;
      const seen = new Set<number>([b14Goals(x.text())]);
      for (let i = 0; i < t.n; i++) { if (!t.flip(i)) return false; if (!b14ConsistentGoals(x.text())) return false; seen.add(b14Goals(x.text())); }
      return seen.size >= 2;
    }),
    F('progress-bars-proportional', 'each habit has a progress bar whose value follows its n/7 count, before and after a toggle', (_c, a) => {
      const x = a(); const fits = (): boolean => { const p = b14Progress(x.html()); const n = b14Counts(x.text()); return p.length >= n.length && n.length >= 4 && n.every((k) => p.some((v) => Math.abs(v - k) < 0.01 || Math.abs(v - (k * 100) / 7) < 0.5 || Math.abs(v - k / 7) < 0.01)); };
      if (!fits()) return false;
      const p0 = JSON.stringify(b14Progress(x.html())); const t = b14Toggles(x); if (!t.flip(0)) return false;
      return fits() && JSON.stringify(b14Progress(x.html())) !== p0;
    }),
    F('reset-and-empty-summary', 'Reset week clears every mark: all counts 0, total "0 of 28", "No activity yet" shown and no "Goal met"; one mark then removes the empty message', (_c, a) => {
      const x = a(); if (!x.press(/reset/i)) return false;
      const txt = x.text(); const tot = b14Total(txt);
      if (!tot || tot.x !== 0 || tot.cap !== 28 || !/no\s+activity\s+yet/i.test(txt) || b14Goals(txt) !== 0 || b14Counts(txt).some((v) => v !== 0)) return false;
      const t = b14Toggles(x); if (!t.flip(0)) return false;
      const after = x.text();
      return !/no\s+activity\s+yet/i.test(after) && b14Total(after)?.x === 1;
    }),
    F('add-habit', 'typing a name and pressing "Add habit" appends a fifth habit with zero days and the summary becomes "x of 35"', (_c, a) => {
      const x = a(); const inp = x.boundAll().find((c) => typeof c.value === 'string' && /habit|name|new|add/i.test(c.label)) ?? x.boundAll().find((c) => typeof c.value === 'string');
      if (!inp) return false;
      const n0 = b14Counts(x.text()).length; inp.set('Stretch');
      const btn = x.buttons(/add\s*habit/i).find((b) => !b.disabled); if (!btn || !btn.click()) return false;
      const txt = x.text(); const n1 = b14Counts(txt);
      return txt.includes('Stretch') && n1.length === n0 + 1 && n1[n1.length - 1] === 0 && b14Total(txt)?.cap === 35;
    }),
    F('two-column-reflow', 'habit rows lay out in 2 columns on wide screens and 1 column on narrow screens (below 600)', (_c, a) => { const x = a(); x.width(1200); const d = gridCols(x.html()); x.width(480); const m = gridCols(x.html()); return d.includes(2) && m.includes(1); }),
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
  B11: [VIS('light workspace palette, horizontal 3-column layout, card spacing'), { id: 'card-labels', text: 'every task card displays a semantic label/tag distinct from its title', reason: 'tag styling and vocabulary vary freely across valid implementations and cannot be reliably separated from card prose without nominal checks' }],
  B12: [VIS('warm light hospitality palette, centered card, spacing'), { id: 'cross-month-dates', text: 'calendar date arithmetic across arbitrary month boundaries and leap years', reason: 'functional verification tests same-month 3-night vs 5-night calculation; full calendar edge cases are not exhaustively checked' }],
  B14: [VIS('fresh light green palette, card spacing, day toggle styling'), { id: 'best-habit-name', text: 'the summary names the habit with the highest count', reason: 'the best-habit wording and placement vary freely, and attributing a name to a count without nominal checks is not reliable in a static render' }, { id: 'single-definition-reuse', text: 'habit rows come from one reusable definition', reason: 'rows are verified by repeated rendering (four calculated counts), not by how the source factors them' }],
  B13: [VIS('light and dark palette colours, table alignment, typography and spacing'), { id: 'column-alignment', text: 'tabular visual alignment of name, department, salary and status columns', reason: 'layout geometry is not measured without a browser' }],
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
