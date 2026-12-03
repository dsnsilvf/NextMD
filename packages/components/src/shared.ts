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
