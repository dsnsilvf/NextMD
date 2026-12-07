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

export interface Requirement { id: string; text: string; check: (c: Ctx) => boolean }
export interface RequirementResult { id: string; text: string; ok: boolean }
export interface RequirementReport { scenario: string; total: number; met: number; unmet: string[]; results: RequirementResult[] }
interface El { name: string; args: { name?: string; value: any }[]; line: number }
export interface Ctx {
  els: El[]; defs: string[]; html: string; text: string; src: string;
  /** elements whose name equals `n` (or starts with `n.` for a family such as `chart`) */
  all(n: string): El[]; count(...n: string[]): number; arg(n: string): El[]; argPrefixed(prefix: string): number; htmlCount(re: RegExp): number;
}
const reg = createDefaultRegistry();
const walk = (nodes: any[], out: El[], defs: string[]) => { for (const n of nodes) {
  if (n.type === 'Element') { out.push({ name: n.name, args: n.args, line: n.span?.start?.line ?? 0 }); walk(n.children ?? [], out, defs); }
  else if (n.type === 'Component') { defs.push(n.name); walk(n.children, out, defs); }
  else if (n.type === 'For') walk(n.children, out, defs);
  else if (n.type === 'If') for (const b of n.branches) walk(b.children, out, defs); } };
export function contextOf(source: string): Ctx {
  const doc = parse(source).document; const els: El[] = [], defs: string[] = []; walk(doc.children, els, defs);
  let html = '', text = ''; let rnodes: any[] = [];
  try { const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never); inst.runtime.setSurface({ width: 1200 }); const flat = (ns: any[], o: any[] = []): any[] => { for (const n of ns) if (n?.type === 'element') { o.push(n); flat(n.children ?? [], o); } return o; }; rnodes = flat(inst.runtime.render().nodes); html = renderToStaticMarkup(createElement(NextMDView, { runtime: inst.runtime })); text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); inst.runtime.destroy?.(); } catch { /* a document that cannot render meets no rendered requirement */ }
  const is = (e: El, n: string) => e.name === n || e.name.startsWith(n + '.');
  const nm = (x: string, n: string) => x === n || x.startsWith(n + '.');
  /** `count` = uses in the source or elements actually rendered, whichever is larger (a `@for` that renders three cards is three cards). */
  return { els, defs, html, text, src: source, all: (n) => els.filter((e) => is(e, n)), count: (...n) => Math.max(els.filter((e) => n.some((x) => is(e, x))).length, rnodes.filter((e) => n.some((x) => nm(e.name, x))).length),
    arg: (n) => els.filter((e) => e.args.some((a) => a.name === n)), argPrefixed: (p) => els.reduce((s, e) => s + e.args.filter((a) => a.name?.startsWith(p + '.')).length, 0), htmlCount: (re) => (html.match(re) ?? []).length };
}
const custom = (c: Ctx, min: number) => c.defs.some((d) => c.els.filter((e) => e.name === d).length >= min);
const responsive = (c: Ctx) => c.argPrefixed('sm') + c.argPrefixed('md') + c.argPrefixed('lg') >= 1 || /\bsurface\.width\b/.test(c.src);   // breakpoint arguments or an expression on the surface width
const interactive = (c: Ctx) => c.htmlCount(/<(input|button|select|textarea)\b|<a\s[^>]*href/g);
const disabledCtl = (c: Ctx) => c.htmlCount(/<(input|button|select|textarea)\b[^>]*\bdisabled\b/g) >= 1;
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
    { id: 'cards', text: 'three feature cards and three plans', check: (c) => c.count('card') >= 6 },
  ],
  B05: [
    { id: 'composer', text: 'a message composer (input)', check: (c) => c.count('input', 'textarea') >= 1 },
    { id: 'scroll', text: 'a scrolling messages area', check: (c) => c.count('scrollarea') >= 1 },
    { id: 'responsive', text: 'tablet/mobile behaviour (breakpoint arguments)', check: responsive },
    { id: 'avatars', text: 'avatars', check: (c) => c.count('avatar') >= 1 },
  ],
  B06: [
    { id: 'grid-4321', text: 'a product grid with columns changing at three breakpoints (4/3/2/1)', check: (c) => c.all('grid').some((g) => g.args.some((a) => a.name === 'cols')) && c.argPrefixed('lg') + c.argPrefixed('md') + c.argPrefixed('sm') >= 3 },
    { id: 'sold-out', text: 'a disabled button for the sold-out product', check: disabledCtl },
    { id: 'in-stock', text: 'an in-stock toggle', check: (c) => c.count('switch', 'checkbox', 'toggle') >= 1 },
    { id: 'pagination', text: 'pagination', check: (c) => c.count('pagination') >= 1 },
    { id: 'search', text: 'a search input', check: (c) => c.count('input') >= 1 },
    { id: 'badges', text: 'badges (Sale, Sold out)', check: (c) => c.count('badge') >= 2 },
  ],
  B07: [
    { id: 'navigation', text: 'side navigation with sections', check: (c) => c.count('navigation', 'sidebar', 'tabs') >= 1 },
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
    { id: 'button-variants', text: 'solid / ghost / danger buttons', check: (c) => new Set(c.all('button').flatMap((b) => b.args.filter((a) => a.name === 'variant').map((a) => a.value.name ?? a.value.value))).size >= 3 },
    { id: 'disabled', text: 'a disabled button', check: disabledCtl },
    { id: 'input-error', text: 'an input with an error', check: (c) => c.all('input').some((e) => e.args.some((a) => a.name === 'error')) },
    { id: 'badge', text: 'a badge', check: (c) => c.count('badge') >= 1 },
    { id: 'card', text: 'a card', check: (c) => c.count('card') >= 1 },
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
export const requirementsFor = (scenario: string): Requirement[] => REQUIREMENTS[scenario] ?? [];
/** Checks every requirement of `scenario` on `source` (a document that does not parse/render simply meets fewer). */
export function verifyRequirements(scenario: string, source: string): RequirementReport {
  const rs = requirementsFor(scenario); const ctx = contextOf(source);
  const results = rs.map((r) => { let ok = false; try { ok = !!r.check(ctx); } catch { ok = false; } return { id: r.id, text: r.text, ok }; });
  return { scenario, total: rs.length, met: results.filter((r) => r.ok).length, unmet: results.filter((r) => !r.ok).map((r) => r.id), results };
}
void reg;
