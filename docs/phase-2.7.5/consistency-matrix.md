# Matriz de consistência por componente (Fase 2.7.5, Milestone A)

Gerada por `scripts/audit-registry.ts` a partir do **registro vivo** (154 componentes). Dados completos: `data/component-inventory.json` (por componente: propriedades, tipos, valores, defaults, obrigatórias, posicionais, eventos, bindings, filhos, corpo, apelidos, estados, exemplo/a11y) e `data/audit-findings.json` (391 achados classificados).

Colunas: **props** = propriedades próprias (sem as universais) · **posicionais** na ordem de declaração · **univ.** = aceita as 82 propriedades universais · **sombreia** = props próprias com o mesmo nome de uma universal (a própria vence) · **ev/bind** = nº de eventos / bindings · **achados** = classes (exceto documentação) com contagem.

| componente | categoria | corpo | props | posicionais | univ. | sombreia | ev/bind | exemplo | achados |
|---|---|---|---:|---|---|---|---|---|---|
| `grid` | Layout | nodes | 3 | cols, gap | sim | gap | 0/0 | não | Semantic inconsistency 1; Ambiguous behavior·review 2 |
| `row` | Layout | nodes | 4 | gap | sim | gap,wrap | 0/0 | não | Semantic inconsistency 2; Ambiguous behavior·review 3 |
| `column` | Layout | nodes | 3 | gap | sim | gap | 0/0 | não | Semantic inconsistency 1; Ambiguous behavior·review 2 |
| `box` | Layout | nodes | 3 | gap | sim | gap | 0/0 | não | Semantic inconsistency 1; Ambiguous behavior·review 2 |
| `stack` | Layout | nodes | 2 | gap | sim | gap | 0/0 | não | Semantic inconsistency 1 |
| `spacer` | Layout | nodes | 2 | size | sim | — | 0/0 | não | — |
| `divider` | Layout | none | 2 | label | sim | — | 0/0 | não | — |
| `card` | Interface | nodes | 3 | title, subtitle | sim | — | 0/0 | não | Ambiguous behavior·review 2 |
| `badge` | Interface | nodes | 4 | text | sim | variant | 0/0 | não | Semantic inconsistency 1; Ambiguous behavior·review 1 |
| `avatar` | Interface | none | 4 | name, size | sim | — | 0/0 | não | — |
| `tabs` | Interface | nodes | 3 | — | sim | — | 1/1 | não | — |
| `label` | Interface | nodes | 1 | — | sim | — | 0/0 | não | — |
| `tab` | Interface | nodes | 2 | title | **não** | — | 0/0 | não | — |
| `accordion` | Interface | nodes | 5 | title, open | sim | — | 1/1 | não | Ambiguous behavior·review 2 |
| `accordions` | Interface | nodes | 4 | — | sim | — | 1/1 | não | — |
| `link` | Interface | nodes | 3 | text | sim | — | 0/0 | não | Ambiguous behavior 1; Ambiguous behavior·review 1 |
| `button` | Interface | nodes | 12 | text | sim | variant | 1/0 | não | Semantic inconsistency 1; Ambiguous behavior·review 1 |
| `modal` | Interface | nodes | 5 | title | sim | — | 1/1 | não | — |
| `input` | Forms | none | 11 | label | sim | — | 1/1 | não | Ambiguous behavior·review 2 |
| `slider` | Forms | none | 12 | label | sim | — | 1/1 | não | — |
| `select` | Forms | none | 11 | label | sim | — | 1/1 | não | — |
| `checkbox` | Forms | none | 9 | label | sim | — | 1/1 | não | — |
| `radio` | Forms | none | 10 | label | sim | — | 1/1 | não | — |
| `textarea` | Forms | none | 11 | label | sim | — | 1/1 | não | — |
| `switch` | Forms | none | 9 | label | sim | — | 1/1 | não | — |
| `chart.bar` | Visualization | pairs | 24 | title, height | sim | tooltip | 0/0 | não | Semantic inconsistency 1; Ambiguous behavior·review 6 |
| `chart.line` | Visualization | pairs | 24 | title, height | sim | tooltip | 0/0 | não | Semantic inconsistency 1; Ambiguous behavior·review 4 |
| `chart.donut` | Visualization | pairs | 21 | title, height | sim | tooltip | 0/0 | não | Semantic inconsistency 1; Ambiguous behavior·review 4 |
| `chart.scatter` | Visualization | pairs | 21 | title, height | sim | tooltip | 0/0 | não | Semantic inconsistency 1; Ambiguous behavior·review 4 |
| `chart.radar` | Visualization | pairs | 21 | title, height | sim | tooltip | 0/0 | não | Semantic inconsistency 1; Ambiguous behavior·review 4 |
| `table` | Data | rows | 4 | — | sim | — | 0/0 | não | Ambiguous behavior·review 2 |
| `thead` | Data | nodes | 1 | — | sim | — | 0/0 | não | — |
| `tbody` | Data | nodes | 1 | — | sim | — | 0/0 | não | — |
| `tfoot` | Data | nodes | 1 | — | sim | — | 0/0 | não | — |
| `tr` | Data | nodes | 1 | — | sim | — | 0/0 | não | — |
| `th` | Data | nodes | 4 | text | sim | colspan | 0/0 | não | Semantic inconsistency 1 |
| `td` | Data | nodes | 4 | text | sim | colspan | 0/0 | não | Semantic inconsistency 1 |
| `metric` | Data | none | 4 | label, value | sim | — | 0/0 | não | — |
| `timeline` | Data | pairs | 5 | name | sim | — | 1/0 | não | Ambiguous behavior·review 1 |
| `tree` | Data | lines | 1 | — | sim | — | 0/0 | não | — |
| `list` | Data | lines | 3 | — | sim | items | 0/0 | não | Semantic inconsistency 1 |
| `listitem` | Data | nodes | 4 | text | sim | — | 0/0 | não | — |
| `canvas` | Drawing | nodes | 6 | width, height | **não** | bg | 0/0 | não | Semantic inconsistency 1 |
| `rect` | Drawing | none | 29 | x, y, width, height | **não** | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | não | Semantic inconsistency 7 |
| `circle` | Drawing | none | 27 | cx, cy, r | **não** | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | não | Semantic inconsistency 7 |
| `ellipse` | Drawing | none | 28 | cx, cy, rx, ry | **não** | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | não | Semantic inconsistency 7 |
| `line` | Drawing | none | 24 | x1, y1, x2, y2 | **não** | opacity,rotate,shadow,animate,transition,z | 1/0 | não | Semantic inconsistency 6 |
| `polygon` | Drawing | none | 25 | points | **não** | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | não | Semantic inconsistency 7 |
| `star` | Drawing | none | 30 | cx, cy, r, rotation, points, inner | **não** | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | Semantic inconsistency 7 |
| `ngon` | Drawing | none | 29 | cx, cy, r, rotation, sides | **não** | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | Semantic inconsistency 7 |
| `triangle` | Drawing | none | 28 | cx, cy, r, rotation | **não** | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | Semantic inconsistency 7 |
| `diamond` | Drawing | none | 28 | cx, cy, r, rotation | **não** | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | Semantic inconsistency 7 |
| `arc` | Drawing | none | 29 | cx, cy, r, start, sweep | **não** | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | Semantic inconsistency 7 |
| `sector` | Drawing | none | 29 | cx, cy, r, start, sweep | **não** | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | Semantic inconsistency 7 |
| `ring` | Drawing | none | 30 | cx, cy, r, start, sweep, inner | **não** | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | Semantic inconsistency 7 |
| `arrow` | Drawing | none | 29 | x1, y1, x2, y2, width | **não** | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | não | Semantic inconsistency 7 |
| `path` | Drawing | none | 19 | d | **não** | opacity,rotate,shadow,animate,transition,z | 1/0 | não | Semantic inconsistency 6 |
| `canvas:text` | Drawing | none | 19 | x, y, text | **não** | rotate,opacity,transition,z,gap | 1/0 | não | Semantic inconsistency 6 |
| `icon` | Drawing | none | 15 | x, y, name, size | **não** | transition,z,gap | 1/0 | não | Semantic inconsistency 4 |
| `node` | Drawing | none | 32 | label, x, y, width, height | **não** | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | não | Semantic inconsistency 7 |
| `connect` | Drawing | none | 9 | from, to, arrow | **não** | — | 0/0 | não | Ambiguous behavior·review 1 |
| `group` | Drawing | nodes | 16 | x, y | **não** | rotate,scale,origin,opacity,transition,z,gap | 1/0 | não | Semantic inconsistency 7 |
| `flow` | Drawing | nodes | 13 | x, y | **não** | gap,transition,z | 1/0 | não | Semantic inconsistency 3 |
| `alert.info` | Feedback | none | 3 | text, title | sim | — | 0/0 | sim | — |
| `alert.success` | Feedback | none | 3 | text, title | sim | — | 0/0 | sim | — |
| `alert.warning` | Feedback | none | 3 | text, title | sim | — | 0/0 | sim | — |
| `alert.error` | Feedback | none | 3 | text, title | sim | — | 0/0 | sim | — |
| `progress` | Feedback | none | 4 | value, max, label | sim | — | 0/0 | não | — |
| `tooltip` | Feedback | nodes | 2 | text | sim | — | 0/0 | não | — |
| `skeleton` | Feedback | none | 2 | lines | sim | — | 0/0 | não | — |
| `video` | Multimedia | none | 3 | src, controls | sim | — | 0/0 | não | Ambiguous behavior·review 1 |
| `audio` | Multimedia | none | 2 | src | sim | — | 0/0 | não | — |
| `buttongroup` | Buttons | nodes | 10 | label | sim | variant | 1/1 | não | Semantic inconsistency 1 |
| `segmented` | Buttons | nodes | 11 | label | sim | — | 1/1 | não | — |
| `toggle` | Buttons | none | 10 | text | sim | variant | 1/1 | não | Semantic inconsistency 1 |
| `iconbutton` | Buttons | none | 10 | icon | sim | variant | 1/0 | não | Semantic inconsistency 1 |
| `dropdown` | Buttons | nodes | 9 | text | sim | variant | 0/0 | não | Semantic inconsistency 1 |
| `split` | Buttons | nodes | 10 | text | sim | variant | 1/0 | não | Semantic inconsistency 1 |
| `item` | Buttons | nodes | 6 | text | **não** | — | 1/0 | não | — |
| `combobox` | Controls | none | 12 | label | sim | — | 1/1 | não | — |
| `multiselect` | Controls | none | 13 | label | sim | — | 1/1 | não | — |
| `checkboxgroup` | Controls | none | 11 | label | sim | — | 1/1 | não | — |
| `rangeslider` | Controls | none | 12 | label | sim | — | 1/1 | não | — |
| `rating` | Controls | none | 10 | label | sim | — | 1/1 | não | Ambiguous behavior·review 1 |
| `counter` | Controls | none | 12 | label | sim | — | 1/1 | não | — |
| `theme` | Theme | sheet | 22 | name | **não** | border,font,shadow | 0/0 | não | Semantic inconsistency 3; Ambiguous behavior·review 3 |
| `container` | Layout | nodes | 3 | maxWidth, padding | sim | — | 0/0 | não | — |
| `overlay` | Layout | nodes | 2 | height | sim | — | 0/0 | não | — |
| `permissions` | Security | lines | 1 | — | **não** | — | 0/0 | não | — |
| `animation` | Motion | nodes | 8 | name | **não** | delay | 0/0 | não | Semantic inconsistency 1; Ambiguous behavior·review 6 |
| `keyframe` | Motion | none | 11 | offset | **não** | opacity,scale,rotate,dx,dy,bg,border,w,h | 0/0 | não | Semantic inconsistency 9 |
| `parallel` | Motion | nodes | 1 | — | **não** | — | 0/0 | não | — |
| `animate` | Motion | none | 10 | target | **não** | opacity,scale,rotate,dx,dy,delay | 0/0 | não | Semantic inconsistency 6 |
| `timer` | Time | none | 6 | — | **não** | — | 2/0 | não | Ambiguous behavior·review 1 |
| `events` | Security | none | 9 | — | **não** | — | 8/0 | não | — |
| `glyph` | Interface | none | 4 | name, size | sim | — | 0/0 | não | — |
| `chip` | Interface | nodes | 11 | text | sim | — | 3/1 | não | — |
| `heading` | Interface | none | 3 | text, level | sim | — | 0/0 | não | — |
| `text` | Interface | none | 2 | text | sim | — | 0/0 | não | Ambiguous behavior·review 2 |
| `caption` | Interface | none | 2 | text | sim | — | 0/0 | não | — |
| `carousel` | Navigation | nodes | 4 | — | sim | — | 0/1 | não | Ambiguous behavior·review 1 |
| `stepper` | Navigation | nodes | 2 | — | sim | — | 0/1 | não | — |
| `step` | Navigation | nodes | 2 | title | **não** | — | 0/0 | não | — |
| `pagination` | Navigation | none | 4 | total, pageSize | sim | — | 0/1 | não | — |
| `form` | Forms | nodes | 8 | — | sim | — | 2/0 | não | Ambiguous behavior·review 1 |
| `number` | Controls | none | 12 | label | sim | — | 1/1 | não | — |
| `colorpicker` | Controls | none | 9 | label | sim | — | 1/1 | não | — |
| `datepicker` | Controls | none | 11 | label | sim | — | 1/1 | não | — |
| `spinner` | Feedback | none | 3 | size, label | sim | — | 0/0 | não | — |
| `empty` | Feedback | nodes | 3 | title, text | sim | — | 0/0 | não | — |
| `image` | Multimedia | none | 9 | src, alt | sim | ratio | 0/0 | não | Semantic inconsistency 1; Ambiguous behavior·review 3 |
| `gallery` | Multimedia | nodes | 4 | cols, gap | sim | gap | 0/0 | não | Semantic inconsistency 1 |
| `image.group` | Multimedia | nodes | 4 | cols, gap | sim | gap | 0/0 | não | Semantic inconsistency 1 |
| `chart.area` | Visualization | pairs | 24 | title, height | sim | tooltip | 0/0 | não | Semantic inconsistency 1; Ambiguous behavior·review 4 |
| `chart.pie` | Visualization | pairs | 21 | title, height | sim | tooltip | 0/0 | não | Semantic inconsistency 1; Ambiguous behavior·review 4 |
| `chart.gauge` | Visualization | none | 6 | value, min, max, label | sim | — | 0/0 | não | — |
| `chart.heatmap` | Visualization | rows | 2 | title | sim | — | 0/0 | não | — |
| `drawer` | Overlay | nodes | 6 | title | sim | — | 1/1 | não | — |
| `trigger` | Overlay | nodes | 1 | — | **não** | — | 0/0 | não | — |
| `popover` | Overlay | nodes | 4 | — | sim | — | 1/1 | não | — |
| `emit` | Logic | none | 4 | name, payload | **não** | — | 0/0 | não | — |
| `style` | Style | sheet | 3 | name | **não** | — | 0/0 | sim | Ambiguous behavior·review 1 |
| `variant` | Style | sheet | 3 | name | **não** | — | 0/0 | sim | Ambiguous behavior·review 1 |
| `useTheme` | Style | none | 2 | name | **não** | — | 0/0 | sim | — |
| `scope` | Style | nodes | 2 | — | **não** | — | 0/0 | sim | — |
| `hover` | Style | sheet | 1 | — | **não** | — | 0/0 | sim | — |
| `focus` | Style | sheet | 1 | — | **não** | — | 0/0 | sim | — |
| `focusVisible` | Style | sheet | 1 | — | **não** | — | 0/0 | sim | — |
| `active` | Style | sheet | 1 | — | **não** | — | 0/0 | sim | — |
| `selected` | Style | sheet | 1 | — | **não** | — | 0/0 | sim | — |
| `checked` | Style | sheet | 1 | — | **não** | — | 0/0 | sim | — |
| `expanded` | Style | sheet | 1 | — | **não** | — | 0/0 | sim | — |
| `pressed` | Style | sheet | 1 | — | **não** | — | 0/0 | sim | — |
| `invalid` | Style | sheet | 1 | — | **não** | — | 0/0 | sim | — |
| `dragging` | Style | sheet | 1 | — | **não** | — | 0/0 | sim | — |
| `loading` | Style | sheet | 1 | — | **não** | — | 0/0 | sim | — |
| `readonly` | Style | sheet | 1 | — | **não** | — | 0/0 | sim | — |
| `disabled` | Style | sheet | 1 | — | **não** | — | 0/0 | sim | — |
| `locked` | Style | sheet | 1 | — | **não** | — | 0/0 | sim | — |
| `shell` | Layout | nodes | 3 | — | sim | — | 0/0 | não | — |
| `sidebar` | Layout | nodes | 4 | — | sim | w | 0/0 | não | Semantic inconsistency 1; Ambiguous behavior·review 1 |
| `main` | Layout | nodes | 1 | — | sim | — | 0/0 | não | — |
| `header` | Layout | nodes | 1 | — | sim | — | 0/0 | não | — |
| `footer` | Layout | nodes | 1 | — | sim | — | 0/0 | não | — |
| `navigation` | Layout | nodes | 3 | label | sim | — | 0/0 | não | — |
| `navitem` | Layout | nodes | 6 | text | sim | — | 1/0 | não | — |
| `toolbar` | Layout | nodes | 2 | label | sim | — | 0/0 | não | — |
| `breadcrumb` | Layout | lines | 1 | — | sim | — | 0/0 | não | — |
| `splitpane` | Layout | nodes | 8 | size | sim | — | 1/1 | não | — |
| `scrollarea` | Layout | nodes | 3 | height | sim | — | 0/0 | não | — |
| `layer` | Layout | nodes | 3 | height | sim | w | 0/0 | não | Semantic inconsistency 1 |
| `anchor` | Layout | nodes | 5 | — | sim | left,top,right,bottom | 0/0 | não | Semantic inconsistency 4 |
| `page` | Navigation | nodes | 2 | name | **não** | — | 0/0 | sim | — |
| `outlet` | Navigation | none | 4 | page | sim | — | 0/0 | sim | Ambiguous behavior·review 2 |
