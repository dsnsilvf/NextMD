import type { ComponentSpec, PropSpec } from '@nextmd/core';
import { e, field, named, p } from './shared';

type X = Omit<ComponentSpec, 'name' | 'category' | 'doc' | 'props' | 'example'>;
const mk = (category: string, name: string, doc: string, props: PropSpec[], example: string, extra: X = {}): ComponentSpec => ({ category, name, doc, props, example, requires: 'interactive', ...extra });

const OPTIONS = 'List of options: strings, numbers or { label, value, icon?, disabled? } objects. The bound value is the option value.';
const options = () => p('options', 'array', OPTIONS, { ...named, default: [] });
const look = () => [
  e('variant', ['primary', 'secondary', 'ghost', 'danger', 'outline'], 'Style', 'secondary', named),
  p('color', 'color', 'Accent color or semantic token', named),
  e('size', ['sm', 'md', 'lg'], 'Size', 'md', named),
];
const btnState = () => [
  p('disabled', 'boolean', 'Not interactive. An invalid expression also disables it', { ...named, default: false }),
  p('loading', 'boolean', 'Busy: spinner, blocks interaction', { ...named, default: false }),
];
const menu = 'Children: @item(text, click=…) entries and @divider. Arrow keys / Home / End / Esc / Enter work; choosing an item closes the menu.';

export const controlSpecs: ComponentSpec[] = [
  mk('Buttons', 'buttongroup', 'Groups buttons. With `options`, it is a single-choice group bound to `bind`; without, it just lays out child @button actions side by side.', [
    p('label', 'string', 'Accessible group label', { default: '' }), p('bind', 'bind', 'State variable receiving the chosen option value', { ...named, bindsTo: 'scalar' }), options(), p('change', 'action', 'Runs after the choice changes', named),
    ...look(), p('vertical', 'boolean', 'Stack vertically', { ...named, default: false }), p('disabled', 'boolean', 'Disables the group', { ...named, default: false }),
  ], '', { allowChildren: ['button', 'iconbutton', 'toggle', 'dropdown', 'split'], a11y: 'role=group; options render aria-pressed buttons.' }),
  mk('Buttons', 'segmented', 'Segmented control: exclusive choice bound to state.', [...field([options(), ...look().slice(1), p('block', 'boolean', 'Full width', { ...named, default: false })]).filter((x) => x.name !== 'required' && x.name !== 'helperText')], '', { a11y: 'role=radiogroup; Left/Right/Up/Down/Home/End move the choice.' }),
  mk('Buttons', 'toggle', 'Toggle button: pressed/unpressed, bound to a boolean.', [p('text', 'string', 'Label', { default: '' }), p('bind', 'bind', 'State variable (true/false)', { ...named, bindsTo: 'boolean' }), p('icon', 'string', 'Icon name', named), ...look(), p('change', 'action', 'Runs after toggling', named), ...btnState()], '', { body: 'none', aliases: { label: 'text' }, a11y: 'aria-pressed.' }),
  mk('Buttons', 'iconbutton', 'Compact button with only an icon. Label it with `label` or `tooltip` (accessible name).', [p('icon', 'string', 'Icon name (see @glyph)', { required: true }), p('click', 'action', 'Action', named), p('label', 'string', 'Accessible name', named), ...look(), p('pressed', 'boolean', 'Toggle state', named), ...btnState()], '', { body: 'none', a11y: 'aria-label from label or tooltip.' }),
  mk('Buttons', 'dropdown', `Button that opens a menu of actions. ${menu}`, [p('text', 'string', 'Label', { default: '' }), p('icon', 'string', 'Icon', named), ...look(), e('align', ['left', 'right'], 'Menu alignment', 'left', named), ...btnState()], '', { allowChildren: ['item', 'divider'], a11y: 'aria-haspopup=menu; role=menu/menuitem.' }),
  mk('Buttons', 'split', `Split button: the main action plus a caret that opens secondary actions. ${menu}`, [p('text', 'string', 'Label', { default: '' }), p('click', 'action', 'Main action', named), p('icon', 'string', 'Icon', named), ...look(), e('align', ['left', 'right'], 'Menu alignment', 'right', named), ...btnState()], '', { allowChildren: ['item', 'divider'], a11y: 'Two buttons: action + aria-haspopup menu.' }),
  mk('Buttons', 'item', 'Entry of @dropdown / @split.', [p('text', 'string', 'Label (or give a block body for rich content: icon + text + badge…; no interactive controls inside)', { default: '' }), p('click', 'action', 'Action', named), p('icon', 'string', 'Icon', named), p('color', 'color', 'Tone (e.g. danger)', named), p('disabled', 'boolean', 'Not selectable', { ...named, default: false })], '', { noUniversal: true, aliases: { label: 'text' } }),
  mk('Controls', 'combobox', 'Searchable single choice: type to filter the options, pick with mouse or keyboard.', field([options(), p('placeholder', 'string', 'Placeholder', { ...named, default: '' }), p('emptyText', 'string', 'Shown when nothing matches', { ...named, default: '' })]), '', { body: 'none', a11y: 'role=combobox + listbox; Up/Down/Enter/Esc; aria-activedescendant.' }),
  mk('Controls', 'multiselect', 'Searchable multiple choice bound to a list; selected values show as removable chips.', field([options(), p('placeholder', 'string', 'Placeholder', { ...named, default: '' }), p('max', 'number', 'Maximum selections', named), p('emptyText', 'string', 'Shown when nothing matches', { ...named, default: '' })], 'list'), '', { body: 'none', a11y: 'listbox aria-multiselectable; Backspace removes the last chip.' }),
  mk('Controls', 'checkboxgroup', 'Group of checkboxes bound to a list of the checked option values.', field([options(), p('inline', 'boolean', 'Lay out in a row', { ...named, default: false })], 'list'), '', { body: 'none', a11y: 'role=group of checkboxes.' }),
  mk('Controls', 'rangeslider', 'Two-handle slider bound to [min, max].', field([p('min', 'number', 'Minimum', { ...named, default: 0 }), p('max', 'number', 'Maximum', { ...named, default: 100 }), p('step', 'number', 'Step', { ...named, default: 1 })], 'list'), '', { body: 'none', a11y: 'Two native range inputs labelled minimum / maximum.' }),
  mk('Controls', 'rating', 'Interactive star rating bound to a number (0 = none).', field([p('max', 'number', 'Stars', { ...named, default: 5 }), p('clearable', 'boolean', 'Clicking the current value clears it', { ...named, default: true })]).filter((x) => x.name !== 'helperText'), '', { body: 'none', a11y: 'role=radiogroup; arrow keys change the value.' }),
  mk('Controls', 'counter', 'Number with − / + buttons.', field([p('min', 'number', 'Minimum', named), p('max', 'number', 'Maximum', named), p('step', 'number', 'Step', { ...named, default: 1 })]), '', { body: 'none', a11y: 'role=spinbutton; Up/Down/Home/End.' }),
];
