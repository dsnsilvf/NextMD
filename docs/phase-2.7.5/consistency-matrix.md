# Matriz de consistência por componente (Fase 2.7.5 → 2.7.5.1)

Gerada por `scripts/audit-registry.ts` a partir do **registro vivo** (154 componentes); não é editada à mão. Dados completos: `data/component-inventory.json` e `data/audit-findings.json`; os 77 achados pendentes da 2.7.5, um a um: `../phase-2.7.5.1/data/pending-findings.json`.

Colunas: **props** = propriedades próprias · **posicionais** na ordem de declaração · **univ.** = aceita as 82 universais · **sombreia** = próprias com o nome de uma universal (a própria vence) · **ev/bind** = eventos/bindings · **exemplo** = existe exemplo em `@nextmd/components/examples` · **efeito** = propriedades com efeito observável / sondadas (sondas genérica + contextual) · **pendentes 2.7.5** = achados "sem efeito observável" reclassificados na 2.7.5.1 · **achados** = classes restantes (sem as docs de propriedade).

| componente | categoria | corpo | props | posicionais | univ. | sombreia | ev/bind | exemplo | efeito | pendentes 2.7.5 | achados |
|---|---|---|---:|---|---|---|---|---|---|---|---|
| `grid` | Layout | nodes | 3 | cols, gap | sim | gap | 0/0 | sim | 83/83 | style:context-dependent, variant:context-dependent | Semantic inconsistency 1 |
| `row` | Layout | nodes | 4 | gap | sim | gap,wrap | 0/0 | sim | 83/83 | wrap:insufficient, style:context-dependent, variant:context-dependent | Semantic inconsistency 2 |
| `column` | Layout | nodes | 3 | gap | sim | gap | 0/0 | sim | 83/83 | style:context-dependent, variant:context-dependent | Semantic inconsistency 1 |
| `box` | Layout | nodes | 3 | gap | sim | gap | 0/0 | sim | 83/83 | style:context-dependent, variant:context-dependent | Semantic inconsistency 1 |
| `stack` | Layout | nodes | 2 | gap | sim | gap | 0/0 | sim | 1/1 | — | Semantic inconsistency 1 |
| `spacer` | Layout | nodes | 2 | size | sim | — | 0/0 | sim | 1/1 | — | — |
| `divider` | Layout | none | 2 | label | sim | — | 0/0 | sim | 1/1 | — | — |
| `card` | Interface | nodes | 3 | title, subtitle | sim | — | 0/0 | sim | 84/84 | style:context-dependent, variant:context-dependent | — |
| `badge` | Interface | nodes | 4 | text | sim | variant | 0/0 | sim | 83/84 | style:context-dependent | Semantic inconsistency 1; Ambiguous behavior 1 |
| `avatar` | Interface | none | 4 | name, size | sim | — | 0/0 | sim | 3/3 | — | — |
| `tabs` | Interface | nodes | 3 | — | sim | — | 1/1 | sim | — | — | — |
| `label` | Interface | nodes | 1 | — | sim | — | 0/0 | sim | — | — | — |
| `tab` | Interface | nodes | 2 | title | não | — | 0/0 | sim | 0/1 | — | Ambiguous behavior 1 |
| `accordion` | Interface | nodes | 5 | title, open | sim | — | 1/1 | sim | 84/84 | style:context-dependent, variant:context-dependent | — |
| `accordions` | Interface | nodes | 4 | — | sim | — | 1/1 | sim | 0/1 | — | Ambiguous behavior 1 |
| `link` | Interface | nodes | 3 | text | sim | — | 0/0 | sim | 1/2 | href:intentional, href:context-dependent | Intentional behavior 1; Ambiguous behavior 1 |
| `button` | Interface | nodes | 12 | text | sim | variant | 1/0 | sim | 90/91 | style:context-dependent | Semantic inconsistency 1; Ambiguous behavior 1 |
| `modal` | Interface | nodes | 5 | title | sim | — | 1/1 | sim | 1/1 | — | — |
| `input` | Forms | none | 11 | label | sim | — | 1/1 | sim | 90/90 | style:context-dependent, variant:context-dependent | — |
| `slider` | Forms | none | 12 | label | sim | — | 1/1 | sim | 8/9 | — | Ambiguous behavior 1 |
| `select` | Forms | none | 11 | label | sim | — | 1/1 | sim | 7/8 | — | Ambiguous behavior 1 |
| `checkbox` | Forms | none | 9 | label | sim | — | 1/1 | sim | 6/6 | — | — |
| `radio` | Forms | none | 10 | label | sim | — | 1/1 | sim | 5/7 | — | Ambiguous behavior 2 |
| `textarea` | Forms | none | 11 | label | sim | — | 1/1 | sim | 8/8 | — | — |
| `switch` | Forms | none | 9 | label | sim | — | 1/1 | sim | 6/6 | — | — |
| `chart.bar` | Visualization | pairs | 24 | title, height | sim | tooltip | 0/0 | sim | 99/104 | grid:insufficient, axes:insufficient, markers:intentional, tooltip:insufficient, style:context-dependent, variant:context-dependent | Semantic inconsistency 1; Ambiguous behavior 4 |
| `chart.line` | Visualization | pairs | 24 | title, height | sim | tooltip | 0/0 | sim | 18/23 | grid:insufficient, axes:insufficient, markers:insufficient, tooltip:insufficient | Semantic inconsistency 1; Ambiguous behavior 5 |
| `chart.donut` | Visualization | pairs | 21 | title, height | sim | tooltip | 0/0 | sim | 6/20 | grid:intentional, axes:intentional, markers:intentional, tooltip:insufficient | Semantic inconsistency 1; Ambiguous behavior 11 |
| `chart.scatter` | Visualization | pairs | 21 | title, height | sim | tooltip | 0/0 | sim | 8/20 | grid:actual, axes:actual, markers:intentional, tooltip:insufficient | Semantic inconsistency 1; Ambiguous behavior 11 |
| `chart.radar` | Visualization | pairs | 21 | title, height | sim | tooltip | 0/0 | sim | 9/20 | grid:actual, axes:actual, markers:intentional, tooltip:actual | Semantic inconsistency 1; Ambiguous behavior 10 |
| `table` | Data | rows | 4 | — | sim | — | 0/0 | sim | 3/3 | striped:insufficient, hover:insufficient | — |
| `thead` | Data | nodes | 1 | — | sim | — | 0/0 | sim | — | — | — |
| `tbody` | Data | nodes | 1 | — | sim | — | 0/0 | sim | — | — | — |
| `tfoot` | Data | nodes | 1 | — | sim | — | 0/0 | sim | — | — | — |
| `tr` | Data | nodes | 1 | — | sim | — | 0/0 | sim | — | — | — |
| `th` | Data | nodes | 4 | text | sim | colspan | 0/0 | sim | 2/3 | — | Semantic inconsistency 1; Ambiguous behavior 1 |
| `td` | Data | nodes | 4 | text | sim | colspan | 0/0 | sim | 2/3 | — | Semantic inconsistency 1; Ambiguous behavior 1 |
| `metric` | Data | none | 4 | label, value | sim | — | 0/0 | sim | 1/1 | — | — |
| `timeline` | Data | pairs | 5 | name | sim | — | 1/0 | sim | 0/3 | play:context-dependent | Ambiguous behavior 2 |
| `tree` | Data | lines | 1 | — | sim | — | 0/0 | sim | — | — | — |
| `list` | Data | lines | 3 | — | sim | items | 0/0 | sim | 2/2 | — | Semantic inconsistency 1 |
| `listitem` | Data | nodes | 4 | text | sim | — | 0/0 | não | 3/3 | — | Documentation defect 1 |
| `canvas` | Drawing | nodes | 6 | width, height | não | bg | 0/0 | sim | 2/5 | — | Semantic inconsistency 1; Ambiguous behavior 3 |
| `rect` | Drawing | none | 29 | x, y, width, height | não | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | 20/27 | — | Semantic inconsistency 7; Ambiguous behavior 7 |
| `circle` | Drawing | none | 27 | cx, cy, r | não | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | 18/25 | — | Semantic inconsistency 7; Ambiguous behavior 7 |
| `ellipse` | Drawing | none | 28 | cx, cy, rx, ry | não | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | 19/26 | — | Semantic inconsistency 7; Ambiguous behavior 7 |
| `line` | Drawing | none | 24 | x1, y1, x2, y2 | não | opacity,rotate,shadow,animate,transition,z | 1/0 | sim | 18/22 | — | Semantic inconsistency 6; Ambiguous behavior 4 |
| `polygon` | Drawing | none | 25 | points | não | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | 15/22 | — | Semantic inconsistency 7; Ambiguous behavior 7 |
| `star` | Drawing | none | 30 | cx, cy, r, rotation, points, inner | não | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | 21/28 | — | Semantic inconsistency 7; Ambiguous behavior 7 |
| `ngon` | Drawing | none | 29 | cx, cy, r, rotation, sides | não | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | 20/27 | — | Semantic inconsistency 7; Ambiguous behavior 7 |
| `triangle` | Drawing | none | 28 | cx, cy, r, rotation | não | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | 19/26 | — | Semantic inconsistency 7; Ambiguous behavior 7 |
| `diamond` | Drawing | none | 28 | cx, cy, r, rotation | não | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | 19/26 | — | Semantic inconsistency 7; Ambiguous behavior 7 |
| `arc` | Drawing | none | 29 | cx, cy, r, start, sweep | não | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | 21/27 | — | Semantic inconsistency 7; Ambiguous behavior 6 |
| `sector` | Drawing | none | 29 | cx, cy, r, start, sweep | não | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | 20/27 | — | Semantic inconsistency 7; Ambiguous behavior 7 |
| `ring` | Drawing | none | 30 | cx, cy, r, start, sweep, inner | não | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | 21/28 | — | Semantic inconsistency 7; Ambiguous behavior 7 |
| `arrow` | Drawing | none | 29 | x1, y1, x2, y2, width | não | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | 20/27 | — | Semantic inconsistency 7; Ambiguous behavior 7 |
| `path` | Drawing | none | 19 | d | não | opacity,rotate,shadow,animate,transition,z | 1/0 | sim | 12/16 | — | Semantic inconsistency 6; Ambiguous behavior 4 |
| `canvas:text` | Drawing | none | 19 | x, y, text | não | rotate,opacity,transition,z,gap | 1/0 | sim | 12/16 | — | Semantic inconsistency 5; Ambiguous behavior 4 |
| `icon` | Drawing | none | 15 | x, y, name, size | não | transition,z,gap | 1/0 | sim | 8/12 | — | Semantic inconsistency 3; Ambiguous behavior 4 |
| `node` | Drawing | none | 32 | label, x, y, width, height | não | opacity,rotate,shadow,animate,transition,z,gap | 1/0 | sim | 23/29 | — | Semantic inconsistency 7; Ambiguous behavior 6 |
| `connect` | Drawing | none | 9 | from, to, arrow | não | — | 0/0 | sim | 1/6 | arrow:context-dependent | Ambiguous behavior 5 |
| `group` | Drawing | nodes | 16 | x, y | não | rotate,scale,origin,opacity,transition,z,gap | 1/0 | sim | 10/14 | — | Semantic inconsistency 7; Ambiguous behavior 4 |
| `flow` | Drawing | nodes | 13 | x, y | não | gap,transition,z | 1/0 | sim | 7/11 | — | Semantic inconsistency 3; Ambiguous behavior 4 |
| `alert.info` | Feedback | none | 3 | text, title | sim | — | 0/0 | sim | 1/1 | — | — |
| `alert.success` | Feedback | none | 3 | text, title | sim | — | 0/0 | sim | 1/1 | — | — |
| `alert.warning` | Feedback | none | 3 | text, title | sim | — | 0/0 | sim | 1/1 | — | — |
| `alert.error` | Feedback | none | 3 | text, title | sim | — | 0/0 | sim | 1/1 | — | — |
| `progress` | Feedback | none | 4 | value, max, label | sim | — | 0/0 | sim | 2/2 | — | — |
| `tooltip` | Feedback | nodes | 2 | text | sim | — | 0/0 | sim | — | — | — |
| `skeleton` | Feedback | none | 2 | lines | sim | — | 0/0 | sim | 1/1 | — | — |
| `video` | Multimedia | none | 3 | src, controls | sim | — | 0/0 | sim | 1/1 | controls:context-dependent | — |
| `audio` | Multimedia | none | 2 | src | sim | — | 0/0 | sim | — | — | — |
| `buttongroup` | Buttons | nodes | 10 | label | sim | variant | 1/1 | sim | 3/7 | — | Semantic inconsistency 1; Ambiguous behavior 4 |
| `segmented` | Buttons | nodes | 11 | label | sim | — | 1/1 | sim | 5/8 | — | Ambiguous behavior 3 |
| `toggle` | Buttons | none | 10 | text | sim | variant | 1/1 | sim | 7/7 | — | Semantic inconsistency 1 |
| `iconbutton` | Buttons | none | 10 | icon | sim | variant | 1/0 | sim | 7/7 | — | Semantic inconsistency 1 |
| `dropdown` | Buttons | nodes | 9 | text | sim | variant | 0/0 | sim | 7/8 | — | Semantic inconsistency 1; Ambiguous behavior 1 |
| `split` | Buttons | nodes | 10 | text | sim | variant | 1/0 | sim | 7/8 | — | Semantic inconsistency 1; Ambiguous behavior 1 |
| `item` | Buttons | nodes | 6 | text | não | — | 1/0 | sim | 0/4 | — | Ambiguous behavior 4 |
| `combobox` | Controls | none | 12 | label | sim | — | 1/1 | sim | 7/9 | — | Ambiguous behavior 2 |
| `multiselect` | Controls | none | 13 | label | sim | — | 1/1 | sim | 7/10 | — | Ambiguous behavior 3 |
| `checkboxgroup` | Controls | none | 11 | label | sim | — | 1/1 | sim | 6/8 | — | Ambiguous behavior 2 |
| `rangeslider` | Controls | none | 12 | label | sim | — | 1/1 | sim | 8/9 | — | Ambiguous behavior 1 |
| `rating` | Controls | none | 10 | label | sim | — | 1/1 | sim | 5/7 | clearable:context-dependent | Ambiguous behavior 1 |
| `counter` | Controls | none | 12 | label | sim | — | 1/1 | sim | 8/9 | — | Ambiguous behavior 1 |
| `theme` | Theme | sheet | 22 | name | não | border,font,shadow | 0/0 | sim | 21/21 | name:insufficient, scheme:context-dependent, fontSize:insufficient | Semantic inconsistency 3 |
| `container` | Layout | nodes | 3 | maxWidth, padding | sim | — | 0/0 | sim | 2/2 | — | — |
| `overlay` | Layout | nodes | 2 | height | sim | — | 0/0 | sim | 1/1 | — | — |
| `permissions` | Security | lines | 1 | — | não | — | 0/0 | sim | — | — | — |
| `animation` | Motion | nodes | 8 | name | não | delay | 0/0 | sim | 6/6 | duration:context-dependent, repeat:context-dependent, easing:context-dependent, direction:context-dependent, delay:context-dependent, fill:context-dependent | Semantic inconsistency 1 |
| `keyframe` | Motion | none | 11 | offset | não | opacity,scale,rotate,dx,dy,bg,border,w,h | 0/0 | sim | 0/9 | — | Semantic inconsistency 9; Ambiguous behavior 9 |
| `parallel` | Motion | nodes | 1 | — | não | — | 0/0 | sim | — | — | — |
| `animate` | Motion | none | 10 | target | não | opacity,scale,rotate,dx,dy,delay | 0/0 | sim | 0/8 | — | Semantic inconsistency 6; Ambiguous behavior 8 |
| `timer` | Time | none | 6 | — | não | — | 2/0 | sim | 0/3 | enabled:context-dependent | Ambiguous behavior 2 |
| `events` | Security | none | 9 | — | não | — | 8/0 | sim | — | — | — |
| `glyph` | Interface | none | 4 | name, size | sim | — | 0/0 | sim | 2/2 | — | — |
| `chip` | Interface | nodes | 11 | text | sim | — | 3/1 | sim | 5/6 | — | Ambiguous behavior 1 |
| `heading` | Interface | none | 3 | text, level | sim | — | 0/0 | sim | 1/1 | — | — |
| `text` | Interface | none | 2 | text | sim | — | 0/0 | sim | 82/82 | style:context-dependent, variant:context-dependent | — |
| `caption` | Interface | none | 2 | text | sim | — | 0/0 | sim | — | — | — |
| `carousel` | Navigation | nodes | 4 | — | sim | — | 0/1 | sim | 2/2 | dots:insufficient | — |
| `stepper` | Navigation | nodes | 2 | — | sim | — | 0/1 | sim | — | — | — |
| `step` | Navigation | nodes | 2 | title | não | — | 0/0 | sim | — | — | — |
| `pagination` | Navigation | none | 4 | total, pageSize | sim | — | 0/1 | sim | 0/1 | — | Ambiguous behavior 1 |
| `form` | Forms | nodes | 8 | — | sim | — | 2/0 | sim | 3/5 | valid:context-dependent | Ambiguous behavior 2 |
| `number` | Controls | none | 12 | label | sim | — | 1/1 | sim | 9/9 | — | — |
| `colorpicker` | Controls | none | 9 | label | sim | — | 1/1 | sim | 6/6 | — | — |
| `datepicker` | Controls | none | 11 | label | sim | — | 1/1 | sim | 6/8 | — | Ambiguous behavior 2 |
| `spinner` | Feedback | none | 3 | size, label | sim | — | 0/0 | sim | 2/2 | — | — |
| `empty` | Feedback | nodes | 3 | title, text | sim | — | 0/0 | sim | 2/2 | — | — |
| `image` | Multimedia | none | 9 | src, alt | sim | ratio | 0/0 | sim | 90/91 | lazy:context-dependent, style:context-dependent, variant:context-dependent | Semantic inconsistency 1; Ambiguous behavior 1 |
| `gallery` | Multimedia | nodes | 4 | cols, gap | sim | gap | 0/0 | sim | 3/3 | — | Semantic inconsistency 1 |
| `image.group` | Multimedia | nodes | 4 | cols, gap | sim | gap | 0/0 | sim | 3/3 | — | Semantic inconsistency 1 |
| `chart.area` | Visualization | pairs | 24 | title, height | sim | tooltip | 0/0 | sim | 18/23 | grid:insufficient, axes:insufficient, markers:insufficient, tooltip:insufficient | Semantic inconsistency 1; Ambiguous behavior 5 |
| `chart.pie` | Visualization | pairs | 21 | title, height | sim | tooltip | 0/0 | sim | 5/20 | grid:intentional, axes:intentional, markers:intentional, tooltip:insufficient | Semantic inconsistency 1; Ambiguous behavior 12 |
| `chart.gauge` | Visualization | none | 6 | value, min, max, label | sim | — | 0/0 | sim | 3/4 | — | Ambiguous behavior 1 |
| `chart.heatmap` | Visualization | rows | 2 | title | sim | — | 0/0 | sim | 1/1 | — | — |
| `drawer` | Overlay | nodes | 6 | title | sim | — | 1/1 | sim | 1/2 | — | Ambiguous behavior 1 |
| `trigger` | Overlay | nodes | 1 | — | não | — | 0/0 | sim | — | — | — |
| `popover` | Overlay | nodes | 4 | — | sim | — | 1/1 | sim | 1/1 | — | — |
| `emit` | Logic | none | 4 | name, payload | não | — | 0/0 | sim | 0/2 | — | Ambiguous behavior 2 |
| `style` | Style | sheet | 3 | name | não | — | 0/0 | sim | 1/1 | extends:insufficient | — |
| `variant` | Style | sheet | 3 | name | não | — | 0/0 | sim | 1/1 | extends:insufficient | — |
| `useTheme` | Style | none | 2 | name | não | — | 0/0 | sim | — | — | — |
| `scope` | Style | nodes | 2 | — | não | — | 0/0 | sim | 0/1 | — | Ambiguous behavior 1 |
| `hover` | Style | sheet | 1 | — | não | — | 0/0 | sim | — | — | — |
| `focus` | Style | sheet | 1 | — | não | — | 0/0 | sim | — | — | — |
| `focusVisible` | Style | sheet | 1 | — | não | — | 0/0 | sim | — | — | — |
| `active` | Style | sheet | 1 | — | não | — | 0/0 | sim | — | — | — |
| `selected` | Style | sheet | 1 | — | não | — | 0/0 | sim | — | — | — |
| `checked` | Style | sheet | 1 | — | não | — | 0/0 | sim | — | — | — |
| `expanded` | Style | sheet | 1 | — | não | — | 0/0 | sim | — | — | — |
| `pressed` | Style | sheet | 1 | — | não | — | 0/0 | sim | — | — | — |
| `invalid` | Style | sheet | 1 | — | não | — | 0/0 | sim | — | — | — |
| `dragging` | Style | sheet | 1 | — | não | — | 0/0 | sim | — | — | — |
| `loading` | Style | sheet | 1 | — | não | — | 0/0 | sim | — | — | — |
| `readonly` | Style | sheet | 1 | — | não | — | 0/0 | sim | — | — | — |
| `disabled` | Style | sheet | 1 | — | não | — | 0/0 | sim | — | — | — |
| `locked` | Style | sheet | 1 | — | não | — | 0/0 | sim | — | — | — |
| `shell` | Layout | nodes | 3 | — | sim | — | 0/0 | sim | 2/2 | — | — |
| `sidebar` | Layout | nodes | 4 | — | sim | w | 0/0 | sim | 2/3 | open:insufficient | Semantic inconsistency 1; Ambiguous behavior 1 |
| `main` | Layout | nodes | 1 | — | sim | — | 0/0 | sim | — | — | — |
| `header` | Layout | nodes | 1 | — | sim | — | 0/0 | sim | — | — | — |
| `footer` | Layout | nodes | 1 | — | sim | — | 0/0 | sim | — | — | — |
| `navigation` | Layout | nodes | 3 | label | sim | — | 0/0 | sim | 1/2 | — | Ambiguous behavior 1 |
| `navitem` | Layout | nodes | 6 | text | sim | — | 1/0 | sim | 3/4 | — | Ambiguous behavior 1 |
| `toolbar` | Layout | nodes | 2 | label | sim | — | 0/0 | sim | 1/1 | — | — |
| `breadcrumb` | Layout | lines | 1 | — | sim | — | 0/0 | sim | — | — | — |
| `splitpane` | Layout | nodes | 8 | size | sim | — | 1/1 | sim | 4/5 | — | Ambiguous behavior 1 |
| `scrollarea` | Layout | nodes | 3 | height | sim | — | 0/0 | sim | 1/2 | — | Ambiguous behavior 1 |
| `layer` | Layout | nodes | 3 | height | sim | w | 0/0 | sim | 2/2 | — | Semantic inconsistency 1 |
| `anchor` | Layout | nodes | 5 | — | sim | left,top,right,bottom | 0/0 | sim | 4/4 | — | Semantic inconsistency 4 |
| `page` | Navigation | nodes | 2 | name | não | — | 0/0 | sim | — | — | — |
| `outlet` | Navigation | none | 4 | page | sim | — | 0/0 | sim | 1/2 | fallback:context-dependent, home:dead | Semantic inconsistency 2 |
