import { componentAllowed, has, positionalProps, SPEC_VERSION, type Capabilities, type ComponentSpec, type Registry } from '@nextmd/core';

const CHART_OPTS = new Set(['aspect', 'color', 'colors', 'grid', 'axes', 'legend', 'labels', 'markers', 'tooltip', 'ymin', 'ymax', 'ticks', 'curve', 'gradient', 'radius']);   // documented in docs/components.md; kept out of the compact catalog
const sig = (s: ComponentSpec): string => {
  const pos = positionalProps(s).filter((p) => p.name !== 'id');
  const named = s.props.filter((p) => p.positional === false && !p.universal && p.name !== 'id' && !(s.category === 'Visualization' && CHART_OPTS.has(p.name)) && !['fill', 'stroke', 'strokeWidth', 'opacity', 'rotate', 'dash', 'animate', 'rightOf', 'leftOf', 'below', 'above', 'z', 'transition'].includes(p.name));
  const a = [...pos.map((p) => (p.required ? p.name : `${p.name}?`)), ...named.slice(0, 8).map((p) => `${p.name}=`)];
  const body = s.body === 'pairs' ? ' ⏎label: value…' : s.body === 'rows' ? ' ⏎a | b…' : s.body === 'lines' ? ' ⏎lines…' : s.body === 'config' ? ' ⏎token: value…' : '';
  return `${s.name}(${a.join(', ')})${body}`;
};

/** Compact, copy-pasteable description of what THIS client supports — meant for an LLM system prompt. */
export interface CatalogOptions {
  /** Need-based catalog: list signatures only for these components (names without `@`); the rest are summarized as bare names on one line. */
  components?: string[];
}
export function describeCapabilities(registry: Registry, caps: Capabilities, opts: CatalogOptions = {}): string {
  const lines: string[] = [];
  lines.push(`NextMD ${SPEC_VERSION} (profile: ${caps.profile}). Output a .mdx2 document: Markdown + @components. Children go inside { … } blocks (indentation is cosmetic); leaf components take no block.`);
  lines.push('Args: positional in listed order or name=value; bare words are strings (color=blue). {{expr}} interpolates; // comment.');
  const lang: string[] = [];
  if (has(caps, 'state')) lang.push('@state x = v', '@computed y = expr', '@if cond / @else', '@for i, x in list');
  if (has(caps, 'userComponents')) lang.push('@component Name(a, v: binding, act: action, n: number = 1) + @slot (binding = writable ref to caller state, action = run later)');
  lang.push('@for x in list key=x.id');
  if (has(caps, 'modules')) lang.push('@module m / @use m.Name / @render m / @main');
  if (has(caps, 'theme')) lang.push('@theme (primary, radius, density, font, mode…; also `@theme dark`)');
  lines.push('Language: ' + lang.join(' · '));
  if (has(caps, 'interactive')) lines.push('Interaction: bind=stateVar on inputs; click=n++ / n = expr' + (has(caps, 'events') ? '; click=emit("name", {data}, "intoVar", {policy: drop|replace|parallel|queue, timeout: ms}) or child @emit(...) sends an event to the host; the target holds {status: idle|pending|success|error} (idle(), busy(x)).' : '.'));
  if (has(caps, 'patches')) lines.push('Updates: give components id="x"; patch with @patch("x", prop=v) + optional body, or @patch ⏎ @set/@data/@insert/@replace/@move/@remove.');
  lines.push('Any component also takes (reactive): visible= tooltip= bg= border= rounded= pad= w= h= opacity=. disabled/loading on controls block their actions.');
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
