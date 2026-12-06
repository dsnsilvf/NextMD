import { UNIVERSAL_EVENT_PROPS } from './events';
import { STYLE_PROP_LIST, styleProp, type VisualState } from './style';
export type PropType = 'string' | 'number' | 'boolean' | 'color' | 'enum' | 'any' | 'array' | 'bind' | 'action' | 'url';
export interface PropSpec {
  name: string;
  type: PropType;
  doc: string;
  required?: boolean;
  default?: unknown;
  values?: readonly string[];
  /** false → can only be passed by name. Positional order = declaration order. */
  positional?: boolean;
  /** Shared by (almost) every component; documented once instead of per component. */
  universal?: boolean;
  /** For `bind` props: the kind of value the control can hold. Incompatible bindings are diagnosed, never rendered wrong. */
  bindsTo?: 'scalar' | 'boolean' | 'list';
}
export type BodyKind = 'nodes' | 'pairs' | 'rows' | 'lines' | 'config' | 'sheet' | 'none';
export interface ComponentSpec {
  name: string;
  /** Contextual resolution (ADR-2.7.1-02): a spec with `scope: 'canvas'` is the meaning of `@name` only inside `@canvas`; elsewhere `@name` resolves to the unscoped spec of the same name. */
  scope?: 'canvas';
  category: string;
  doc: string;
  props: PropSpec[];
  /** How the indented body is interpreted. Default 'nodes'. */
  body?: BodyKind;
  example?: string;
  /** Needs interactivity (actions / bindings). Degrades gracefully when the client profile is static. */
  requires?: 'interactive' | 'full';
  /** Feature gate other than the one implied by the category. */
  feature?: string;
  /** Restricts which components may be direct children (semantic constraint). Default: any. */
  allowChildren?: string[];
  /** Accessibility notes (roles, keyboard) — documented, not enforced. */
  a11y?: string;
  /** Alternative property names, e.g. `{ label: 'text' }`. */
  aliases?: Record<string, string>;
  /** Opt out of the universal presentation props (visible, tooltip, bg, …). */
  noUniversal?: boolean;
  /** Visual states this component can show (hover, pressed, focus, disabled…). Defaults to the interactive set + whatever its props imply (see supportedStates). */
  states?: VisualState[];
  /** Named regions (`@slot(name)`/`@header`…) the component accepts, for editors. */
  slots?: string[];
}

