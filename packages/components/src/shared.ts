import type { PropSpec, PropType } from '@nextmd/core';

export type PO = Partial<Pick<PropSpec, 'default' | 'required' | 'values' | 'positional' | 'bindsTo'>>;
export const p = (name: string, type: PropType, doc: string, o: PO = {}): PropSpec => ({ name, type, doc, ...o });
export const e = (name: string, values: string[], doc: string, def?: string, o: PO = {}): PropSpec => p(name, 'enum', doc, { values, default: def, ...o });
export const named = { positional: false } as const;

/** Shared by every form control: validation display, disabled/readonly/required, helper text. All reactive. */
export const controlProps = (): PropSpec[] => [
  p('disabled', 'boolean', 'Not interactive; cannot change its binding or run actions. An invalid expression also disables it', { ...named, default: false }),
  p('readonly', 'boolean', 'Shows the value but cannot be edited', { ...named, default: false }),
  p('required', 'boolean', 'Marks the field as required (label asterisk, aria-required)', { ...named, default: false }),
  p('error', 'any', 'Error message (reactive validation): shown under the field, sets aria-invalid. Empty/false = valid', named),
  p('helperText', 'string', 'Helper text under the field', named),
];
export const field = (extra: PropSpec[], kind: 'scalar' | 'boolean' | 'list' = 'scalar'): PropSpec[] => [
  p('label', 'string', 'Field label', { default: '' }),
  p('bind', 'bind', 'Reactive @state variable to bind', { ...named, bindsTo: kind }),
  p('change', 'action', 'Runs after the value changes', named),
  ...extra, ...controlProps(),
];

export const chartOpts = [
  p('aspect', 'number', 'Width/height ratio (0.2–5); overrides height', named), p('color', 'color', 'Series color', named), p('colors', 'array', 'Palette (list of colors) for series/slices', named),
  p('stroke', 'number', 'Line/outline width (0.5–12)', named), p('grid', 'boolean', 'Show grid lines', { ...named, default: true }), p('axes', 'boolean', 'Show axis labels', { ...named, default: true }),
  p('legend', 'boolean', 'Show legend', named), p('labels', 'boolean', 'Show value labels', named), p('markers', 'boolean', 'Show point markers', { ...named, default: true }),
  p('tooltip', 'boolean', 'Hover tooltips', { ...named, default: true }), p('ymin', 'number', 'Fixed domain minimum', named), p('ymax', 'number', 'Fixed domain maximum', named),
  p('ticks', 'number', 'Number of grid intervals (2–10)', named), p('curve', 'boolean', 'Smooth line', named), p('gradient', 'boolean', 'Gradient fill under line/bars', named), p('radius', 'number', 'Bar corner radius', named),
];

/** Axis titles and value scale: only the Cartesian charts (bar, line, area) have axes. */
export const axisProps = [p('xlabel', 'string', 'X axis title', named), p('ylabel', 'string', 'Y axis title', named), e('yscale', ['linear', 'log'], 'Y scale', 'linear', named)];
