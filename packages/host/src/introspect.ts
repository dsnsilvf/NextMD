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