/** Presentation/behaviour props every visual component accepts. All take reactive expressions and are typed/validated — never raw CSS. */
export const UNIVERSAL_PROPS: PropSpec[] = [
  ...STYLE_PROP_LIST.map((d): PropSpec => ({ name: d.name, type: 'any', positional: false, universal: true, doc: d.doc })),
  { name: 'style', type: 'any', positional: false, universal: true, doc: 'Named style(s) from @style / the design system: `style=card` or `style="a b"` (later wins).' },
  { name: 'variant', type: 'string', positional: false, universal: true, doc: 'Component variant from @variant / the design system (`@button(variant="neon")`).' },
  { name: 'skew', type: 'number', positional: false, universal: true, doc: 'Visual skew in degrees (−60…60).' },
  { name: 'origin', type: 'enum', values: ['center', 'top', 'bottom', 'left', 'right', 'top left', 'top right', 'bottom left', 'bottom right'], positional: false, universal: true, doc: 'Transform origin.' },
  { name: 'visible', type: 'boolean', positional: false, universal: true, doc: 'false hides the component but keeps it mounted (internal state and focus survive). Use @if to remove it from the tree.' },
  { name: 'tooltip', type: 'string', positional: false, universal: true, doc: 'Hover/focus hint text.' },
  { name: 'opacity', type: 'number', positional: false, universal: true, doc: '0–1.' },
  { name: 'scale', type: 'number', positional: false, universal: true, doc: 'Visual scale 0–4 (1 = normal). Does not change layout.' },
  { name: 'rotate', type: 'number', positional: false, universal: true, doc: 'Visual rotation in degrees (−3600…3600).' },
  { name: 'dx', type: 'number', positional: false, universal: true, doc: 'Visual horizontal offset in px (−300…300). Does not change layout.' },
  { name: 'dy', type: 'number', positional: false, universal: true, doc: 'Visual vertical offset in px (−300…300). Does not change layout.' },
  { name: 'transition', type: 'number', positional: false, universal: true, doc: 'Milliseconds (0–5000) to animate changes of opacity, scale, rotate, dx, dy, bg, border, w, h when their (reactive) values change. Needs the `animation` permission; honors reduced motion.' },
  { name: 'delay', type: 'number', positional: false, universal: true, doc: 'Milliseconds (0–5000) before a transition / animation starts.' },
  { name: 'ease', type: 'enum', values: ['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out'], positional: false, universal: true, doc: 'Easing of transitions and of `animate`.' },
  { name: 'animate', type: 'string', positional: false, universal: true, doc: 'Name of an @animation of this document (or a built-in: pulse, fade, spin, draw). `none` stops it. Needs the `animation` permission; honors reduced motion.' },
];
const NO_UNIVERSAL_CATEGORIES = new Set(['Drawing']);
const NO_UNIVERSAL = new Set(['theme', 'emit', 'tab', 'step']);
/** Finds the property an argument name refers to (handles `onClick` and per-component aliases). */
/** Per-spec lookup tables, built once: resolving an element must not scan ~60 props (own + universal) for every attribute it writes. */
export interface PropIndex { byName: Map<string, PropSpec>; own: PropSpec[]; universal: Map<string, PropSpec>; positional: PropSpec[]; hasDisabled: boolean; hasClick: boolean }
const propIndexes = new WeakMap<ComponentSpec, PropIndex>();
export function propIndex(spec: ComponentSpec): PropIndex {
  let ix = propIndexes.get(spec);
  if (!ix) {
    ix = { byName: new Map(), own: [], universal: new Map(), positional: [], hasDisabled: false, hasClick: false };
    for (const p of spec.props) {
      if (!ix.byName.has(p.name)) ix.byName.set(p.name, p);
      if (p.universal) ix.universal.set(p.name, p); else ix.own.push(p);
      if (p.positional !== false) ix.positional.push(p);
      if (p.name === 'disabled') ix.hasDisabled = true;
      if (p.name === 'click' && p.type === 'action') ix.hasClick = true;
    }
    propIndexes.set(spec, ix);
  }
  return ix;
}
export function findProp(spec: ComponentSpec, name: string): PropSpec | undefined {
  const n = propAlias(name);
  const ix = propIndex(spec);
  const hit = ix.byName.get(spec.aliases && Object.hasOwn(spec.aliases, n) ? spec.aliases[n]! : n);
  if (hit) return hit;
  // A style alias (`background` → `bg`, `padding` → `pad`…) names the same universal property; a component's own prop of that name was found above and wins.
  const d = styleProp(n);
  return d && d.name !== n ? ix.byName.get(d.name) : undefined;
}

