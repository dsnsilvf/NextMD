import { supportedStates, type ComponentSpec, type Registry } from '@nextmd/core';

/** Machine-readable component schema for tooling (Studio SDK, editors, AI catalogs). Data only — no behaviour. */
export interface ComponentSchema {
  name: string; category: string; doc: string; body: string; requires?: string; feature?: string;
  props: { name: string; type: string; doc: string; required: boolean; default?: unknown; values?: readonly string[]; universal: boolean; positional: boolean }[];
  states: string[]; slots: string[]; allowChildren?: string[]; events: string[]; reactiveProps: string[]; animatableProps: string[];
}
const ANIMATABLE = new Set(['opacity', 'scale', 'rotate', 'dx', 'dy', 'bg', 'color', 'width', 'height', 'w', 'h', 'x', 'y', 'cx', 'cy', 'r', 'rx', 'ry', 'fill', 'stroke', 'strokeWidth', 'sweep', 'start', 'inner']);
export function componentSchema(spec: ComponentSpec): ComponentSchema {
  const props = spec.props.map((p) => ({ name: p.name, type: p.type, doc: p.doc, required: !!p.required, default: p.default, values: p.values, universal: !!p.universal, positional: p.positional !== false }));
  return {
    name: spec.name, category: spec.category, doc: spec.doc, body: spec.body ?? 'nodes', requires: spec.requires, feature: spec.feature,
    props, states: [...supportedStates(spec)], slots: spec.slots ?? [], allowChildren: spec.allowChildren,
    events: spec.props.filter((p) => p.type === 'action').map((p) => p.name),
    reactiveProps: props.filter((p) => p.type !== 'action').map((p) => p.name),   // every typed prop accepts a reactive expression
    animatableProps: props.filter((p) => ANIMATABLE.has(p.name)).map((p) => p.name),
  };
}
export function componentSchemas(registry: Registry, category?: string): ComponentSchema[] {
  return registry.all().filter((s) => !category || s.category === category).map(componentSchema);
}

import type { RElement, RNode, Sx } from '@nextmd/core';
/** What an AUTHOR may see about a node: its schema, accepted/rejected props, effective style and where each declaration came from. No host policy, no other documents. */
export interface StyleInspection {
  found: boolean; key?: string; id?: string; component?: string;
  schema?: ComponentSchema;
  props: { accepted: string[]; unknown: string[] };
  style: { box: Record<string, unknown>; self: Record<string, unknown>; states: Record<string, Record<string, unknown>> };
  /** declaration → layer that won ("host design system", "document theme", "variant", "named style", "component property"…) */
  origins: Record<string, string>;
  /** Origin label of the variant / named-style layer when one contributed (the layer, not the author's name for it). */
  variant?: string; namedStyle?: string;
  /** CSS-variable tokens visible to this node (names only → resolved values). */
  tokens: Record<string, string>;
  activeStates: string[];
  stats: { nodes: number };
  /** Reactive dependencies and budget consumption of this node's last resolution (children included). `budget.limits` are the document's deterministic limits. Absent when the node is not cached. */
  reactive?: { dependsOn: string[]; budget: { steps: number; nodes: number; limits: { maxSteps: number; maxNodes: number; maxOperations: number } } };
}
const flat = (ns: RNode[], out: RElement[] = []): RElement[] => { for (const n of ns) if (n.type === 'element') { out.push(n); flat(n.children, out); } return out; };
export function inspectNode(nodes: RNode[], target: string, registry: Registry, theme?: { vars?: Record<string, string> }): StyleInspection {
  const all = flat(nodes), e = all.find((n) => n.id === target || n.key === target);
  const empty: StyleInspection = { found: false, props: { accepted: [], unknown: [] }, style: { box: {}, self: {}, states: {} }, origins: {}, tokens: {}, activeStates: [], stats: { nodes: all.length } };
  if (!e) return empty;
  const spec = registry.get(e.name), sx: Sx = e.sx ?? {};
  const names = new Set(spec?.props.map((p) => p.name) ?? []);
  const given = Object.keys(e.props);
  const tokens: Record<string, string> = {};
  for (const [k, v] of Object.entries(theme?.vars ?? {})) if (k.startsWith('--nmd-')) tokens[k] = v;
  return {
    found: true, key: e.key, id: e.id, component: e.name, schema: spec ? componentSchema(spec) : undefined,
    props: { accepted: [...new Set([...given.filter((k) => names.has(k)), ...Object.entries(sx.origins ?? {}).filter(([, o]) => o === 'component properties').map(([k]) => k.replace(/^.*:/, ''))])], unknown: given.filter((k) => !names.has(k)) },
    style: { box: { ...(sx.box ?? {}) }, self: { ...(sx.self ?? {}) }, states: Object.fromEntries(Object.entries(sx.states ?? {}).map(([k, v]) => [k, { ...v }])) },
    origins: { ...(sx.origins ?? {}) },
    variant: Object.values(sx.origins ?? {}).find((o) => /^variant/.test(o)), namedStyle: Object.values(sx.origins ?? {}).find((o) => /^named style/.test(o)),
    tokens, activeStates: [e.props.disabled ? 'disabled' : '', e.props.loading ? 'loading' : '', e.props.checked ? 'checked' : '', e.props.selected ? 'selected' : ''].filter(Boolean),
    stats: { nodes: all.length },
  };
}
