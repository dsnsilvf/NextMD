import { BREAKPOINTS, STYLE_PROP_LIST, componentAllowed, has, positionalProps, SPEC_VERSION, type Capabilities, type ComponentSpec, type Registry } from '@nextmd/core';
import { CHART_INAPPLICABLE, GLOBAL_FUNCTIONS, METHODS, describeChartApplicability } from '@nextmd/runtime';

const CHART_OPTS = new Set(['aspect', 'color', 'colors', 'grid', 'axes', 'legend', 'labels', 'markers', 'tooltip', 'ymin', 'ymax', 'ticks', 'curve', 'gradient', 'radius']);   // documented in docs/components.md; kept out of the compact catalog
/** Drawing shapes read their own visual props (fill/stroke/…), NOT the box vocabulary (bg/border/pad/rounded): the signature must show the ones this shape really has. */
const DRAW_KEY = ['fill', 'stroke', 'strokeWidth', 'opacity', 'rotate'];
/** Shared by most shapes and summarized once in the "Drawing:" line instead of repeated in every signature. */
const DRAW_COMMON = ['dash', 'cap', 'join', 'miterLimit', 'shadow', 'clip', 'mask', 'maskOpacity', 'animate', 'z', 'transition', 'rightOf', 'leftOf', 'below', 'above', 'gap', 'align'];
const sig = (s: ComponentSpec): string => {
  const ignored = CHART_INAPPLICABLE[s.name] ?? [];   // shared chart options this kind does not draw (@nextmd/runtime): never advertised
  const pos = positionalProps(s).filter((p) => p.name !== 'id' && !ignored.includes(p.name));
  const own = s.props.filter((p) => p.positional === false && !p.universal && p.name !== 'id' && !ignored.includes(p.name));
  const named = s.category === 'Drawing'
    ? [...DRAW_KEY.filter((n) => own.some((p) => p.name === n)), ...own.filter((p) => !DRAW_KEY.includes(p.name) && !DRAW_COMMON.includes(p.name)).map((p) => p.name)]
    : own.filter((p) => !(s.category === 'Visualization' && CHART_OPTS.has(p.name)) && !['fill', 'stroke', 'strokeWidth', 'opacity', 'rotate', 'dash', 'animate', 'rightOf', 'leftOf', 'below', 'above', 'z', 'transition'].includes(p.name)).slice(0, 8).map((p) => p.name);
  const a = [...pos.map((p) => (p.required ? p.name : `${p.name}?`)), ...named.map((n) => `${n}=`)];
  const body = s.body === 'pairs' ? ' ⏎label: value…' : s.body === 'rows' ? ' ⏎a | b…' : s.body === 'lines' ? ' ⏎lines…' : s.body === 'config' ? ' ⏎token: value…' : '';
  return `${s.name}(${a.join(', ')})${body}`;
};
const enumOf = (name: string): string => (STYLE_PROP_LIST.find((d) => d.name === name)?.values ?? []).join('|');
/** The authoring rules that were missing from the catalog (breakpoints, methods, global functions, justify values): every name and number is READ from the live sources. */
export function authoringRules(): string[] {
  const bp = Object.entries(BREAKPOINTS).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}. (≤${v})`).join(' ');
  const byRecv = (r: string) => METHODS.filter((m) => m.receiver === r).map((m) => m.name).join(' ');
  return [
    `Responsive is max-width (desktop-first): the unprefixed value is the WIDEST layout; prefix an arg with ${bp} to override it on narrower surfaces: @grid(cols=4, md.cols=2, sm.cols=1). Never cols=1, md.cols=2, lg.cols=4.`,
    `Chart options are not universal; each is drawn only by these kinds, and elsewhere it is ignored (info inapplicable-prop): ${describeChartApplicability()}.`,
    `Layout values: justify= ${enumOf('justify')} (write justify=between, never space-between); items= ${enumOf('items')}.`,
    `Methods (nothing else exists): string .${byRecv('string').split(' ').join(' .')}; list .${byRecv('list').split(' ').join(' .')}. Global functions: ${Object.keys(GLOBAL_FUNCTIONS).join(' ')}. Anything not listed does not exist (no contains(), no lambdas).`,
  ];
}

/** Compact, copy-pasteable description of what THIS client supports — meant for an LLM system prompt. */
export interface CatalogOptions {
  /** Need-based catalog: list signatures only for these components (names without `@`); the rest are summarized as bare names on one line. */
  components?: string[];
}
export function describeCapabilities(registry: Registry, caps: Capabilities, opts: CatalogOptions = {}): string {
  const lines: string[] = [];
  lines.push(`NextMD ${SPEC_VERSION} (profile: ${caps.profile}). Output a .mdx2 document: Markdown + @components. Children go inside { … } blocks (indentation is cosmetic); leaf components take no block.`);
  lines.push('Args: positional in listed order or name=value; text goes in quotes; a bare word is an enum value or palette name (justify=between, color=green), otherwise a variable reference (an undeclared one in a text prop is accepted as its own name, but a state with that name wins: do not rely on it). {{expr}} interpolates ONLY in Markdown lines, never inside a string argument (write "a" + n); // comment.');
  const lang: string[] = [];
  if (has(caps, 'state')) lang.push('@state x = v', '@computed y = expr', '@if cond / @else', '@for i, x in list');
  if (has(caps, 'userComponents')) lang.push('@component Name(a, v: binding, act: action, n: number = 1) + @slot (binding = writable ref to caller state, action = run later)');
  lang.push('@for x in list key=x.id');
  if (has(caps, 'modules')) lang.push('@module m / @use m.Name / @render m / @main');
  if (has(caps, 'theme')) lang.push('@theme (primary, radius, density, font, mode…; also `@theme dark`)');
  lines.push('Language: ' + lang.join(' · '));
  if (has(caps, 'interactive')) lines.push('Interaction: bind=stateVar on inputs; click=n++ / n = expr' + (has(caps, 'events') ? '; click=emit("name", {data}, "intoVar", {policy: drop|replace|parallel|queue, timeout: ms}) or child @emit(...) sends an event to the host; the target holds {status: idle|pending|success|error} (idle(), busy(x)).' : '.'));
  if (has(caps, 'patches')) lines.push('Updates: give components id="x"; patch with @patch("x", prop=v) + optional body, or @patch ⏎ @set/@data/@insert/@replace/@move/@remove.');
  lines.push(`Universal style props (reactive) on every visual component EXCEPT Drawing shapes: visible= tooltip= bg= fg= border= rounded= pad= w= h= opacity= justify= items=. Drawing shapes do NOT take them: they use fill= stroke= strokeWidth= opacity= rotate= (each signature lists the ones that shape has). disabled/loading on controls block their actions.`);
  const rect = registry.get('rect'); if (rect) lines.push(`Most shapes also take: ${DRAW_COMMON.filter((n) => rect.props.some((p) => p.name === n)).map((n) => `${n}=`).join(' ')}.`);
  lines.push(...authoringRules());
  lines.push('Expressions: + - * / % ** == != < > && || ?? ?: a.b a[i] and built-ins (format.currency/number/percent, math.*, str.*, list.* incl. where/search/sortBy/find/some/every/count/groupBy/countBy/sumBy/pairs/update/removeBy/toggle (fields are NAME strings, no lambdas), len, sum, avg, min, max, round, range, gradient).');
  const byCat = new Map<string, string[]>();
  const need = opts.components ? new Set(opts.components) : null, others: string[] = [];
  for (const s of registry.all()) if (componentAllowed(s, caps) && s.name !== 'emit' || (s.name === 'emit' && has(caps, 'events'))) {
    if (need && !need.has(s.name)) { others.push('@' + s.name); continue; }
    (byCat.get(s.category) ?? byCat.set(s.category, []).get(s.category)!).push(sig(s));
  }
  for (const [cat, items] of byCat) lines.push(`${cat}: ${items.map((x) => '@' + x).join('  ')}`);
  if (others.length) lines.push(`Also available (names only; use positional/named props as above): ${others.join(' ')}`);
  return lines.join('\n');
}