export class Registry {
  private specs = new Map<string, ComponentSpec>();
  constructor(specs: ComponentSpec[] = []) { specs.forEach((s) => this.register(s)); }
  register(spec: ComponentSpec): this {
    if (!/^[a-z][A-Za-z0-9_]*(\.[a-z][A-Za-z0-9_]*)*$/.test(spec.name)) throw new Error(`Invalid component name "${spec.name}"`);
    const seen = new Set<string>();
    for (const p of spec.props) {
      if (seen.has(p.name)) throw new Error(`Duplicate prop "${p.name}" in ${spec.name}`);
      seen.add(p.name);
      if (p.type === 'enum' && !p.values?.length) throw new Error(`Enum prop "${p.name}" in ${spec.name} needs values`);
    }
    if (!seen.has('id')) spec = { ...spec, props: [...spec.props, { name: 'id', type: 'string', positional: false, doc: 'Stable identifier (patches, anchors, canvas references)' }] };
    if (!spec.noUniversal && !NO_UNIVERSAL.has(spec.name) && !NO_UNIVERSAL_CATEGORIES.has(spec.category) && !spec.props.some((p) => p.universal)) {
      spec = { ...spec, props: [...spec.props, ...UNIVERSAL_PROPS.filter((u) => !seen.has(u.name)), ...UNIVERSAL_EVENT_PROPS.filter((u) => !seen.has(u.name))] };
    }
    this.specs.set(spec.scope ? `${spec.scope}:${spec.name}` : spec.name, spec);
    return this;
  }
  /** Independent copy (per-instance component scope). */
  clone(): Registry { return new Registry(this.all()); }
  /** `scope` is the enclosing context ('canvas' inside @canvas): a scoped spec wins there, the plain one everywhere else. */
  get(name: string, scope?: 'canvas'): ComponentSpec | undefined { return (scope && this.specs.get(`${scope}:${name}`)) || this.specs.get(name); }
  has(name: string): boolean { return this.specs.has(name); }
  all(): ComponentSpec[] { return [...this.specs.values()]; }
  names(): string[] { return [...new Set(this.all().map((x) => x.name))]; }
  categories(): string[] { return [...new Set(this.all().map((s) => s.category))]; }
}

/** `onClick` → `click`, `onChange` → `change`. */
export function propAlias(name: string): string {
  return /^on[A-Z]/.test(name) ? name[2]!.toLowerCase() + name.slice(3) : name;
}

/** Positional props of a spec, in order. */
export function positionalProps(spec: ComponentSpec): PropSpec[] {
  return propIndex(spec).positional;
}

/** Levenshtein-based "did you mean" helper. */
export function nearest(name: string, candidates: Iterable<string>, maxDist = 3): string | undefined {
  let best: string | undefined, bestD = Infinity;
  for (const c of candidates) {
    const d = distance(name.toLowerCase(), c.toLowerCase());
    if (d < bestD) { bestD = d; best = c; }
  }
  return bestD <= Math.min(maxDist, Math.max(1, Math.floor(name.length / 2))) ? best : undefined;
}
function distance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0]![j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length]![b.length]!;
}

/** `@timeline` is both the classic vertical timeline (data lines) and the motion timeline (`@animate` / `@parallel` children). */
export const isMotionTimeline = (n: { name: string; children: { type: string; name?: string }[] }): boolean => n.name === 'timeline' && n.children.some((c) => c.type === 'Element' && (c.name === 'animate' || c.name === 'parallel'));

const stateSets = new WeakMap<ComponentSpec, ReadonlySet<VisualState>>();
/** Visual states a component can show. Explicit `spec.states` wins; otherwise derived from the props it has. Schemas expose this to editors. */
export function supportedStates(spec: ComponentSpec): ReadonlySet<VisualState> {
  let s = stateSets.get(spec);
  if (!s) {
    const names = new Set(spec.props.map((p) => p.name));
    const out = new Set<VisualState>(spec.states ?? ['hover', 'pressed', 'focus', 'focusVisible', 'active', 'dragging', 'locked']);
    if (!spec.states) {
      if (names.has('disabled')) out.add('disabled');
      if (names.has('readonly')) out.add('readonly');
      if (names.has('loading')) out.add('loading');
      if (names.has('error') || names.has('valid') || names.has('required')) out.add('invalid');
      if (names.has('selected') || /^(tab|chip|option|navitem|item)$/.test(spec.name)) out.add('selected');
      if (spec.props.some((p) => p.type === 'bind' && p.bindsTo === 'boolean') || /^(switch|checkbox|radio)$/.test(spec.name)) out.add('checked');
      if (/^(accordion|dropdown|menu|drawer|collapse|sidebar|details)$/.test(spec.name)) out.add('expanded');
    }
    stateSets.set(spec, s = out);
  }
  return s;
}
