import { STATE_ORDER, type ComponentSpec } from '@nextmd/core';
import { p } from './shared';

const STATE_DOC: Record<string, string> = {
  hover: 'Pointer over the component.', pressed: 'Pointer or key held down (or a toggle that is on).', focus: 'Focus is inside the component.', focusVisible: 'Keyboard focus (the mandatory focus indicator is never removed).',
  selected: 'Selected item (tab, list row, chip).', checked: 'Checked checkbox / switch / radio.', expanded: 'Open accordion, menu or drawer.', active: 'Current item (current page, current step).',
  invalid: 'Failed validation.', dragging: 'Being dragged.', loading: 'Busy.', readonly: 'Shown but not editable.', disabled: 'Not interactive. A style cannot make a disabled component look or act enabled.', locked: 'The document is locked by the host (Interaction Lock).',
};
const noUi = { noUniversal: true } as const;

/** Style declarations (Phase 2.5). They render nothing: the runtime reads them into the cascade. */
export const styleSpecs: ComponentSpec[] = [
  {
    category: 'Style', name: 'style', doc: 'Named, reusable style. Body: `property: value` lines (typed style properties only, values may be expressions over @state) and visual-state blocks (`@hover`, `@pressed`…). Use it with `style=name`. Inside a @theme it styles that component or names a style of that theme.',
    props: [p('name', 'string', 'Style name, or a component name inside @theme (`@style(button)`)', { required: true }), p('extends', 'string', 'Other style(s) to start from (space separated)', { positional: false })],
    example: '@style(action) {\n  bg: primary\n  fg: white\n  rounded: 12\n  pad: [2, 4]\n  @hover {\n    opacity: 0.85\n  }\n}\n@button("Ok", style=action)', body: 'sheet', ...noUi, allowChildren: STATE_ORDER.slice(),
  },
  {
    category: 'Style', name: 'variant', doc: 'A variant of a component: `@variant(button.neon)` then `@button("Go", variant="neon")`. Same body as @style.',
    props: [p('name', 'string', 'component.variant', { required: true }), p('extends', 'string', 'Other style(s) to start from', { positional: false })],
    example: '@variant(button.neon) {\n  bg: none\n  fg: "#22d3ee"\n  border: "#22d3ee"\n  shadow: glow\n}\n@button("Iniciar", variant="neon")', body: 'sheet', ...noUi, allowChildren: STATE_ORDER.slice(),
  },
  {
    category: 'Style', name: 'useTheme', doc: 'Selects which named @theme of this document is active (reactive: it may be an expression over @state). Tokens and component styles of the active theme apply on top of the base theme.',
    props: [p('name', 'string', 'Theme name', { required: true })], example: '@state mode = "dark"\n@theme(dark) {\n  background: "#111827"\n}\n@theme(light) {\n  background: "#ffffff"\n}\n@useTheme(mode)', body: 'none', ...noUi,
  },
  {
    category: 'Style', name: 'scope', doc: 'Applies a named theme (and/or design tokens) only to its children. A document cannot affect anything outside its own view.',
    props: [p('theme', 'string', 'Named @theme of this document to activate for the subtree', { positional: false })], example: '@scope(theme="dark") {\n  @card {\n    Escuro\n  }\n}', body: 'nodes', ...noUi,
  },
  ...STATE_ORDER.map((s): ComponentSpec => ({ category: 'Style', name: s, doc: `Visual state block inside @style / @variant / @style of a @theme. ${STATE_DOC[s]}`, props: [], example: `@style(x)\n  bg: surface\n  @${s}\n    opacity: 0.8`, body: 'sheet', ...noUi, allowChildren: [] })),
];
