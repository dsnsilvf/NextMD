import { extraSpecs, INTERACTIVE_COMPONENTS, CHILD_RULES } from './extra';
import { styleSpecs } from './style';
import { layoutSpecs } from './layout';
import { axisProps, chartOpts, e, field, named, p } from './shared';
export { controlProps, field } from './shared';
import { Registry, type BodyKind, type ComponentSpec, type PropSpec } from '@nextmd/core';

const mk = (category: string, name: string, doc: string, props: PropSpec[], example: string, body?: BodyKind, extra: Partial<ComponentSpec> = {}): ComponentSpec => ({ category, name, doc, props, example, body, ...extra });

const stroke = [
  p('fill', 'color', 'Fill color or gradient(...)', named), p('stroke', 'color', 'Stroke color', named), p('strokeWidth', 'number', 'Stroke width', { ...named, default: 1 }),
  p('opacity', 'number', 'Opacity 0..1', { ...named, default: 1 }), p('id', 'string', 'Identifier for connections and relative placement', named),
  p('rotate', 'number', 'Rotation in degrees around the center', { ...named, default: 0 }), p('dash', 'any', 'Dashed stroke: true or a list of lengths [dash, gap, …]', named), e('cap', ['butt', 'round', 'square'], 'Stroke line cap', 'butt', named), e('join', ['miter', 'round', 'bevel'], 'Stroke line join', 'miter', named), p('miterLimit', 'number', 'Miter limit 1..20', named),
  p('shadow', 'array', 'Limited drop shadow [dx, dy, blur, color]', named), p('clip', 'string', 'Id of a geometry shape that clips this one', named), p('mask', 'string', 'Id of a geometry shape used as (restricted) mask', named), p('maskOpacity', 'number', 'Mask strength 0..1', named),
  e('animate', ['none', 'fade', 'pulse', 'spin', 'draw'], 'Built-in animation', 'none', named),
];
const inter = [
  p('click', 'action', 'Runs when the shape is clicked (e.g. selected = "a")', named), p('transition', 'number', 'Seconds of CSS transition when reactive props change', named), p('z', 'number', 'Layer (higher = on top)', { ...named, default: 0 }),
];
const rel = [
  ...inter,
  p('rightOf', 'string', 'Place to the right of the sibling with this id', named), p('leftOf', 'string', 'Place to the left of sibling id', named),
  p('below', 'string', 'Place below sibling id', named), p('above', 'string', 'Place above sibling id', named),
  p('gap', 'number', 'Distance for relative placement / stack spacing', { ...named, default: 24 }),
  e('align', ['start', 'center', 'end'], 'Cross-axis alignment for relative placement', 'center', named),
];
const seriesProps = [p('title', 'string', 'Chart title', { default: '' }), p('height', 'number', 'Height in px', { default: 220 }), p('data', 'array', 'Alternative to the body: list of {label, value}', named), p('format', 'string', 'Value format: number | currency | percent', { ...named, default: 'number' }), ...chartOpts];

