# Matriz de auditoria de componentes — Fase 2.7.3

Gerada por `benchmarks/visual/matrix273.ts` a partir do registro real (154 componentes) e das capturas em `docs/phase-2.7.3/audit2/` (runtime isolado, 520×360, claro e escuro, componente do exemplo oficial).

| medida | valor |
|---|---|
| componentes no registro | 154 |
| não visuais (justificados) | 23 |
| capturados em claro+escuro | 130 |
| **inspecionados individualmente** | **85** |
| capturados mas não inspecionados | 45 |
| sem captura visual (declarados) | 1 |

**Leitura honesta.** "Inspecionado" significa que a imagem do componente foi examinada nesta fase (folha de contato, claro e escuro). Os demais têm captura arquivada, mas **nenhuma revisão** — a fase 2.7.3 não cobriu 100% dos componentes. Componentes geométricos/de desenho (Drawing, Layout, Motion) seguem contratos funcionais (posição, tamanho, transformação), não aparência de formulário; foram deliberadamente não forçados ao estilo de botão/campo.

| categoria | componente | captura | inspeção | achado | estado |
|---|---|---|---|---|---|
| Layout | @grid | sim | sim (claro+escuro) | sem defeito observado | ok |
| Layout | @row | sim | sim (claro+escuro) | sem defeito observado | ok |
| Layout | @column | sim | sim (claro+escuro) | sem defeito observado | ok |
| Layout | @box | sim | sim (claro+escuro) | sem defeito observado | ok |
| Layout | @stack | sim | não | — | não revisado |
| Layout | @spacer | sim | não | — | não revisado |
| Layout | @divider | sim | não | — | não revisado |
| Interface | @card | sim | sim (claro+escuro) | sem defeito observado | ok |
| Interface | @badge | sim | sim (claro+escuro) | sem defeito observado | ok |
| Interface | @avatar | sim | sim (claro+escuro) | sem defeito observado | ok |
| Interface | @tabs | sim | sim (claro+escuro) | sem defeito observado | ok |
| Interface | @label | sim | sim (claro+escuro) | sem defeito observado | ok |
| Interface | @tab | sim | sim (claro+escuro) | sem defeito observado | ok |
| Interface | @accordion | sim | sim (claro+escuro) | sem defeito observado | ok |
| Interface | @accordions | sim | sim (claro+escuro) | sem defeito observado | ok |
| Interface | @link | sim | sim (claro+escuro) | sem defeito observado | ok |
| Interface | @button | sim | sim (claro+escuro) | sem defeito observado | ok |
| Interface | @modal | sim | sim (claro+escuro) | sem defeito observado | ok |
| Forms | @input | sim | sim (claro+escuro) | border 1.7:1 → 3.4:1 (light) / 3.9:1 (dark) | fixed |
| Forms | @slider | sim | sim (claro+escuro) | native range with misaligned thumb → custom ARIA slider (keyboard, pointer, min/max/step, readonly); vertical not supported | fixed (vertical pending) |
| Forms | @select | sim | sim (claro+escuro) | native menu/arrow → custom button+listbox (keyboard, typeahead, Esc/Tab/outside, disabled options, text-only); placeholder prop added | fixed |
| Forms | @checkbox | sim | sim (claro+escuro) | border now ≥3:1 via --nmd-input | fixed |
| Forms | @radio | sim | sim (claro+escuro) | same | fixed |
| Forms | @textarea | sim | sim (claro+escuro) | same border fix | fixed |
| Forms | @switch | sim | sim (claro+escuro) | off-track now --nmd-input (≥3:1) | fixed |
| Visualization | @chart.bar | sim | sim (claro+escuro) | axis titles, log scale, locale numbers, localised empty state | fixed |
| Visualization | @chart.line | sim | sim (claro+escuro) | same | fixed |
| Visualization | @chart.donut | sim | sim (claro+escuro) | sem defeito observado | ok |
| Visualization | @chart.scatter | sim | sim (claro+escuro) | sem defeito observado | ok |
| Visualization | @chart.radar | sim | sim (claro+escuro) | sem defeito observado | ok |
| Data | @table | sim | sim (claro+escuro) | sem defeito observado | ok |
| Data | @thead | sim | sim (claro+escuro) | sem defeito observado | ok |
| Data | @tbody | sim | sim (claro+escuro) | sem defeito observado | ok |
| Data | @tfoot | sim | sim (claro+escuro) | sem defeito observado | ok |
| Data | @tr | sim | sim (claro+escuro) | sem defeito observado | ok |
| Data | @th | sim | sim (claro+escuro) | sem defeito observado | ok |
| Data | @td | sim | sim (claro+escuro) | sem defeito observado | ok |
| Data | @metric | sim | sim (claro+escuro) | sem defeito observado | ok |
| Data | @timeline | sim | sim (claro+escuro) | first marker was clipped by the left edge | fixed |
| Data | @tree | sim | sim (claro+escuro) | sem defeito observado | ok |
| Data | @list | sim | sim (claro+escuro) | text-only → also accepts @listitem children (icon, title, description, trailing content); list semantics kept | fixed |
| Data | @listitem | não | não | new | new |
| Drawing | @canvas | sim | sim (claro+escuro) | sem defeito observado | ok |
| Drawing | @rect | sim | sim (claro+escuro) | sem defeito observado | ok |
| Drawing | @circle | sim | sim (claro+escuro) | sem defeito observado | ok |
| Drawing | @ellipse | sim | sim (claro+escuro) | sem defeito observado | ok |
| Drawing | @line | sim | não | — | não revisado |
| Drawing | @polygon | sim | não | — | não revisado |
| Drawing | @star | sim | não | — | não revisado |
| Drawing | @ngon | sim | não | — | não revisado |
| Drawing | @triangle | sim | não | — | não revisado |
| Drawing | @diamond | sim | não | — | não revisado |
| Drawing | @arc | sim | não | — | não revisado |
| Drawing | @sector | sim | não | — | não revisado |
| Drawing | @ring | sim | não | — | não revisado |
| Drawing | @arrow | sim | não | — | não revisado |
| Drawing | @path | sim | não | — | não revisado |
| Drawing | @text | sim | não | — | não revisado |
| Drawing | @icon | sim | não | — | não revisado |
| Drawing | @node | sim | não | — | não revisado |
| Drawing | @connect | sim | não | — | não revisado |
| Drawing | @group | sim | não | — | não revisado |
| Drawing | @flow | sim | não | — | não revisado |
| Feedback | @alert.info | sim | sim (claro+escuro) | sem defeito observado | ok |
| Feedback | @alert.success | sim | sim (claro+escuro) | sem defeito observado | ok |
| Feedback | @alert.warning | sim | sim (claro+escuro) | sem defeito observado | ok |
| Feedback | @alert.error | sim | sim (claro+escuro) | sem defeito observado | ok |
| Feedback | @progress | sim | sim (claro+escuro) | sem defeito observado | ok |
| Feedback | @tooltip | sim | sim (claro+escuro) | sem defeito observado | ok |
| Feedback | @skeleton | sim | sim (claro+escuro) | light placeholder is faint (decorative, matches shadcn) | accepted |
| Multimedia | @video | sim | não | — | não revisado |
| Multimedia | @audio | sim | não | — | não revisado |
| Buttons | @buttongroup | sim | sim (claro+escuro) | sem defeito observado | ok |
| Buttons | @segmented | sim | sim (claro+escuro) | stretched to the container width → fits content | fixed |
| Buttons | @toggle | sim | sim (claro+escuro) | sem defeito observado | ok |
| Buttons | @iconbutton | sim | sim (claro+escuro) | sem defeito observado | ok |
| Buttons | @dropdown | sim | sim (claro+escuro) | "More actions" label localised | fixed |
| Buttons | @split | sim | sim (claro+escuro) | same | fixed |
| Buttons | @item | sim | sim (claro+escuro) | sem defeito observado | ok |
| Controls | @combobox | sim | sim (claro+escuro) | popup overran the surface edge; nested input box/double ring | fixed |
| Controls | @multiselect | sim | sim (claro+escuro) | same two defects | fixed |
| Controls | @checkboxgroup | sim | sim (claro+escuro) | border fix | fixed |
| Controls | @rangeslider | sim | sim (claro+escuro) | two stacked native ranges → one custom two-handle slider; handles cannot cross | fixed (vertical pending) |
| Controls | @rating | sim | sim (claro+escuro) | label localised; stars use --nmd-warn (brown in light, 4.5:1 text token) | partial |
| Controls | @counter | sim | sim (claro+escuro) | labels localised | fixed |
| Theme | @theme | — | n/a: theme tokens: validated by theme tests and the theme gallery | — | não revisado |
| Layout | @container | sim | não | — | não revisado |
| Layout | @overlay | sim | não | — | não revisado |
| Security | @permissions | — | n/a: permission declarations: no visual output | — | não revisado |
| Motion | @animation | sim | não | — | não revisado |
| Motion | @keyframe | sim | não | — | não revisado |
| Motion | @parallel | sim | não | — | não revisado |
| Motion | @animate | sim | não | — | não revisado |
| Time | @timer | — | n/a: timer: no visual output | — | não revisado |
| Security | @events | — | n/a: permission declarations: no visual output | — | não revisado |
| Interface | @glyph | sim | sim (claro+escuro) | sem defeito observado | ok |
| Interface | @chip | sim | sim (claro+escuro) | sem defeito observado | ok |
| Interface | @heading | sim | sim (claro+escuro) | sem defeito observado | ok |
| Interface | @text | sim | não | — | não revisado |
| Interface | @caption | sim | sim (claro+escuro) | sem defeito observado | ok |
| Navigation | @carousel | sim | sim (claro+escuro) | slide label localised | fixed |
| Navigation | @stepper | sim | sim (claro+escuro) | sem defeito observado | ok |
| Navigation | @step | sim | sim (claro+escuro) | sem defeito observado | ok |
| Navigation | @pagination | sim | sim (claro+escuro) | aria-label localised | fixed |
| Forms | @form | sim | sim (claro+escuro) | sem defeito observado | ok |
| Controls | @number | sim | sim (claro+escuro) | border fix only | fixed |
| Controls | @colorpicker | sim | sim (claro+escuro) | native swatch with inner rectangle → full swatch (native picker kept for the OS colour dialog) | fixed |
| Controls | @datepicker | sim | sim (claro+escuro) | native date input kept on the main branch; custom calendar is DONE on branch phase-2.7.3-calendar but costs host +1.2 KiB (over budget) — owner decision | pending (decision) |
| Feedback | @spinner | sim | sim (claro+escuro) | sem defeito observado | ok |
| Feedback | @empty | sim | sim (claro+escuro) | dashed border faint (decorative) | accepted |
| Multimedia | @image | sim | não | — | não revisado |
| Multimedia | @gallery | sim | não | — | não revisado |
| Multimedia | @image.group | sim | não | — | não revisado |
| Visualization | @chart.area | sim | sim (claro+escuro) | same | fixed |
| Visualization | @chart.pie | sim | sim (claro+escuro) | slices were placed with inconsistent offsets (a wedge missing, wrong sizes) and a stray hole → solid disc, shares exact | fixed |
| Visualization | @chart.gauge | sim | sim (claro+escuro) | sem defeito observado | ok |
| Visualization | @chart.heatmap | sim | sim (claro+escuro) | sem defeito observado | ok |
| Overlay | @drawer | sim | sim (claro+escuro) | sem defeito observado | ok |
| Overlay | @trigger | sim | sim (claro+escuro) | sem defeito observado | ok |
| Overlay | @popover | sim | sim (claro+escuro) | sem defeito observado | ok |
| Logic | @emit | — | n/a: declarative logic, renders nothing | — | não revisado |
| Style | @style | — | n/a: style declarations (@hover, @focus…): no box of their own | — | não revisado |
| Style | @variant | — | n/a: style declarations (@hover, @focus…): no box of their own | — | não revisado |
| Style | @useTheme | — | n/a: style declarations (@hover, @focus…): no box of their own | — | não revisado |
| Style | @scope | — | n/a: style declarations (@hover, @focus…): no box of their own | — | não revisado |
| Style | @hover | — | n/a: style declarations (@hover, @focus…): no box of their own | — | não revisado |
| Style | @focus | — | n/a: style declarations (@hover, @focus…): no box of their own | — | não revisado |
| Style | @focusVisible | — | n/a: style declarations (@hover, @focus…): no box of their own | — | não revisado |
| Style | @active | — | n/a: style declarations (@hover, @focus…): no box of their own | — | não revisado |
| Style | @selected | — | n/a: style declarations (@hover, @focus…): no box of their own | — | não revisado |
| Style | @checked | — | n/a: style declarations (@hover, @focus…): no box of their own | — | não revisado |
| Style | @expanded | — | n/a: style declarations (@hover, @focus…): no box of their own | — | não revisado |
| Style | @pressed | — | n/a: style declarations (@hover, @focus…): no box of their own | — | não revisado |
| Style | @invalid | — | n/a: style declarations (@hover, @focus…): no box of their own | — | não revisado |
| Style | @dragging | — | n/a: style declarations (@hover, @focus…): no box of their own | — | não revisado |
| Style | @loading | — | n/a: style declarations (@hover, @focus…): no box of their own | — | não revisado |
| Style | @readonly | — | n/a: style declarations (@hover, @focus…): no box of their own | — | não revisado |
| Style | @disabled | — | n/a: style declarations (@hover, @focus…): no box of their own | — | não revisado |
| Style | @locked | — | n/a: style declarations (@hover, @focus…): no box of their own | — | não revisado |
| Layout | @shell | sim | não | — | não revisado |
| Layout | @sidebar | sim | não | — | não revisado |
| Layout | @main | sim | não | — | não revisado |
| Layout | @header | sim | não | — | não revisado |
| Layout | @footer | sim | não | — | não revisado |
| Layout | @navigation | sim | não | — | não revisado |
| Layout | @navitem | sim | não | — | não revisado |
| Layout | @toolbar | sim | não | — | não revisado |
| Layout | @breadcrumb | sim | não | aria-label localised | fixed |
| Layout | @splitpane | sim | não | — | não revisado |
| Layout | @scrollarea | sim | não | aria-label localised | fixed |
| Layout | @layer | sim | não | — | não revisado |
| Layout | @anchor | sim | não | — | não revisado |
| Navigation | @page | sim | sim (claro+escuro) | sem defeito observado | ok |
| Navigation | @outlet | sim | sim (claro+escuro) | sem defeito observado | ok |