export { extraSpecs };
export const nativeSpecs: ComponentSpec[] = [
  // Layout
  mk('Layout', 'grid', 'Responsive grid with N equal columns.', [p('cols', 'number', 'Columns', { default: 2 }), p('gap', 'number', 'Gap (1 = 4px)', { default: 4 })], ''),
  mk('Layout', 'row', 'Horizontal flex row.', [p('gap', 'number', 'Gap (1 = 4px)', { default: 3 }), e('align', ['start', 'center', 'end', 'stretch'], 'Vertical alignment', 'center', named), p('wrap', 'boolean', 'Wrap items', { ...named, default: true })], ''),
  mk('Layout', 'column', 'Vertical flex column.', [p('gap', 'number', 'Gap (1 = 4px)', { default: 3 }), e('align', ['start', 'center', 'end', 'stretch'], 'Horizontal alignment', 'stretch', named)], ''),
  mk('Layout', 'box', 'Generic container: ONE visible box. Its size (w, h, min/max, ratio), padding, background, border, radius, shadow, overflow and alignment (items, justify, flex) all describe the same element, so a 40×40 coloured circle with a centred icon is just a box. Column flow by default (`flex=row` for a row).', [p('gap', 'number', 'Gap (1 = 4px)', { default: 0 }), e('align', ['start', 'center', 'end', 'stretch'], 'Cross-axis alignment of children', 'stretch', named)], ''),
  mk('Layout', 'stack', 'Vertical stack with spacing (alias of column with larger gap).', [p('gap', 'number', 'Gap (1 = 4px)', { default: 4 })], ''),
  mk('Layout', 'spacer', 'Flexible or fixed blank space.', [p('size', 'number', 'Height in units (1 = 4px)', { default: 4 })], ''),
  mk('Layout', 'divider', 'Horizontal rule with optional label.', [p('label', 'string', 'Centered label', { default: '' })], '', 'none'),
  // Interface
  mk('Interface', 'card', 'Surface container with optional title.', [p('title', 'string', 'Card title', { default: '' }), p('subtitle', 'string', 'Subtitle', { default: '' })], ''),
  mk('Interface', 'badge', 'Small status label: text, or a block body (icon + text…).', [p('text', 'string', 'Label (or use a block body)', { default: '' }), e('variant', ['default', 'secondary', 'outline', 'destructive'], 'Neutral style (like @button). Ignored when `color` is given', 'default', named), p('color', 'color', 'Semantic tint (success, warning, danger, info, blue…); overrides `variant`', named)], '', 'nodes'),
  mk('Interface', 'avatar', 'Circular avatar with initials or image.', [p('name', 'string', 'Name (used for initials)', { default: '' }), p('src', 'url', 'Image URL (subject to resource policy)', named), p('size', 'number', 'Size in px', { default: 40 })], '', 'none'),
  mk('Interface', 'tabs', 'Tab container; children must be @tab. Optional bind= holds the active tab (index, or the tab title) so buttons/other components can switch tabs.', [p('bind', 'bind', 'State variable with the active tab (index or title)', named), p('change', 'action', 'Runs when the user switches tab', named)], ''),
  mk('Interface', 'label', 'Rich header of a @tab or @accordion (icon, badge, text…): replaces `title`.', [], '', 'nodes'),
  mk('Interface', 'tab', 'A panel inside @tabs. Title text, or a child @label for a rich header (then give the tab an `id`).', [p('title', 'string', 'Tab label', { default: '' })], ''),
  mk('Interface', 'accordion', 'Collapsible section. Header: `title`, or a child @label.', [p('title', 'string', 'Header', { default: '' }), p('open', 'boolean', 'Initially open (uncontrolled)', { default: false }), p('bind', 'bind', 'State variable (true/false) controlling open/closed', named), p('change', 'action', 'Runs when it opens or closes', named)], ''),
  mk('Interface', 'accordions', 'Group of @accordion items: one open at a time by default, `multiple=true` allows several. bind= holds the open item (its id, else its title) or, with multiple, a list of them.', [p('multiple', 'boolean', 'Allow several open items', { ...named, default: false }), p('bind', 'bind', 'State variable: open item key (string) or list of keys', named), p('change', 'action', 'Runs when an item opens or closes', named)], ''),
  mk('Interface', 'link', 'Link: text (or any content in a block) that points to a destination. `href` forms: `#id` jumps to the component with that `id` inside this document (no navigation); `https://…`, `mailto:`, `tel:` ask the HOST to open it through the `link.open` external event (deny-by-default: the document never navigates by itself). Relative references (`/x`, `x.html`) are rejected: they would resolve against the host origin. Cannot contain buttons or other interactive controls.', [p('text', 'string', 'Link text (omit when the block holds the content)', { default: '' }), p('href', 'url', 'Destination: #id, https://, mailto: or tel:', { required: true, positional: false })], ''),
  mk('Interface', 'button', 'Button. Every property accepts a reactive expression: label, icon, color, size, disabled, loading, pressed… A disabled or loading button never runs its action. Child `@emit(...)` sends an external action.', [p('text', 'string', 'Label (alias: label). Optional for icon-only buttons', { default: '' }), p('click', 'action', 'Action, e.g. count += 1', named), e('variant', ['primary', 'secondary', 'ghost', 'danger', 'outline'], 'Style', 'primary', named), p('icon', 'string', 'Icon name (see @glyph)', named), e('iconPosition', ['left', 'right'], 'Icon side', 'left', named), p('color', 'color', 'Accent color: palette name, semantic token (success, danger, warning, info, primary) or color', named), e('size', ['sm', 'md', 'lg'], 'Size', 'md', named), p('disabled', 'boolean', 'Not interactive (mouse, keyboard and programmatic). An invalid expression also disables it', { ...named, default: false }), p('loading', 'boolean', 'Shows a spinner and blocks interaction', { ...named, default: false }), p('pressed', 'boolean', 'Toggle state (aria-pressed) — use for toggle buttons', named), p('block', 'boolean', 'Full width', { ...named, default: false })], '', 'nodes', { aliases: { label: 'text' }, a11y: 'role=button; Enter/Space; aria-disabled/aria-busy/aria-pressed; icon-only buttons are labelled by text or tooltip.' }),
  mk('Interface', 'modal', 'Dialog. Uncontrolled: opened by its trigger button. Controlled: `bind=open` (no trigger button unless `trigger` or a child @trigger is given). Esc / backdrop / ✕ close it.', [p('title', 'string', 'Dialog title', { required: true }), p('trigger', 'string', 'Trigger button label (uncontrolled default: "Abrir")', named), p('bind', 'bind', 'State variable (true/false) controlling visibility', named), p('change', 'action', 'Runs when it opens or closes', named)], ''),
  // Forms
  mk('Forms', 'input', 'Single-line text/number input.', field([p('placeholder', 'string', 'Placeholder', { ...named, default: '' }), e('type', ['text', 'number', 'email', 'password'], 'Input type', 'text', named)]), '', 'none'),
  mk('Forms', 'slider', 'Numeric slider.', field([p('min', 'number', 'Minimum', { ...named, default: 0 }), p('max', 'number', 'Maximum', { ...named, default: 100 }), p('step', 'number', 'Step', { ...named, default: 1 })]), '', 'none'),
  mk('Forms', 'select', 'Dropdown select.', field([p('options', 'array', 'List of options', { ...named, default: [] }), p('placeholder', 'string', 'Placeholder', { ...named, default: '' })]), '', 'none'),
  mk('Forms', 'checkbox', 'Boolean checkbox.', field([], 'boolean'), '', 'none'),
  mk('Forms', 'radio', 'Radio group.', field([p('options', 'array', 'List of options', { ...named, default: [] })]), '', 'none'),
  mk('Forms', 'textarea', 'Multi-line text input.', field([p('rows', 'number', 'Rows', { ...named, default: 3 }), p('placeholder', 'string', 'Placeholder', { ...named, default: '' })]), '', 'none'),
  mk('Forms', 'switch', 'On/off toggle.', field([], 'boolean'), '', 'none'),
  // Visualization
  mk('Visualization', 'chart.bar', 'Bar chart. Body lines: `label: value`.', [...seriesProps, ...axisProps], '', 'pairs'),
  mk('Visualization', 'chart.line', 'Line chart. Body lines: `label: value`.', [...seriesProps, ...axisProps], '', 'pairs'),
  mk('Visualization', 'chart.donut', 'Donut chart. Body lines: `label: value`.', seriesProps, '', 'pairs'),
  mk('Visualization', 'chart.scatter', 'Scatter plot. Body lines: `x: y`.', seriesProps, '', 'pairs'),
  mk('Visualization', 'chart.radar', 'Radar chart. Body lines: `axis: value`.', seriesProps, '', 'pairs'),
  // Data
  mk('Data', 'table', 'Table. Body rows are `a | b | c` (first row = header), or pass data=[{...}].', [p('data', 'array', 'List of objects', named), p('striped', 'boolean', 'Zebra rows', { ...named, default: true }), p('hover', 'boolean', 'Highlight the row under the pointer', { ...named, default: true })], '', 'rows', { allowChildren: ['thead', 'tbody', 'tfoot'] }),
  mk('Data', 'thead', 'Semantic table header group: holds @tr rows. Use inside a @table that is written with components (rich cells).', [], '', undefined, { allowChildren: ['tr'] }),
  mk('Data', 'tbody', 'Semantic table body group: holds @tr rows (also generated by @for).', [], '', undefined, { allowChildren: ['tr'] }),
  mk('Data', 'tfoot', 'Semantic table footer group: holds @tr rows.', [], '', undefined, { allowChildren: ['tr'] }),
  mk('Data', 'tr', 'Table row: holds @th / @td cells. Visual style props are not supported on table parts (put a @box inside a cell instead).', [], '', undefined, { allowChildren: ['th', 'td'] }),
  mk('Data', 'th', 'Header cell. Text, or any content in a block (avatar, badge, icon…).', [p('text', 'string', 'Cell text', { default: '' }), e('align', ['left', 'center', 'right'], 'Horizontal alignment', 'left', named), p('colspan', 'number', 'Columns spanned', { ...named, default: 1 })], ''),
  mk('Data', 'td', 'Data cell. Text, or any content in a block (avatar, badge, button, row…).', [p('text', 'string', 'Cell text', { default: '' }), e('align', ['left', 'center', 'right'], 'Horizontal alignment', 'left', named), p('colspan', 'number', 'Columns spanned', { ...named, default: 1 })], ''),
  mk('Data', 'metric', 'KPI value with optional trend.', [p('label', 'string', 'Label', { required: true }), p('value', 'any', 'Value', { required: true }), p('trend', 'string', 'Trend text (+12% / -3%)', named)], '', 'none'),
  mk('Data', 'timeline', 'Vertical timeline (body lines `when: what`). With `@animate` / `@parallel` children it is instead a MOTION timeline: it plays those steps in sequence on components of this document found by their `id` (`play` starts/cancels it, `done` runs when finished; needs the `animation` permission, honors reduced motion).', [p('name', 'string', 'Motion timeline name', { positional: true }), p('play', 'boolean', 'Motion: true plays, false cancels', { positional: false, default: true }), p('repeat', 'number', 'Motion: times to play (1–100)', { positional: false, default: 1 }), p('done', 'action', 'Motion: runs when the whole timeline finished', { positional: false })], '', 'pairs'),
  mk('Data', 'tree', 'Tree view. Body: indented lines.', [], '', 'lines'),
  mk('Data', 'list', 'Bulleted list. Body lines, or items=[...].', [p('items', 'array', 'Items', named), p('ordered', 'boolean', 'Numbered', { ...named, default: false })], '', 'lines', { allowChildren: ['listitem'] }),
  mk('Data', 'listitem', 'Rich @list entry: icon, title, description; the block body (badge, button, text…) goes to the trailing side.', [p('text', 'string', 'Title', { default: '' }), p('description', 'string', 'Secondary text', named), p('icon', 'string', 'Leading icon', named)], ''),
  // Drawing
  mk('Drawing', 'canvas', 'Vector drawing surface. Omit size to auto-fit content.', [p('width', 'number', 'Width (px)'), p('height', 'number', 'Height (px)'), p('bg', 'color', 'Background', named), p('padding', 'number', 'Padding when auto-fitting', { ...named, default: 16 }), p('grid', 'boolean', 'Show a grid', { ...named, default: false })], '', undefined, { aliases: { w: 'width', h: 'height' } }),
  mk('Drawing', 'rect', 'Rectangle.', [p('x', 'number', 'Left', { default: 0 }), p('y', 'number', 'Top', { default: 0 }), p('width', 'number', 'Width', { default: 100 }), p('height', 'number', 'Height', { default: 60 }), p('radius', 'number', 'Corner radius', { ...named, default: 0 }), ...stroke, ...rel], '', 'none', { aliases: { w: 'width', h: 'height' } }),
  mk('Drawing', 'circle', 'Circle by center and radius.', [p('cx', 'number', 'Center x', { default: 0 }), p('cy', 'number', 'Center y', { default: 0 }), p('r', 'number', 'Radius', { default: 10 }), ...stroke, ...rel], '', 'none'),
  mk('Drawing', 'ellipse', 'Ellipse.', [p('cx', 'number', 'Center x', { default: 0 }), p('cy', 'number', 'Center y', { default: 0 }), p('rx', 'number', 'Radius x', { default: 20 }), p('ry', 'number', 'Radius y', { default: 10 }), ...stroke, ...rel], '', 'none'),
  mk('Drawing', 'line', 'Line, arrow or curve.', [p('x1', 'number', 'Start x', { default: 0 }), p('y1', 'number', 'Start y', { default: 0 }), p('x2', 'number', 'End x', { default: 0 }), p('y2', 'number', 'End y', { default: 0 }), p('arrow', 'boolean', 'Arrowhead at end', { ...named, default: false }), p('curve', 'number', 'Curvature (0 = straight)', { ...named, default: 0 }), ...stroke, ...inter], '', 'none'),
  mk('Drawing', 'polygon', 'Polygon from points list [[x,y],...].', [p('points', 'array', 'List of [x, y] pairs', { required: true }), ...stroke, ...rel], '', 'none'),
  ...([['star', 'Star (points, inner radius).', [p('points', 'number', 'Number of points', { default: 5 }), p('inner', 'number', 'Inner radius')]], ['ngon', 'Regular polygon.', [p('sides', 'number', 'Number of sides', { default: 6 })]], ['triangle', 'Equilateral triangle.', []], ['diamond', 'Diamond (rotated square).', []]] as [string, string, ReturnType<typeof p>[]][]).map(([n, d, ex]) => mk('Drawing', n, d, [p('cx', 'number', 'Center x', { default: 0 }), p('cy', 'number', 'Center y', { default: 0 }), p('r', 'number', 'Radius', { default: 20 }), p('rotation', 'number', 'Rotation (deg)', { default: 0 }), ...ex, ...stroke, ...rel], `@canvas(100, 100) {\n  @${n}(50, 50, 30, fill=orange)\n}`,'none')),
  ...(['arc', 'sector', 'ring'] as const).map((n) => mk('Drawing', n, n === 'arc' ? 'Circular arc (stroke).' : n === 'ring' ? 'Ring segment.' : 'Pie sector.', [p('cx', 'number', 'Center x', { default: 0 }), p('cy', 'number', 'Center y', { default: 0 }), p('r', 'number', 'Radius', { default: 20 }), p('start', 'number', 'Start angle (deg, 0 = up)', { default: 0 }), p('sweep', 'number', 'Sweep (deg, ±360)', { default: 90 }), ...(n === 'ring' ? [p('inner', 'number', 'Inner radius')] : []), ...stroke, ...rel], `@canvas(100, 100) {\n  @${n}(50, 50, 30, sweep=120, fill=teal)\n}`,'none')),
  mk('Drawing', 'arrow', 'Arrow from (x1,y1) to (x2,y2).', [p('x1', 'number', 'Start x', { default: 0 }), p('y1', 'number', 'Start y', { default: 0 }), p('x2', 'number', 'End x', { default: 50 }), p('y2', 'number', 'End y', { default: 0 }), p('width', 'number', 'Shaft width', { default: 6 }), ...stroke, ...rel], '', 'none', { aliases: { w: 'width', h: 'height' } }),
  mk('Drawing', 'path', 'SVG-style path data (M L C Q A Z).', [p('d', 'string', 'Path data', { required: true }), ...stroke, ...inter], '', 'none'),
  mk('Drawing', 'text', 'Text in @canvas (centered on x,y by default).', [p('x', 'number', 'x', { default: 0 }), p('y', 'number', 'y', { default: 0 }), p('text', 'string', 'Content', { required: true }), p('color', 'color', 'Text color', { ...named }), p('size', 'number', 'Font size', { ...named, default: 14 }), e('anchor', ['start', 'middle', 'end'], 'Horizontal anchor', 'middle', named), p('bold', 'boolean', 'Bold', { ...named, default: false }), p('id', 'string', 'Identifier', named), p('rotate', 'number', 'Rotation', { ...named, default: 0 }), p('opacity', 'number', 'Opacity', { ...named, default: 1 }), ...rel], '', 'none', { scope: 'canvas', aliases: { fg: 'color', fs: 'size' } }),
  mk('Drawing', 'icon', 'Built-in icon (user, database, server, cloud, check, x, star, heart, home, mail, settings, bolt, globe, lock, search, file, chart, arrow).', [p('x', 'number', 'x (center)', { default: 0 }), p('y', 'number', 'y (center)', { default: 0 }), p('name', 'string', 'Icon name', { required: true }), p('size', 'number', 'Size', { default: 24 }), p('color', 'color', 'Color', named), p('id', 'string', 'Identifier', named), ...rel], '', 'none', { aliases: { fg: 'color' } }),
  mk('Drawing', 'node', 'Labeled box for diagrams; auto-sizes to its label.', [p('label', 'string', 'Label', { required: true }), p('x', 'number', 'Left (omit for relative/auto layout)'), p('y', 'number', 'Top'), p('width', 'number', 'Width (auto)'), p('height', 'number', 'Height (auto)'), e('shape', ['rect', 'pill', 'circle', 'diamond'], 'Shape', 'rect', named), p('color', 'color', 'Text color', named), p('radius', 'number', 'Corner radius', { ...named, default: 8 }), ...stroke, ...rel], '', 'none', { aliases: { w: 'width', h: 'height' } }),
  mk('Drawing', 'connect', 'Connector between two element ids (anchors chosen automatically).', [p('from', 'string', 'Source id', { required: true }), p('to', 'string', 'Target id', { required: true }), p('arrow', 'boolean', 'Arrowhead', { default: true }), p('curve', 'boolean', 'Curved connector', { ...named, default: false }), p('label', 'string', 'Label on the middle of the connector', named), p('stroke', 'color', 'Color', named), p('strokeWidth', 'number', 'Width', { ...named, default: 2 }), p('dash', 'boolean', 'Dashed', named)], '', 'none'),
  mk('Drawing', 'group', 'Group with transform; children use local coordinates.', [p('x', 'number', 'Translate x', { default: 0 }), p('y', 'number', 'Translate y', { default: 0 }), p('rotate', 'number', 'Rotate (deg)', { ...named, default: 0 }), p('scale', 'number', 'Scale', { ...named, default: 1 }), p('origin', 'array', 'Pivot [x, y] for rotate/scale (default: content center)', named), p('opacity', 'number', 'Opacity', { ...named, default: 1 }), p('id', 'string', 'Identifier', named), ...rel], ''),
  mk('Drawing', 'flow', 'Auto-layout container: places children in a row or column.', [p('x', 'number', 'Left', { default: 0 }), p('y', 'number', 'Top', { default: 0 }), e('direction', ['row', 'column'], 'Direction', 'row', named), p('gap', 'number', 'Gap', { ...named, default: 40 }), e('align', ['start', 'center', 'end'], 'Cross-axis alignment', 'center', named), p('id', 'string', 'Identifier', named), ...rel.filter((r) => r.name !== 'gap' && r.name !== 'align')], ''),
  // Feedback
  ...(['info', 'success', 'warning', 'error'] as const).map((k) => mk('Feedback', `alert.${k}`, `${k} message box.`, [p('text', 'string', 'Message', { required: true }), p('title', 'string', 'Title', { default: '' })], `@alert.${k}("Mensagem")`, 'none')),
  mk('Feedback', 'progress', 'Progress bar.', [p('value', 'number', 'Current value', { required: true }), p('max', 'number', 'Maximum', { default: 100 }), p('label', 'string', 'Label', { default: '' })], '', 'none'),
  mk('Feedback', 'tooltip', 'Shows text when hovering the children.', [p('text', 'string', 'Tooltip text', { required: true })], ''),
  mk('Feedback', 'skeleton', 'Loading placeholder.', [p('lines', 'number', 'Lines', { default: 3 })], '', 'none'),
  // Multimedia
  mk('Multimedia', 'image', 'Image (external hosts are blocked unless allowed by the resource policy).', [p('src', 'url', 'Source URL', { required: true }), p('alt', 'string', 'Alternative text', { default: '' }), p('width', 'number', 'Max width in px')], '@image("/logo.png", "Logo")', 'none'),
  mk('Multimedia', 'video', 'Video player.', [p('src', 'url', 'Source URL', { required: true }), p('controls', 'boolean', 'Show controls', { default: true })], '', 'none'),
  mk('Multimedia', 'audio', 'Audio player.', [p('src', 'url', 'Source URL', { required: true })], '', 'none'),
  // Logic (documented here; handled by the language itself)
  mk('Logic', 'slot', 'Inside @component: renders the children passed by the caller.', [], '', 'nodes'),
];

/** Language constructs that are not registry components but are documented alongside them. */
export const logicDocs = [
  { name: 'state', syntax: '@state name = expr', doc: 'Declares reactive state (top level only).' },
  { name: 'computed', syntax: '@computed name = expr', doc: 'Derived value, recomputed when state changes. Cycles are diagnosed.' },
  { name: 'if', syntax: '@if expr / @else if expr / @else', doc: 'Conditional rendering.' },
  { name: 'for', syntax: '@for item in list / @for i, item in list', doc: 'Iteration over lists, objects or a number.' },
  { name: 'component', syntax: '@component Name(a, b=default)', doc: 'User-defined reusable component. Use @slot for children.' },
  { name: 'nextmd', syntax: '@nextmd 0.1', doc: 'Optional spec version pragma.' },
];

const specKey = (s: ComponentSpec) => (s.scope ? `${s.scope}:${s.name}` : s.name);
const replaced = new Set([...extraSpecs, ...styleSpecs, ...layoutSpecs].map(specKey));
export const allSpecs: ComponentSpec[] = [
  ...nativeSpecs.filter((s) => !replaced.has(specKey(s))).map((s) => ({ ...s, ...(INTERACTIVE_COMPONENTS.includes(s.name) ? { requires: 'interactive' as const } : {}), ...(CHILD_RULES[s.name] ? { allowChildren: CHILD_RULES[s.name] } : {}) })),
  ...extraSpecs,
  ...styleSpecs,
  ...layoutSpecs,
];
export function createDefaultRegistry(): Registry { return new Registry(allSpecs.filter((s) => s.name !== 'slot')); }
