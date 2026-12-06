# Component reference

> Generated from the component registry (`npm run docs`). NextMD spec v0.1.

Positional arguments follow the order of the property table; properties marked *named* can only be passed by name.

## Language constructs

| Construct | Syntax | Description |
|---|---|---|
| `@state` | `@state name = expr` | Declares reactive state (top level only). |
| `@computed` | `@computed name = expr` | Derived value, recomputed when state changes. Cycles are diagnosed. |
| `@if` | `@if expr / @else if expr / @else` | Conditional rendering. |
| `@for` | `@for item in list / @for i, item in list` | Iteration over lists, objects or a number. |
| `@component` | `@component Name(a, b=default)` | User-defined reusable component. Use @slot for children. |
| `@nextmd` | `@nextmd 0.1` | Optional spec version pragma. |
| `@slot` | `@slot` | Inside `@component`: renders the children given by the caller. |

## Universal properties

Accepted by every component except the Drawing shapes, `@theme`, `@emit`, `@tab` and `@step` (and only where the component does not declare a property of the same name). All take reactive expressions.

| Property | Type | Description |
|---|---|---|
| `w` | any | Width: px, "50%", "full", "auto" or "fit". |
| `h` | any | Height: px, "50%", "full", "auto" or "fit". |
| `minw` | any | Minimum width. |
| `maxw` | any | Maximum width. |
| `minh` | any | Minimum height. |
| `maxh` | any | Maximum height. |
| `ratio` | any | Aspect ratio: 1.5 or "16/9". |
| `m` | any | Margin on the spacing scale: one value, [vertical, horizontal] or [top, right, bottom, left]. |
| `mt` | any | Top margin. |
| `mr` | any | Right margin. |
| `mb` | any | Bottom margin. |
| `ml` | any | Left margin. |
| `grow` | any | Flex grow (0–10). A growing item may shrink below its content (min-size 0), so scroll regions inside it scroll. |
| `shrink` | any | Flex shrink (0–10). |
| `basis` | any | Flex basis. |
| `place` | any | Alignment of this component inside its parent (flex/grid): start | center | end | stretch. |
| `order` | any | Visual order among siblings (−20…20). Reading order is unchanged. |
| `z` | any | Local layer (0–10) inside this message only; never above the host. |
| `colspan` | any | Grid columns spanned (1–24). |
| `rowspan` | any | Grid rows spanned (1–24). |
| `bg` | any | Background: color, token, palette name or gradient (linear(...), radial(...)). `none` = transparent. |
| `fg` | any | Text color. |
| `border` | any | Border color (adds a 1px border unless `bw` is given). `none` removes the border. |
| `bw` | any | Border width in px (0–16). |
| `bstyle` | any | Border style. |
| `bt` | any | Top border width in px. |
| `br` | any | Right border width in px. |
| `bb` | any | Bottom border width in px. |
| `bl` | any | Left border width in px. |
| `rounded` | any | Corner radius: none | sm | md | lg | full, or px (0–999), or a radius token. |
| `shadow` | any | Shadow: none | sm | md | lg | xl | glow | inset, a shadow token, or [x, y, blur, color] / [x, y, blur, spread, color] (blur ≤ 64). |
| `outline` | any | Outline color (does not replace the mandatory focus indicator). |
| `pad` | any | Padding on the spacing scale (×4px): one value, [vertical, horizontal] or [top, right, bottom, left]. |
| `pt` | any | Top padding. |
| `pr` | any | Right padding. |
| `pb` | any | Bottom padding. |
| `pl` | any | Left padding. |
| `gap` | any | Gap between children (flex/grid), spacing scale. |
| `overflow` | any | visible | hidden | clip | auto | scroll. |
| `flex` | any | Lays children out with flexbox: row | column. |
| `items` | any | Cross-axis alignment of children: start | center | end | stretch | baseline. |
| `justify` | any | Main-axis distribution: start | center | end | between | around | evenly. |
| `wrap` | any | Wrap flex children onto several lines. |
| `tracks` | any | Grid columns: a list like [1, 2, "200px", "auto"] (numbers are fr units, max 12). |
| `font` | any | Font family: sans | serif | mono | system, a font token, or a family the host allows. |
| `fs` | any | Font size in px (8–96). |
| `weight` | any | Font weight: 100–900 or thin | light | normal | medium | semibold | bold | black. |
| `lh` | any | Line height multiplier (0.8–3). |
| `ls` | any | Letter spacing in px (−2…10). |
| `ta` | any | Text alignment: left | center | right | justify. |
| `decor` | any | Text decoration: none | underline | line-through | overline. |
| `truncate` | any | Single line, cut with an ellipsis. |
| `textwrap` | any | wrap | nowrap | balance | pretty. |
| `tt` | any | Text transform: none | uppercase | lowercase | capitalize. |
| `clamp` | any | Line clamp: show at most N lines (1–12), then an ellipsis. |
| `fblur` | any | Blur filter in px (0–24). Costly effects are bounded. |
| `backdrop` | any | Blur of what is behind the component, in px (0–16). Bounded because it is expensive. |
| `gapx` | any | Horizontal gap between children (spacing scale). |
| `gapy` | any | Vertical gap between children (spacing scale). |
| `mx` | any | Horizontal margin: spacing scale or "auto" (centres a sized component). |
| `my` | any | Vertical margin: spacing scale or "auto". |
| `pos` | any | Positioning: relative | absolute | sticky. `absolute` is placed against the nearest positioned ancestor and never leaves the document surface; there is no `fixed`. |
| `top` | any | Offset from the top edge (px or %, −2000…4000). Use with `pos`. |
| `right` | any | Offset from the right edge (px or %). Use with `pos`. |
| `bottom` | any | Offset from the bottom edge (px or %). Use with `pos`. |
| `left` | any | Offset from the left edge (px or %). Use with `pos`. |
| `cursor` | any | Mouse cursor (allowlisted). |
| `style` | any | Named style(s) from @style / the design system: `style=card` or `style="a b"` (later wins). |
| `variant` | string | Component variant from @variant / the design system (`@button(variant="neon")`). |
| `skew` | number | Visual skew in degrees (−60…60). |
| `origin` | center \| top \| bottom \| left \| right \| top left \| top right \| bottom left \| bottom right | Transform origin. |
| `visible` | boolean | false hides the component but keeps it mounted (internal state and focus survive). Use @if to remove it from the tree. |
| `tooltip` | string | Hover/focus hint text. |
| `opacity` | number | 0–1. |
| `scale` | number | Visual scale 0–4 (1 = normal). Does not change layout. |
| `rotate` | number | Visual rotation in degrees (−3600…3600). |
| `dx` | number | Visual horizontal offset in px (−300…300). Does not change layout. |
| `dy` | number | Visual vertical offset in px (−300…300). Does not change layout. |
| `transition` | number | Milliseconds (0–5000) to animate changes of opacity, scale, rotate, dx, dy, bg, border, w, h when their (reactive) values change. Needs the `animation` permission; honors reduced motion. |
| `delay` | number | Milliseconds (0–5000) before a transition / animation starts. |
| `ease` | linear \| ease \| ease-in \| ease-out \| ease-in-out | Easing of transitions and of `animate`. |
| `animate` | string | Name of an @animation of this document (or a built-in: pulse, fade, spin, draw). `none` stops it. Needs the `animation` permission; honors reduced motion. |

## Layout

### `@grid`

Responsive grid with N equal columns.

| Property | Type | Default | Description |
|---|---|---|---|
| `cols` | number | `2` | Columns |
| `gap` | number | `4` | Gap (1 = 4px) |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@grid(2) {
  @card("A")
  @card("B")
}
```

### `@row`

Horizontal flex row.

| Property | Type | Default | Description |
|---|---|---|---|
| `gap` | number | `3` | Gap (1 = 4px) |
| `align` *(named)* | start \| center \| end \| stretch | `"center"` | Vertical alignment |
| `wrap` *(named)* | boolean | `true` | Wrap items |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@row {
  @badge("A")
  @badge("B")
}
```

### `@column`

Vertical flex column.

| Property | Type | Default | Description |
|---|---|---|---|
| `gap` | number | `3` | Gap (1 = 4px) |
| `align` *(named)* | start \| center \| end \| stretch | `"stretch"` | Horizontal alignment |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@column {
  @badge("A")
  @badge("B")
}
```

### `@box`

Generic container: ONE visible box. Its size (w, h, min/max, ratio), padding, background, border, radius, shadow, overflow and alignment (items, justify, flex) all describe the same element, so a 40×40 coloured circle with a centred icon is just a box. Column flow by default (`flex=row` for a row).

| Property | Type | Default | Description |
|---|---|---|---|
| `gap` | number | `0` | Gap (1 = 4px) |
| `align` *(named)* | start \| center \| end \| stretch | `"stretch"` | Cross-axis alignment of children |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@box(w=40, h=40, bg="#6366f1", rounded=full, align=center, justify=center) {
  @glyph("user", size=20, fg=white)
}
```

### `@stack`

Vertical stack with spacing (alias of column with larger gap).

| Property | Type | Default | Description |
|---|---|---|---|
| `gap` | number | `4` | Gap (1 = 4px) |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@stack {
  Hello
  @divider
}
```

### `@spacer`

Flexible or fixed blank space.

| Property | Type | Default | Description |
|---|---|---|---|
| `size` | number | `4` | Height in units (1 = 4px) |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@spacer(6)
```

### `@divider`

Horizontal rule with optional label.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Centered label |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@divider("ou")
```

### `@container`

Centered max-width wrapper.

| Property | Type | Default | Description |
|---|---|---|---|
| `maxWidth` | number | `960` | Max width in px |
| `padding` | number | `0` | Padding (1 = 4px) |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@container(600) {
  Texto
}
```

### `@overlay`

Layers its children on top of each other (first = bottom).

| Property | Type | Default | Description |
|---|---|---|---|
| `height` | number |  | Height in px |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@overlay(120) {
  @skeleton(1)
  @badge("Sobreposto")
}
```

### `@shell`

Application frame: an optional @sidebar next to the rest (@header, @main, @footer). Stays inside its surface; on narrow surfaces (`collapseBelow`, px) the sidebar stacks on top.

| Property | Type | Default | Description |
|---|---|---|---|
| `collapseBelow` *(named)* | number | `480` | Stack the sidebar above the content when the surface is narrower than this (px) |
| `height` *(named)* | number |  | Height in px (default: fits content, min 240) |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@shell {
  @sidebar(w=200) {
    # Menu
  }
  @main {
    @header {
      # Título
    }
    Conteúdo
  }
}
```

### `@sidebar`

Side region of a @shell. Can be collapsed (`open=false`) and reacts to state. Needs the sidebar capability (not available on inline surfaces).

| Property | Type | Default | Description |
|---|---|---|---|
| `w` *(named)* | number | `200` | Width in px (80–400) |
| `open` *(named)* | boolean | `true` | false collapses it to a thin rail |
| `side` *(named)* | string | `"left"` | left | right |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@shell {
  @sidebar(w=220, open=true) {
    @navitem("Início")
  }
  @main {
    Olá
  }
}
```

### `@main`

Main region of a @shell (fills the remaining space, scrolls when taller than the shell).

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@main {
  Conteúdo
}
```

### `@header`

Header region (top of a @shell, @main or @card).

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@header {
  # Título
}
```

### `@footer`

Footer region.

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@footer {
  Rodapé
}
```

### `@navigation`

Navigation list (landmark `nav`). Holds @navitem children.

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Accessible name |
| `direction` *(named)* | string | `"column"` | column | row |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@navigation {
  @navitem("A")
  @navitem("B")
}
```

### `@navitem`

Navigation entry. `active` marks the current one (aria-current). Runs `click` unless disabled or the document is locked.

| Property | Type | Default | Description |
|---|---|---|---|
| `text` | string | `""` | Label (or use a block body) |
| `active` *(named)* | boolean | `false` | Current item |
| `icon` *(named)* | string |  | Icon name |
| `disabled` *(named)* | boolean | `false` | Not interactive |
| `click` *(named)* | action |  | Runs on click |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state page = "painel"
@navitem("Painel", active=page == "painel", click=page = "painel")
```

### `@toolbar`

Horizontal group of controls (role toolbar).

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `"Ferramentas"` | Accessible name |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@toolbar {
  @button("A")
  @button("B")
}
```

### `@breadcrumb`

Path of the current page; one item per line (`Home`, `Docs`, `Atual`). The last one is the current page.

Body: **lines**

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@breadcrumb {
  Home
  Docs
  Atual
}
```

### `@splitpane`

Two panes (the first two children) separated by a draggable, keyboard-operable divider. `size` is the first pane in percent, clamped to min/max; it can be bound.

| Property | Type | Default | Description |
|---|---|---|---|
| `size` | number | `50` | First pane percent |
| `min` *(named)* | number | `15` | Minimum percent (5–45) |
| `max` *(named)* | number | `85` | Maximum percent (55–95) |
| `direction` *(named)* | string | `"row"` | row | column |
| `height` *(named)* | number | `240` | Height px (80–1200) |
| `bind` *(named)* | bind |  | State variable receiving the size |
| `change` *(named)* | action |  | Runs when the divider is released |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@splitpane(size=40) {
  @card {
    A
  }
  @card {
    B
  }
}
```

### `@scrollarea`

Scrolls its content (keyboard focusable). Without `height` it takes the space its parent gives it (use grow=1 / h=full in a column of a bounded surface); `height` caps it in px.

| Property | Type | Default | Description |
|---|---|---|---|
| `height` | number |  | Optional max height in px (40–1200) |
| `direction` *(named)* | string | `"y"` | y | x | both |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@scrollarea(160) {
  Texto longo
}
```

### `@layer`

Stacks its children on top of each other inside its own box (like @overlay, with a fixed size). Nothing escapes the box.

| Property | Type | Default | Description |
|---|---|---|---|
| `w` *(named)* | number |  | Width px |
| `height` | number | `160` | Height px (16–1200) |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@layer(120) {
  @skeleton(1)
  @badge("Sobre")
}
```

### `@anchor`

Places its content at an exact position inside the nearest @layer (left/top/right/bottom in px or %). Outside a @layer it is laid out normally. The position is clamped to the layer: it can never leave it.

| Property | Type | Default | Description |
|---|---|---|---|
| `left` *(named)* | any |  | Left px or % |
| `top` *(named)* | any |  | Top px or % |
| `right` *(named)* | any |  | Right px or % |
| `bottom` *(named)* | any |  | Bottom px or % |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@layer(200) {
  @anchor(left=12, top=12) {
    @badge("canto")
  }
  @anchor(right="10%", bottom=8) {
    @button("OK")
  }
}
```

## Interface

### `@card`

Surface container with optional title.

| Property | Type | Default | Description |
|---|---|---|---|
| `title` | string | `""` | Card title |
| `subtitle` | string | `""` | Subtitle |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@card("Resumo") {
  Texto *livre*.
}
```

### `@badge`

Small status label: text, or a block body (icon + text…).

| Property | Type | Default | Description |
|---|---|---|---|
| `text` | string | `""` | Label (or use a block body) |
| `variant` *(named)* | default \| secondary \| outline \| destructive | `"default"` | Neutral style (like @button). Ignored when `color` is given |
| `color` *(named)* | color |  | Semantic tint (success, warning, danger, info, blue…); overrides `variant` |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@badge("Novo", color=green)
```

### `@avatar`

Circular avatar with initials or image.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `name` | string | `""` | Name (used for initials) |
| `src` *(named)* | url |  | Image URL (subject to resource policy) |
| `size` | number | `40` | Size in px |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@avatar("Ana Souza")
```

### `@tabs`

Tab container; children must be @tab. Optional bind= holds the active tab (index, or the tab title) so buttons/other components can switch tabs.

| Property | Type | Default | Description |
|---|---|---|---|
| `bind` *(named)* | bind |  | State variable with the active tab (index or title) |
| `change` *(named)* | action |  | Runs when the user switches tab |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@tabs {
  @tab("Um") {
    Conteúdo 1
  }
  @tab("Dois") {
    Conteúdo 2
  }
}
```

### `@label`

Rich header of a @tab or @accordion (icon, badge, text…): replaces `title`.

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@tabs {
  @tab(id=inbox) {
    @label {
      @glyph("mail")
      Entrada
    }
    Conteúdo
  }
}
```

### `@tab`

A panel inside @tabs. Title text, or a child @label for a rich header (then give the tab an `id`).

| Property | Type | Default | Description |
|---|---|---|---|
| `title` | string | `""` | Tab label |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@tabs {
  @tab("A") {
    ok
  }
}
```

### `@accordion`

Collapsible section. Header: `title`, or a child @label.

| Property | Type | Default | Description |
|---|---|---|---|
| `title` | string | `""` | Header |
| `open` | boolean | `false` | Initially open (uncontrolled) |
| `bind` *(named)* | bind |  | State variable (true/false) controlling open/closed |
| `change` *(named)* | action |  | Runs when it opens or closes |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@accordion("Detalhes") {
  Conteúdo
}
```

### `@accordions`

Group of @accordion items: one open at a time by default, `multiple=true` allows several. bind= holds the open item (its id, else its title) or, with multiple, a list of them.

| Property | Type | Default | Description |
|---|---|---|---|
| `multiple` *(named)* | boolean | `false` | Allow several open items |
| `bind` *(named)* | bind |  | State variable: open item key (string) or list of keys |
| `change` *(named)* | action |  | Runs when an item opens or closes |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@accordions {
  @accordion("A", id="a") {
    Um
  }
  @accordion("B", id="b") {
    Dois
  }
}
```

### `@link`

Link: text (or any content in a block) that points to a destination. `href` forms: `#id` jumps to the component with that `id` inside this document (no navigation); `https://…`, `mailto:`, `tel:` ask the HOST to open it through the `link.open` external event (deny-by-default: the document never navigates by itself). Relative references (`/x`, `x.html`) are rejected: they would resolve against the host origin. Cannot contain buttons or other interactive controls.

| Property | Type | Default | Description |
|---|---|---|---|
| `text` | string | `""` | Link text (omit when the block holds the content) |
| `href` *(named)* **\*** | url |  | Destination: #id, https://, mailto: or tel: |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@link("Documentation", href="https://example.com/docs")
@link(href="#pricing") {
  @glyph("arrow")
  Pricing
}
```

### `@button`

Button. Every property accepts a reactive expression: label, icon, color, size, disabled, loading, pressed… A disabled or loading button never runs its action. Child `@emit(...)` sends an external action.

| Property | Type | Default | Description |
|---|---|---|---|
| `text` | string | `""` | Label (alias: label). Optional for icon-only buttons |
| `click` *(named)* | action |  | Action, e.g. count += 1 |
| `variant` *(named)* | primary \| secondary \| ghost \| danger \| outline | `"primary"` | Style |
| `icon` *(named)* | string |  | Icon name (see @glyph) |
| `iconPosition` *(named)* | left \| right | `"left"` | Icon side |
| `color` *(named)* | color |  | Accent color: palette name, semantic token (success, danger, warning, info, primary) or color |
| `size` *(named)* | sm \| md \| lg | `"md"` | Size |
| `disabled` *(named)* | boolean | `false` | Not interactive (mouse, keyboard and programmatic). An invalid expression also disables it |
| `loading` *(named)* | boolean | `false` | Shows a spinner and blocks interaction |
| `pressed` *(named)* | boolean |  | Toggle state (aria-pressed) — use for toggle buttons |
| `block` *(named)* | boolean | `false` | Full width |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state active = false
@button(active ? "Desativar" : "Ativar", icon=active ? "power-off" : "power", color=active ? "danger" : "success", click=active = !active)
@button(click=active = !active) {
  @glyph("power")
  Toggle
}
```

### `@modal`

Dialog. Uncontrolled: opened by its trigger button. Controlled: `bind=open` (no trigger button unless `trigger` or a child @trigger is given). Esc / backdrop / ✕ close it.

| Property | Type | Default | Description |
|---|---|---|---|
| `title` **\*** | string |  | Dialog title |
| `trigger` *(named)* | string |  | Trigger button label (uncontrolled default: "Abrir") |
| `bind` *(named)* | bind |  | State variable (true/false) controlling visibility |
| `change` *(named)* | action |  | Runs when it opens or closes |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state open = false
@button("Abrir", click=open = true)
@modal("Aviso", bind=open) {
  Olá!
  @button("Fechar", click=open = false)
}
```

### `@glyph`

Built-in UI icon (user, database, server, cloud, check, x, star, heart, home, mail, settings, bolt, globe, lock, search, file, chart, arrow).

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `name` **\*** | string |  | Icon name |
| `size` | number | `20` | Size in px |
| `color` *(named)* | color |  | Color |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@glyph("star", 24)
```

### `@chip`

Compact tag. Becomes interactive with `click`, `bind` (selected) or `remove`: selectable and removable chips.

| Property | Type | Default | Description |
|---|---|---|---|
| `text` | string | `""` | Label (or use a block body) |
| `color` *(named)* | color |  | Color |
| `icon` *(named)* | string |  | Icon name (see @glyph) |
| `selected` *(named)* | boolean |  | Selected look (aria-pressed) |
| `bind` *(named)* | bind |  | State variable (true/false) toggled when the chip is clicked |
| `removable` *(named)* | boolean | `false` | Shows a remove (✕) button |
| `remove` *(named)* | action |  | Runs when the remove button is used |
| `click` *(named)* | action |  | Runs when the chip is clicked |
| `change` *(named)* | action |  | Runs after `bind` toggles |
| `disabled` *(named)* | boolean | `false` | Not interactive |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state on = false
@chip("TypeScript", bind=on, color=blue)
```

### `@heading`

Heading (level 1–6) that follows the theme.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `text` **\*** | string |  | Content |
| `level` | number | `2` | Level |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@heading("Título", 2)
```

### `@text`

Styled inline text. Inside @canvas it is the drawing text. `color` is accepted as another name of `fg` (the text colour).

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `text` **\*** | string |  | Content |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@text("Total", fg=muted, tt=upper)
```

### `@caption`

Small muted text.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `text` **\*** | string |  | Content |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@caption("Fonte: relatório")
```

## Forms

### `@input`

Single-line text/number input.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Field label |
| `bind` *(named)* | bind |  | Reactive @state variable to bind |
| `change` *(named)* | action |  | Runs after the value changes |
| `placeholder` *(named)* | string | `""` | Placeholder |
| `type` *(named)* | text \| number \| email \| password | `"text"` | Input type |
| `disabled` *(named)* | boolean | `false` | Not interactive; cannot change its binding or run actions. An invalid expression also disables it |
| `readonly` *(named)* | boolean | `false` | Shows the value but cannot be edited |
| `required` *(named)* | boolean | `false` | Marks the field as required (label asterisk, aria-required) |
| `error` *(named)* | any |  | Error message (reactive validation): shown under the field, sets aria-invalid. Empty/false = valid |
| `helperText` *(named)* | string |  | Helper text under the field |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state name = "Ana"
@input("Nome", bind=name)
```

### `@slider`

Numeric slider.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Field label |
| `bind` *(named)* | bind |  | Reactive @state variable to bind |
| `change` *(named)* | action |  | Runs after the value changes |
| `min` *(named)* | number | `0` | Minimum |
| `max` *(named)* | number | `100` | Maximum |
| `step` *(named)* | number | `1` | Step |
| `disabled` *(named)* | boolean | `false` | Not interactive; cannot change its binding or run actions. An invalid expression also disables it |
| `readonly` *(named)* | boolean | `false` | Shows the value but cannot be edited |
| `required` *(named)* | boolean | `false` | Marks the field as required (label asterisk, aria-required) |
| `error` *(named)* | any |  | Error message (reactive validation): shown under the field, sets aria-invalid. Empty/false = valid |
| `helperText` *(named)* | string |  | Helper text under the field |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state q = 5
@slider("Qtd", bind=q, min=1, max=10)
```

### `@select`

Dropdown select.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Field label |
| `bind` *(named)* | bind |  | Reactive @state variable to bind |
| `change` *(named)* | action |  | Runs after the value changes |
| `options` *(named)* | array | `[]` | List of options |
| `placeholder` *(named)* | string | `""` | Placeholder |
| `disabled` *(named)* | boolean | `false` | Not interactive; cannot change its binding or run actions. An invalid expression also disables it |
| `readonly` *(named)* | boolean | `false` | Shows the value but cannot be edited |
| `required` *(named)* | boolean | `false` | Marks the field as required (label asterisk, aria-required) |
| `error` *(named)* | any |  | Error message (reactive validation): shown under the field, sets aria-invalid. Empty/false = valid |
| `helperText` *(named)* | string |  | Helper text under the field |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state c = "a"
@select("Letra", bind=c, options=["a", "b"])
```

### `@checkbox`

Boolean checkbox.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Field label |
| `bind` *(named)* | bind |  | Reactive @state variable to bind |
| `change` *(named)* | action |  | Runs after the value changes |
| `disabled` *(named)* | boolean | `false` | Not interactive; cannot change its binding or run actions. An invalid expression also disables it |
| `readonly` *(named)* | boolean | `false` | Shows the value but cannot be edited |
| `required` *(named)* | boolean | `false` | Marks the field as required (label asterisk, aria-required) |
| `error` *(named)* | any |  | Error message (reactive validation): shown under the field, sets aria-invalid. Empty/false = valid |
| `helperText` *(named)* | string |  | Helper text under the field |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state ok = true
@checkbox("Aceito", bind=ok)
```

### `@radio`

Radio group.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Field label |
| `bind` *(named)* | bind |  | Reactive @state variable to bind |
| `change` *(named)* | action |  | Runs after the value changes |
| `options` *(named)* | array | `[]` | List of options |
| `disabled` *(named)* | boolean | `false` | Not interactive; cannot change its binding or run actions. An invalid expression also disables it |
| `readonly` *(named)* | boolean | `false` | Shows the value but cannot be edited |
| `required` *(named)* | boolean | `false` | Marks the field as required (label asterisk, aria-required) |
| `error` *(named)* | any |  | Error message (reactive validation): shown under the field, sets aria-invalid. Empty/false = valid |
| `helperText` *(named)* | string |  | Helper text under the field |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state c = "a"
@radio("Letra", bind=c, options=["a", "b"])
```

### `@textarea`

Multi-line text input.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Field label |
| `bind` *(named)* | bind |  | Reactive @state variable to bind |
| `change` *(named)* | action |  | Runs after the value changes |
| `rows` *(named)* | number | `3` | Rows |
| `placeholder` *(named)* | string | `""` | Placeholder |
| `disabled` *(named)* | boolean | `false` | Not interactive; cannot change its binding or run actions. An invalid expression also disables it |
| `readonly` *(named)* | boolean | `false` | Shows the value but cannot be edited |
| `required` *(named)* | boolean | `false` | Marks the field as required (label asterisk, aria-required) |
| `error` *(named)* | any |  | Error message (reactive validation): shown under the field, sets aria-invalid. Empty/false = valid |
| `helperText` *(named)* | string |  | Helper text under the field |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state t = ""
@textarea("Notas", bind=t)
```

### `@switch`

On/off toggle.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Field label |
| `bind` *(named)* | bind |  | Reactive @state variable to bind |
| `change` *(named)* | action |  | Runs after the value changes |
| `disabled` *(named)* | boolean | `false` | Not interactive; cannot change its binding or run actions. An invalid expression also disables it |
| `readonly` *(named)* | boolean | `false` | Shows the value but cannot be edited |
| `required` *(named)* | boolean | `false` | Marks the field as required (label asterisk, aria-required) |
| `error` *(named)* | any |  | Error message (reactive validation): shown under the field, sets aria-invalid. Empty/false = valid |
| `helperText` *(named)* | string |  | Helper text under the field |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state on = false
@switch("Ativo", bind=on)
```

### `@form`

Groups fields. Submit (button or Enter) runs `submit` only when the form is not disabled/loading. `valid` gates submission. `reset` adds a reset button.

| Property | Type | Default | Description |
|---|---|---|---|
| `submit` *(named)* | action |  | Action on submit |
| `submitText` *(named)* | string | `"Enviar"` | Submit button label |
| `reset` *(named)* | action |  | Action for the reset button (e.g. [name = "", ok = false]) |
| `resetText` *(named)* | string | `"Limpar"` | Reset button label |
| `valid` *(named)* | boolean | `true` | false blocks submission (an invalid expression also blocks it) |
| `disabled` *(named)* | boolean | `false` | Disables the whole form |
| `loading` *(named)* | boolean | `false` | Shows the submit button as busy and blocks submission |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state n = ""
@form(submit=n = "ok", valid=len(n) > 0) {
  @input("Nome", bind=n)
}
```

## Visualization

### `@chart.bar`

Bar chart. Body lines: `label: value`.

Body: **pairs**

| Property | Type | Default | Description |
|---|---|---|---|
| `title` | string | `""` | Chart title |
| `height` | number | `220` | Height in px |
| `data` *(named)* | array |  | Alternative to the body: list of {label, value} |
| `format` *(named)* | string | `"number"` | Value format: number | currency | percent |
| `aspect` *(named)* | number |  | Width/height ratio (0.2–5); overrides height |
| `color` *(named)* | color |  | Series color |
| `colors` *(named)* | array |  | Palette (list of colors) for series/slices |
| `stroke` *(named)* | number |  | Line/outline width (0.5–12) |
| `grid` *(named)* | boolean | `true` | Show grid lines |
| `axes` *(named)* | boolean | `true` | Show axis labels |
| `legend` *(named)* | boolean |  | Show legend |
| `labels` *(named)* | boolean |  | Show value labels |
| `markers` *(named)* | boolean | `true` | Show point markers |
| `tooltip` *(named)* | boolean | `true` | Hover tooltips |
| `ymin` *(named)* | number |  | Fixed domain minimum |
| `ymax` *(named)* | number |  | Fixed domain maximum |
| `ticks` *(named)* | number |  | Number of grid intervals (2–10) |
| `curve` *(named)* | boolean |  | Smooth line |
| `gradient` *(named)* | boolean |  | Gradient fill under line/bars |
| `radius` *(named)* | number |  | Bar corner radius |
| `xlabel` *(named)* | string |  | X axis title |
| `ylabel` *(named)* | string |  | Y axis title |
| `yscale` *(named)* | linear \| log | `"linear"` | Y scale |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@chart.bar {
  Jan: 12
  Fev: 18
}
```

### `@chart.line`

Line chart. Body lines: `label: value`.

Body: **pairs**

| Property | Type | Default | Description |
|---|---|---|---|
| `title` | string | `""` | Chart title |
| `height` | number | `220` | Height in px |
| `data` *(named)* | array |  | Alternative to the body: list of {label, value} |
| `format` *(named)* | string | `"number"` | Value format: number | currency | percent |
| `aspect` *(named)* | number |  | Width/height ratio (0.2–5); overrides height |
| `color` *(named)* | color |  | Series color |
| `colors` *(named)* | array |  | Palette (list of colors) for series/slices |
| `stroke` *(named)* | number |  | Line/outline width (0.5–12) |
| `grid` *(named)* | boolean | `true` | Show grid lines |
| `axes` *(named)* | boolean | `true` | Show axis labels |
| `legend` *(named)* | boolean |  | Show legend |
| `labels` *(named)* | boolean |  | Show value labels |
| `markers` *(named)* | boolean | `true` | Show point markers |
| `tooltip` *(named)* | boolean | `true` | Hover tooltips |
| `ymin` *(named)* | number |  | Fixed domain minimum |
| `ymax` *(named)* | number |  | Fixed domain maximum |
| `ticks` *(named)* | number |  | Number of grid intervals (2–10) |
| `curve` *(named)* | boolean |  | Smooth line |
| `gradient` *(named)* | boolean |  | Gradient fill under line/bars |
| `radius` *(named)* | number |  | Bar corner radius |
| `xlabel` *(named)* | string |  | X axis title |
| `ylabel` *(named)* | string |  | Y axis title |
| `yscale` *(named)* | linear \| log | `"linear"` | Y scale |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@chart.line {
  Jan: 12
  Fev: 18
  Mar: 9
}
```

### `@chart.donut`

Donut chart. Body lines: `label: value`.

Body: **pairs**

| Property | Type | Default | Description |
|---|---|---|---|
| `title` | string | `""` | Chart title |
| `height` | number | `220` | Height in px |
| `data` *(named)* | array |  | Alternative to the body: list of {label, value} |
| `format` *(named)* | string | `"number"` | Value format: number | currency | percent |
| `aspect` *(named)* | number |  | Width/height ratio (0.2–5); overrides height |
| `color` *(named)* | color |  | Series color |
| `colors` *(named)* | array |  | Palette (list of colors) for series/slices |
| `stroke` *(named)* | number |  | Line/outline width (0.5–12) |
| `grid` *(named)* | boolean | `true` | Show grid lines |
| `axes` *(named)* | boolean | `true` | Show axis labels |
| `legend` *(named)* | boolean |  | Show legend |
| `labels` *(named)* | boolean |  | Show value labels |
| `markers` *(named)* | boolean | `true` | Show point markers |
| `tooltip` *(named)* | boolean | `true` | Hover tooltips |
| `ymin` *(named)* | number |  | Fixed domain minimum |
| `ymax` *(named)* | number |  | Fixed domain maximum |
| `ticks` *(named)* | number |  | Number of grid intervals (2–10) |
| `curve` *(named)* | boolean |  | Smooth line |
| `gradient` *(named)* | boolean |  | Gradient fill under line/bars |
| `radius` *(named)* | number |  | Bar corner radius |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@chart.donut {
  A: 65
  B: 35
}
```

### `@chart.scatter`

Scatter plot. Body lines: `x: y`.

Body: **pairs**

| Property | Type | Default | Description |
|---|---|---|---|
| `title` | string | `""` | Chart title |
| `height` | number | `220` | Height in px |
| `data` *(named)* | array |  | Alternative to the body: list of {label, value} |
| `format` *(named)* | string | `"number"` | Value format: number | currency | percent |
| `aspect` *(named)* | number |  | Width/height ratio (0.2–5); overrides height |
| `color` *(named)* | color |  | Series color |
| `colors` *(named)* | array |  | Palette (list of colors) for series/slices |
| `stroke` *(named)* | number |  | Line/outline width (0.5–12) |
| `grid` *(named)* | boolean | `true` | Show grid lines |
| `axes` *(named)* | boolean | `true` | Show axis labels |
| `legend` *(named)* | boolean |  | Show legend |
| `labels` *(named)* | boolean |  | Show value labels |
| `markers` *(named)* | boolean | `true` | Show point markers |
| `tooltip` *(named)* | boolean | `true` | Hover tooltips |
| `ymin` *(named)* | number |  | Fixed domain minimum |
| `ymax` *(named)* | number |  | Fixed domain maximum |
| `ticks` *(named)* | number |  | Number of grid intervals (2–10) |
| `curve` *(named)* | boolean |  | Smooth line |
| `gradient` *(named)* | boolean |  | Gradient fill under line/bars |
| `radius` *(named)* | number |  | Bar corner radius |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@chart.scatter {
  1: 2
  2: 5
  3: 4
}
```

### `@chart.radar`

Radar chart. Body lines: `axis: value`.

Body: **pairs**

| Property | Type | Default | Description |
|---|---|---|---|
| `title` | string | `""` | Chart title |
| `height` | number | `220` | Height in px |
| `data` *(named)* | array |  | Alternative to the body: list of {label, value} |
| `format` *(named)* | string | `"number"` | Value format: number | currency | percent |
| `aspect` *(named)* | number |  | Width/height ratio (0.2–5); overrides height |
| `color` *(named)* | color |  | Series color |
| `colors` *(named)* | array |  | Palette (list of colors) for series/slices |
| `stroke` *(named)* | number |  | Line/outline width (0.5–12) |
| `grid` *(named)* | boolean | `true` | Show grid lines |
| `axes` *(named)* | boolean | `true` | Show axis labels |
| `legend` *(named)* | boolean |  | Show legend |
| `labels` *(named)* | boolean |  | Show value labels |
| `markers` *(named)* | boolean | `true` | Show point markers |
| `tooltip` *(named)* | boolean | `true` | Hover tooltips |
| `ymin` *(named)* | number |  | Fixed domain minimum |
| `ymax` *(named)* | number |  | Fixed domain maximum |
| `ticks` *(named)* | number |  | Number of grid intervals (2–10) |
| `curve` *(named)* | boolean |  | Smooth line |
| `gradient` *(named)* | boolean |  | Gradient fill under line/bars |
| `radius` *(named)* | number |  | Bar corner radius |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@chart.radar {
  Força: 8
  Agilidade: 6
  Mente: 9
}
```

### `@chart.area`

Area chart. Body lines: `label: value[, value…]`.

Body: **pairs**

| Property | Type | Default | Description |
|---|---|---|---|
| `title` | string | `""` | Chart title |
| `height` | number | `220` | Height in px |
| `data` *(named)* | array |  | Alternative to the body: list of {label, value} |
| `format` *(named)* | string | `"number"` | Value format: number | currency | percent |
| `aspect` *(named)* | number |  | Width/height ratio (0.2–5); overrides height |
| `color` *(named)* | color |  | Series color |
| `colors` *(named)* | array |  | Palette (list of colors) for series/slices |
| `stroke` *(named)* | number |  | Line/outline width (0.5–12) |
| `grid` *(named)* | boolean | `true` | Show grid lines |
| `axes` *(named)* | boolean | `true` | Show axis labels |
| `legend` *(named)* | boolean |  | Show legend |
| `labels` *(named)* | boolean |  | Show value labels |
| `markers` *(named)* | boolean | `true` | Show point markers |
| `tooltip` *(named)* | boolean | `true` | Hover tooltips |
| `ymin` *(named)* | number |  | Fixed domain minimum |
| `ymax` *(named)* | number |  | Fixed domain maximum |
| `ticks` *(named)* | number |  | Number of grid intervals (2–10) |
| `curve` *(named)* | boolean |  | Smooth line |
| `gradient` *(named)* | boolean |  | Gradient fill under line/bars |
| `radius` *(named)* | number |  | Bar corner radius |
| `xlabel` *(named)* | string |  | X axis title |
| `ylabel` *(named)* | string |  | Y axis title |
| `yscale` *(named)* | linear \| log | `"linear"` | Y scale |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@chart.area {
  Jan: 12
  Fev: 18
  Mar: 9
}
```

### `@chart.pie`

Pie chart. Body lines: `label: value`.

Body: **pairs**

| Property | Type | Default | Description |
|---|---|---|---|
| `title` | string | `""` | Chart title |
| `height` | number | `220` | Height in px |
| `data` *(named)* | array |  | Alternative to the body: list of {label, value} |
| `format` *(named)* | string | `"number"` | Value format: number | currency | percent |
| `aspect` *(named)* | number |  | Width/height ratio (0.2–5); overrides height |
| `color` *(named)* | color |  | Series color |
| `colors` *(named)* | array |  | Palette (list of colors) for series/slices |
| `stroke` *(named)* | number |  | Line/outline width (0.5–12) |
| `grid` *(named)* | boolean | `true` | Show grid lines |
| `axes` *(named)* | boolean | `true` | Show axis labels |
| `legend` *(named)* | boolean |  | Show legend |
| `labels` *(named)* | boolean |  | Show value labels |
| `markers` *(named)* | boolean | `true` | Show point markers |
| `tooltip` *(named)* | boolean | `true` | Hover tooltips |
| `ymin` *(named)* | number |  | Fixed domain minimum |
| `ymax` *(named)* | number |  | Fixed domain maximum |
| `ticks` *(named)* | number |  | Number of grid intervals (2–10) |
| `curve` *(named)* | boolean |  | Smooth line |
| `gradient` *(named)* | boolean |  | Gradient fill under line/bars |
| `radius` *(named)* | number |  | Bar corner radius |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@chart.pie {
  A: 60
  B: 40
}
```

### `@chart.gauge`

Gauge (semicircle meter).

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `value` **\*** | number |  | Current value |
| `min` | number | `0` | Minimum |
| `max` | number | `100` | Maximum |
| `label` | string | `""` | Label |
| `format` *(named)* | string | `"number"` | number | currency | percent |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@chart.gauge(72, label="CPU")
```

### `@chart.heatmap`

Heatmap. Body rows: header `| A | B |`, then `row | v1 | v2`.

Body: **rows**

| Property | Type | Default | Description |
|---|---|---|---|
| `title` | string | `""` | Title |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@chart.heatmap {
  Dia | Manhã | Tarde
  Seg | 3 | 8
  Ter | 5 | 2
}
```

## Data

### `@table`

Table. Body rows are `a | b | c` (first row = header), or pass data=[{...}].

Body: **rows**

| Property | Type | Default | Description |
|---|---|---|---|
| `data` *(named)* | array |  | List of objects |
| `striped` *(named)* | boolean | `true` | Zebra rows |
| `hover` *(named)* | boolean | `true` | Highlight the row under the pointer |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@table {
  Nome | Preço
  Mouse | 129
  Teclado | 249
}
```

### `@thead`

Semantic table header group: holds @tr rows. Use inside a @table that is written with components (rich cells).

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@table {
  @thead {
    @tr {
      @th("Customer")
      @th("Status")
    }
  }
  @tbody {
    @tr {
      @td("Ana")
      @td {
        @badge("Paid", color=green)
      }
    }
  }
}
```

### `@tbody`

Semantic table body group: holds @tr rows (also generated by @for).

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@tbody {
  @tr {
    @td("x")
  }
}
```

### `@tfoot`

Semantic table footer group: holds @tr rows.

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@tfoot {
  @tr {
    @td("Total")
  }
}
```

### `@tr`

Table row: holds @th / @td cells. Visual style props are not supported on table parts (put a @box inside a cell instead).

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@tr {
  @td("a")
  @td("b")
}
```

### `@th`

Header cell. Text, or any content in a block (avatar, badge, icon…).

| Property | Type | Default | Description |
|---|---|---|---|
| `text` | string | `""` | Cell text |
| `align` *(named)* | left \| center \| right | `"left"` | Horizontal alignment |
| `colspan` *(named)* | number | `1` | Columns spanned |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@th("Amount", align=right)
```

### `@td`

Data cell. Text, or any content in a block (avatar, badge, button, row…).

| Property | Type | Default | Description |
|---|---|---|---|
| `text` | string | `""` | Cell text |
| `align` *(named)* | left \| center \| right | `"left"` | Horizontal alignment |
| `colspan` *(named)* | number | `1` | Columns spanned |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@td {
  @badge("Paid", color=green)
}
```

### `@metric`

KPI value with optional trend.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` **\*** | string |  | Label |
| `value` **\*** | any |  | Value |
| `trend` *(named)* | string |  | Trend text (+12% / -3%) |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@metric("Receita", "R$ 10", trend="+12%")
```

### `@timeline`

Vertical timeline (body lines `when: what`). With `@animate` / `@parallel` children it is instead a MOTION timeline: it plays those steps in sequence on components of this document found by their `id` (`play` starts/cancels it, `done` runs when finished; needs the `animation` permission, honors reduced motion).

Body: **pairs**

| Property | Type | Default | Description |
|---|---|---|---|
| `name` | string |  | Motion timeline name |
| `play` *(named)* | boolean | `true` | Motion: true plays, false cancels |
| `repeat` *(named)* | number | `1` | Motion: times to play (1–100) |
| `done` *(named)* | action |  | Motion: runs when the whole timeline finished |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@timeline {
  2024: Início
  2025: Lançamento
}
```

### `@tree`

Tree view. Body: indented lines.

Body: **lines**

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@tree {
  src
    index.ts
  README.md
}
```

### `@list`

Bulleted list. Body lines, or items=[...].

Body: **lines**

| Property | Type | Default | Description |
|---|---|---|---|
| `items` *(named)* | array |  | Items |
| `ordered` *(named)* | boolean | `false` | Numbered |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@list {
  Um
  Dois
}
```

### `@listitem`

Rich @list entry: icon, title, description; the block body (badge, button, text…) goes to the trailing side.

| Property | Type | Default | Description |
|---|---|---|---|
| `text` | string | `""` | Title |
| `description` *(named)* | string |  | Secondary text |
| `icon` *(named)* | string |  | Leading icon |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |


## Drawing

### `@canvas`

Vector drawing surface. Omit size to auto-fit content.

| Property | Type | Default | Description |
|---|---|---|---|
| `width` | number |  | Width (px) |
| `height` | number |  | Height (px) |
| `bg` *(named)* | color |  | Background |
| `padding` *(named)* | number | `16` | Padding when auto-fitting |
| `grid` *(named)* | boolean | `false` | Show a grid |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@canvas(200, 100) {
  @rect(10, 10, 80, 40, fill=blue)
}
```

### `@rect`

Rectangle.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `x` | number | `0` | Left |
| `y` | number | `0` | Top |
| `width` | number | `100` | Width |
| `height` | number | `60` | Height |
| `radius` *(named)* | number | `0` | Corner radius |
| `fill` *(named)* | color |  | Fill color or gradient(...) |
| `stroke` *(named)* | color |  | Stroke color |
| `strokeWidth` *(named)* | number | `1` | Stroke width |
| `opacity` *(named)* | number | `1` | Opacity 0..1 |
| `id` *(named)* | string |  | Identifier for connections and relative placement |
| `rotate` *(named)* | number | `0` | Rotation in degrees around the center |
| `dash` *(named)* | any |  | Dashed stroke: true or a list of lengths [dash, gap, …] |
| `cap` *(named)* | butt \| round \| square | `"butt"` | Stroke line cap |
| `join` *(named)* | miter \| round \| bevel | `"miter"` | Stroke line join |
| `miterLimit` *(named)* | number |  | Miter limit 1..20 |
| `shadow` *(named)* | array |  | Limited drop shadow [dx, dy, blur, color] |
| `clip` *(named)* | string |  | Id of a geometry shape that clips this one |
| `mask` *(named)* | string |  | Id of a geometry shape used as (restricted) mask |
| `maskOpacity` *(named)* | number |  | Mask strength 0..1 |
| `animate` *(named)* | none \| fade \| pulse \| spin \| draw | `"none"` | Built-in animation |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |
| `rightOf` *(named)* | string |  | Place to the right of the sibling with this id |
| `leftOf` *(named)* | string |  | Place to the left of sibling id |
| `below` *(named)* | string |  | Place below sibling id |
| `above` *(named)* | string |  | Place above sibling id |
| `gap` *(named)* | number | `24` | Distance for relative placement / stack spacing |
| `align` *(named)* | start \| center \| end | `"center"` | Cross-axis alignment for relative placement |

```
@canvas(100, 100) {
  @rect(10, 10, 50, 50, radius=8)
}
```

### `@circle`

Circle by center and radius.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `cx` | number | `0` | Center x |
| `cy` | number | `0` | Center y |
| `r` | number | `10` | Radius |
| `fill` *(named)* | color |  | Fill color or gradient(...) |
| `stroke` *(named)* | color |  | Stroke color |
| `strokeWidth` *(named)* | number | `1` | Stroke width |
| `opacity` *(named)* | number | `1` | Opacity 0..1 |
| `id` *(named)* | string |  | Identifier for connections and relative placement |
| `rotate` *(named)* | number | `0` | Rotation in degrees around the center |
| `dash` *(named)* | any |  | Dashed stroke: true or a list of lengths [dash, gap, …] |
| `cap` *(named)* | butt \| round \| square | `"butt"` | Stroke line cap |
| `join` *(named)* | miter \| round \| bevel | `"miter"` | Stroke line join |
| `miterLimit` *(named)* | number |  | Miter limit 1..20 |
| `shadow` *(named)* | array |  | Limited drop shadow [dx, dy, blur, color] |
| `clip` *(named)* | string |  | Id of a geometry shape that clips this one |
| `mask` *(named)* | string |  | Id of a geometry shape used as (restricted) mask |
| `maskOpacity` *(named)* | number |  | Mask strength 0..1 |
| `animate` *(named)* | none \| fade \| pulse \| spin \| draw | `"none"` | Built-in animation |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |
| `rightOf` *(named)* | string |  | Place to the right of the sibling with this id |
| `leftOf` *(named)* | string |  | Place to the left of sibling id |
| `below` *(named)* | string |  | Place below sibling id |
| `above` *(named)* | string |  | Place above sibling id |
| `gap` *(named)* | number | `24` | Distance for relative placement / stack spacing |
| `align` *(named)* | start \| center \| end | `"center"` | Cross-axis alignment for relative placement |

```
@canvas(100, 100) {
  @circle(50, 50, 20)
}
```

### `@ellipse`

Ellipse.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `cx` | number | `0` | Center x |
| `cy` | number | `0` | Center y |
| `rx` | number | `20` | Radius x |
| `ry` | number | `10` | Radius y |
| `fill` *(named)* | color |  | Fill color or gradient(...) |
| `stroke` *(named)* | color |  | Stroke color |
| `strokeWidth` *(named)* | number | `1` | Stroke width |
| `opacity` *(named)* | number | `1` | Opacity 0..1 |
| `id` *(named)* | string |  | Identifier for connections and relative placement |
| `rotate` *(named)* | number | `0` | Rotation in degrees around the center |
| `dash` *(named)* | any |  | Dashed stroke: true or a list of lengths [dash, gap, …] |
| `cap` *(named)* | butt \| round \| square | `"butt"` | Stroke line cap |
| `join` *(named)* | miter \| round \| bevel | `"miter"` | Stroke line join |
| `miterLimit` *(named)* | number |  | Miter limit 1..20 |
| `shadow` *(named)* | array |  | Limited drop shadow [dx, dy, blur, color] |
| `clip` *(named)* | string |  | Id of a geometry shape that clips this one |
| `mask` *(named)* | string |  | Id of a geometry shape used as (restricted) mask |
| `maskOpacity` *(named)* | number |  | Mask strength 0..1 |
| `animate` *(named)* | none \| fade \| pulse \| spin \| draw | `"none"` | Built-in animation |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |
| `rightOf` *(named)* | string |  | Place to the right of the sibling with this id |
| `leftOf` *(named)* | string |  | Place to the left of sibling id |
| `below` *(named)* | string |  | Place below sibling id |
| `above` *(named)* | string |  | Place above sibling id |
| `gap` *(named)* | number | `24` | Distance for relative placement / stack spacing |
| `align` *(named)* | start \| center \| end | `"center"` | Cross-axis alignment for relative placement |

```
@canvas(100, 100) {
  @ellipse(50, 50, 30, 15)
}
```

### `@line`

Line, arrow or curve.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `x1` | number | `0` | Start x |
| `y1` | number | `0` | Start y |
| `x2` | number | `0` | End x |
| `y2` | number | `0` | End y |
| `arrow` *(named)* | boolean | `false` | Arrowhead at end |
| `curve` *(named)* | number | `0` | Curvature (0 = straight) |
| `fill` *(named)* | color |  | Fill color or gradient(...) |
| `stroke` *(named)* | color |  | Stroke color |
| `strokeWidth` *(named)* | number | `1` | Stroke width |
| `opacity` *(named)* | number | `1` | Opacity 0..1 |
| `id` *(named)* | string |  | Identifier for connections and relative placement |
| `rotate` *(named)* | number | `0` | Rotation in degrees around the center |
| `dash` *(named)* | any |  | Dashed stroke: true or a list of lengths [dash, gap, …] |
| `cap` *(named)* | butt \| round \| square | `"butt"` | Stroke line cap |
| `join` *(named)* | miter \| round \| bevel | `"miter"` | Stroke line join |
| `miterLimit` *(named)* | number |  | Miter limit 1..20 |
| `shadow` *(named)* | array |  | Limited drop shadow [dx, dy, blur, color] |
| `clip` *(named)* | string |  | Id of a geometry shape that clips this one |
| `mask` *(named)* | string |  | Id of a geometry shape used as (restricted) mask |
| `maskOpacity` *(named)* | number |  | Mask strength 0..1 |
| `animate` *(named)* | none \| fade \| pulse \| spin \| draw | `"none"` | Built-in animation |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |

```
@canvas(100, 100) {
  @line(10, 10, 90, 90, arrow=true)
}
```

### `@polygon`

Polygon from points list [[x,y],...].

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `points` **\*** | array |  | List of [x, y] pairs |
| `fill` *(named)* | color |  | Fill color or gradient(...) |
| `stroke` *(named)* | color |  | Stroke color |
| `strokeWidth` *(named)* | number | `1` | Stroke width |
| `opacity` *(named)* | number | `1` | Opacity 0..1 |
| `id` *(named)* | string |  | Identifier for connections and relative placement |
| `rotate` *(named)* | number | `0` | Rotation in degrees around the center |
| `dash` *(named)* | any |  | Dashed stroke: true or a list of lengths [dash, gap, …] |
| `cap` *(named)* | butt \| round \| square | `"butt"` | Stroke line cap |
| `join` *(named)* | miter \| round \| bevel | `"miter"` | Stroke line join |
| `miterLimit` *(named)* | number |  | Miter limit 1..20 |
| `shadow` *(named)* | array |  | Limited drop shadow [dx, dy, blur, color] |
| `clip` *(named)* | string |  | Id of a geometry shape that clips this one |
| `mask` *(named)* | string |  | Id of a geometry shape used as (restricted) mask |
| `maskOpacity` *(named)* | number |  | Mask strength 0..1 |
| `animate` *(named)* | none \| fade \| pulse \| spin \| draw | `"none"` | Built-in animation |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |
| `rightOf` *(named)* | string |  | Place to the right of the sibling with this id |
| `leftOf` *(named)* | string |  | Place to the left of sibling id |
| `below` *(named)* | string |  | Place below sibling id |
| `above` *(named)* | string |  | Place above sibling id |
| `gap` *(named)* | number | `24` | Distance for relative placement / stack spacing |
| `align` *(named)* | start \| center \| end | `"center"` | Cross-axis alignment for relative placement |

```
@canvas(100, 100) {
  @polygon([[50,10],[90,90],[10,90]], fill=orange)
}
```

### `@star`

Star (points, inner radius).

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `cx` | number | `0` | Center x |
| `cy` | number | `0` | Center y |
| `r` | number | `20` | Radius |
| `rotation` | number | `0` | Rotation (deg) |
| `points` | number | `5` | Number of points |
| `inner` | number |  | Inner radius |
| `fill` *(named)* | color |  | Fill color or gradient(...) |
| `stroke` *(named)* | color |  | Stroke color |
| `strokeWidth` *(named)* | number | `1` | Stroke width |
| `opacity` *(named)* | number | `1` | Opacity 0..1 |
| `id` *(named)* | string |  | Identifier for connections and relative placement |
| `rotate` *(named)* | number | `0` | Rotation in degrees around the center |
| `dash` *(named)* | any |  | Dashed stroke: true or a list of lengths [dash, gap, …] |
| `cap` *(named)* | butt \| round \| square | `"butt"` | Stroke line cap |
| `join` *(named)* | miter \| round \| bevel | `"miter"` | Stroke line join |
| `miterLimit` *(named)* | number |  | Miter limit 1..20 |
| `shadow` *(named)* | array |  | Limited drop shadow [dx, dy, blur, color] |
| `clip` *(named)* | string |  | Id of a geometry shape that clips this one |
| `mask` *(named)* | string |  | Id of a geometry shape used as (restricted) mask |
| `maskOpacity` *(named)* | number |  | Mask strength 0..1 |
| `animate` *(named)* | none \| fade \| pulse \| spin \| draw | `"none"` | Built-in animation |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |
| `rightOf` *(named)* | string |  | Place to the right of the sibling with this id |
| `leftOf` *(named)* | string |  | Place to the left of sibling id |
| `below` *(named)* | string |  | Place below sibling id |
| `above` *(named)* | string |  | Place above sibling id |
| `gap` *(named)* | number | `24` | Distance for relative placement / stack spacing |
| `align` *(named)* | start \| center \| end | `"center"` | Cross-axis alignment for relative placement |

```
@canvas(100, 100) {
  @star(50, 50, 30, fill=orange)
}
```

### `@ngon`

Regular polygon.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `cx` | number | `0` | Center x |
| `cy` | number | `0` | Center y |
| `r` | number | `20` | Radius |
| `rotation` | number | `0` | Rotation (deg) |
| `sides` | number | `6` | Number of sides |
| `fill` *(named)* | color |  | Fill color or gradient(...) |
| `stroke` *(named)* | color |  | Stroke color |
| `strokeWidth` *(named)* | number | `1` | Stroke width |
| `opacity` *(named)* | number | `1` | Opacity 0..1 |
| `id` *(named)* | string |  | Identifier for connections and relative placement |
| `rotate` *(named)* | number | `0` | Rotation in degrees around the center |
| `dash` *(named)* | any |  | Dashed stroke: true or a list of lengths [dash, gap, …] |
| `cap` *(named)* | butt \| round \| square | `"butt"` | Stroke line cap |
| `join` *(named)* | miter \| round \| bevel | `"miter"` | Stroke line join |
| `miterLimit` *(named)* | number |  | Miter limit 1..20 |
| `shadow` *(named)* | array |  | Limited drop shadow [dx, dy, blur, color] |
| `clip` *(named)* | string |  | Id of a geometry shape that clips this one |
| `mask` *(named)* | string |  | Id of a geometry shape used as (restricted) mask |
| `maskOpacity` *(named)* | number |  | Mask strength 0..1 |
| `animate` *(named)* | none \| fade \| pulse \| spin \| draw | `"none"` | Built-in animation |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |
| `rightOf` *(named)* | string |  | Place to the right of the sibling with this id |
| `leftOf` *(named)* | string |  | Place to the left of sibling id |
| `below` *(named)* | string |  | Place below sibling id |
| `above` *(named)* | string |  | Place above sibling id |
| `gap` *(named)* | number | `24` | Distance for relative placement / stack spacing |
| `align` *(named)* | start \| center \| end | `"center"` | Cross-axis alignment for relative placement |

```
@canvas(100, 100) {
  @ngon(50, 50, 30, fill=orange)
}
```

### `@triangle`

Equilateral triangle.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `cx` | number | `0` | Center x |
| `cy` | number | `0` | Center y |
| `r` | number | `20` | Radius |
| `rotation` | number | `0` | Rotation (deg) |
| `fill` *(named)* | color |  | Fill color or gradient(...) |
| `stroke` *(named)* | color |  | Stroke color |
| `strokeWidth` *(named)* | number | `1` | Stroke width |
| `opacity` *(named)* | number | `1` | Opacity 0..1 |
| `id` *(named)* | string |  | Identifier for connections and relative placement |
| `rotate` *(named)* | number | `0` | Rotation in degrees around the center |
| `dash` *(named)* | any |  | Dashed stroke: true or a list of lengths [dash, gap, …] |
| `cap` *(named)* | butt \| round \| square | `"butt"` | Stroke line cap |
| `join` *(named)* | miter \| round \| bevel | `"miter"` | Stroke line join |
| `miterLimit` *(named)* | number |  | Miter limit 1..20 |
| `shadow` *(named)* | array |  | Limited drop shadow [dx, dy, blur, color] |
| `clip` *(named)* | string |  | Id of a geometry shape that clips this one |
| `mask` *(named)* | string |  | Id of a geometry shape used as (restricted) mask |
| `maskOpacity` *(named)* | number |  | Mask strength 0..1 |
| `animate` *(named)* | none \| fade \| pulse \| spin \| draw | `"none"` | Built-in animation |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |
| `rightOf` *(named)* | string |  | Place to the right of the sibling with this id |
| `leftOf` *(named)* | string |  | Place to the left of sibling id |
| `below` *(named)* | string |  | Place below sibling id |
| `above` *(named)* | string |  | Place above sibling id |
| `gap` *(named)* | number | `24` | Distance for relative placement / stack spacing |
| `align` *(named)* | start \| center \| end | `"center"` | Cross-axis alignment for relative placement |

```
@canvas(100, 100) {
  @triangle(50, 50, 30, fill=orange)
}
```

### `@diamond`

Diamond (rotated square).

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `cx` | number | `0` | Center x |
| `cy` | number | `0` | Center y |
| `r` | number | `20` | Radius |
| `rotation` | number | `0` | Rotation (deg) |
| `fill` *(named)* | color |  | Fill color or gradient(...) |
| `stroke` *(named)* | color |  | Stroke color |
| `strokeWidth` *(named)* | number | `1` | Stroke width |
| `opacity` *(named)* | number | `1` | Opacity 0..1 |
| `id` *(named)* | string |  | Identifier for connections and relative placement |
| `rotate` *(named)* | number | `0` | Rotation in degrees around the center |
| `dash` *(named)* | any |  | Dashed stroke: true or a list of lengths [dash, gap, …] |
| `cap` *(named)* | butt \| round \| square | `"butt"` | Stroke line cap |
| `join` *(named)* | miter \| round \| bevel | `"miter"` | Stroke line join |
| `miterLimit` *(named)* | number |  | Miter limit 1..20 |
| `shadow` *(named)* | array |  | Limited drop shadow [dx, dy, blur, color] |
| `clip` *(named)* | string |  | Id of a geometry shape that clips this one |
| `mask` *(named)* | string |  | Id of a geometry shape used as (restricted) mask |
| `maskOpacity` *(named)* | number |  | Mask strength 0..1 |
| `animate` *(named)* | none \| fade \| pulse \| spin \| draw | `"none"` | Built-in animation |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |
| `rightOf` *(named)* | string |  | Place to the right of the sibling with this id |
| `leftOf` *(named)* | string |  | Place to the left of sibling id |
| `below` *(named)* | string |  | Place below sibling id |
| `above` *(named)* | string |  | Place above sibling id |
| `gap` *(named)* | number | `24` | Distance for relative placement / stack spacing |
| `align` *(named)* | start \| center \| end | `"center"` | Cross-axis alignment for relative placement |

```
@canvas(100, 100) {
  @diamond(50, 50, 30, fill=orange)
}
```

### `@arc`

Circular arc (stroke).

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `cx` | number | `0` | Center x |
| `cy` | number | `0` | Center y |
| `r` | number | `20` | Radius |
| `start` | number | `0` | Start angle (deg, 0 = up) |
| `sweep` | number | `90` | Sweep (deg, ±360) |
| `fill` *(named)* | color |  | Fill color or gradient(...) |
| `stroke` *(named)* | color |  | Stroke color |
| `strokeWidth` *(named)* | number | `1` | Stroke width |
| `opacity` *(named)* | number | `1` | Opacity 0..1 |
| `id` *(named)* | string |  | Identifier for connections and relative placement |
| `rotate` *(named)* | number | `0` | Rotation in degrees around the center |
| `dash` *(named)* | any |  | Dashed stroke: true or a list of lengths [dash, gap, …] |
| `cap` *(named)* | butt \| round \| square | `"butt"` | Stroke line cap |
| `join` *(named)* | miter \| round \| bevel | `"miter"` | Stroke line join |
| `miterLimit` *(named)* | number |  | Miter limit 1..20 |
| `shadow` *(named)* | array |  | Limited drop shadow [dx, dy, blur, color] |
| `clip` *(named)* | string |  | Id of a geometry shape that clips this one |
| `mask` *(named)* | string |  | Id of a geometry shape used as (restricted) mask |
| `maskOpacity` *(named)* | number |  | Mask strength 0..1 |
| `animate` *(named)* | none \| fade \| pulse \| spin \| draw | `"none"` | Built-in animation |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |
| `rightOf` *(named)* | string |  | Place to the right of the sibling with this id |
| `leftOf` *(named)* | string |  | Place to the left of sibling id |
| `below` *(named)* | string |  | Place below sibling id |
| `above` *(named)* | string |  | Place above sibling id |
| `gap` *(named)* | number | `24` | Distance for relative placement / stack spacing |
| `align` *(named)* | start \| center \| end | `"center"` | Cross-axis alignment for relative placement |

```
@canvas(100, 100) {
  @arc(50, 50, 30, sweep=120, fill=teal)
}
```

### `@sector`

Pie sector.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `cx` | number | `0` | Center x |
| `cy` | number | `0` | Center y |
| `r` | number | `20` | Radius |
| `start` | number | `0` | Start angle (deg, 0 = up) |
| `sweep` | number | `90` | Sweep (deg, ±360) |
| `fill` *(named)* | color |  | Fill color or gradient(...) |
| `stroke` *(named)* | color |  | Stroke color |
| `strokeWidth` *(named)* | number | `1` | Stroke width |
| `opacity` *(named)* | number | `1` | Opacity 0..1 |
| `id` *(named)* | string |  | Identifier for connections and relative placement |
| `rotate` *(named)* | number | `0` | Rotation in degrees around the center |
| `dash` *(named)* | any |  | Dashed stroke: true or a list of lengths [dash, gap, …] |
| `cap` *(named)* | butt \| round \| square | `"butt"` | Stroke line cap |
| `join` *(named)* | miter \| round \| bevel | `"miter"` | Stroke line join |
| `miterLimit` *(named)* | number |  | Miter limit 1..20 |
| `shadow` *(named)* | array |  | Limited drop shadow [dx, dy, blur, color] |
| `clip` *(named)* | string |  | Id of a geometry shape that clips this one |
| `mask` *(named)* | string |  | Id of a geometry shape used as (restricted) mask |
| `maskOpacity` *(named)* | number |  | Mask strength 0..1 |
| `animate` *(named)* | none \| fade \| pulse \| spin \| draw | `"none"` | Built-in animation |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |
| `rightOf` *(named)* | string |  | Place to the right of the sibling with this id |
| `leftOf` *(named)* | string |  | Place to the left of sibling id |
| `below` *(named)* | string |  | Place below sibling id |
| `above` *(named)* | string |  | Place above sibling id |
| `gap` *(named)* | number | `24` | Distance for relative placement / stack spacing |
| `align` *(named)* | start \| center \| end | `"center"` | Cross-axis alignment for relative placement |

```
@canvas(100, 100) {
  @sector(50, 50, 30, sweep=120, fill=teal)
}
```

### `@ring`

Ring segment.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `cx` | number | `0` | Center x |
| `cy` | number | `0` | Center y |
| `r` | number | `20` | Radius |
| `start` | number | `0` | Start angle (deg, 0 = up) |
| `sweep` | number | `90` | Sweep (deg, ±360) |
| `inner` | number |  | Inner radius |
| `fill` *(named)* | color |  | Fill color or gradient(...) |
| `stroke` *(named)* | color |  | Stroke color |
| `strokeWidth` *(named)* | number | `1` | Stroke width |
| `opacity` *(named)* | number | `1` | Opacity 0..1 |
| `id` *(named)* | string |  | Identifier for connections and relative placement |
| `rotate` *(named)* | number | `0` | Rotation in degrees around the center |
| `dash` *(named)* | any |  | Dashed stroke: true or a list of lengths [dash, gap, …] |
| `cap` *(named)* | butt \| round \| square | `"butt"` | Stroke line cap |
| `join` *(named)* | miter \| round \| bevel | `"miter"` | Stroke line join |
| `miterLimit` *(named)* | number |  | Miter limit 1..20 |
| `shadow` *(named)* | array |  | Limited drop shadow [dx, dy, blur, color] |
| `clip` *(named)* | string |  | Id of a geometry shape that clips this one |
| `mask` *(named)* | string |  | Id of a geometry shape used as (restricted) mask |
| `maskOpacity` *(named)* | number |  | Mask strength 0..1 |
| `animate` *(named)* | none \| fade \| pulse \| spin \| draw | `"none"` | Built-in animation |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |
| `rightOf` *(named)* | string |  | Place to the right of the sibling with this id |
| `leftOf` *(named)* | string |  | Place to the left of sibling id |
| `below` *(named)* | string |  | Place below sibling id |
| `above` *(named)* | string |  | Place above sibling id |
| `gap` *(named)* | number | `24` | Distance for relative placement / stack spacing |
| `align` *(named)* | start \| center \| end | `"center"` | Cross-axis alignment for relative placement |

```
@canvas(100, 100) {
  @ring(50, 50, 30, sweep=120, fill=teal)
}
```

### `@arrow`

Arrow from (x1,y1) to (x2,y2).

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `x1` | number | `0` | Start x |
| `y1` | number | `0` | Start y |
| `x2` | number | `50` | End x |
| `y2` | number | `0` | End y |
| `width` | number | `6` | Shaft width |
| `fill` *(named)* | color |  | Fill color or gradient(...) |
| `stroke` *(named)* | color |  | Stroke color |
| `strokeWidth` *(named)* | number | `1` | Stroke width |
| `opacity` *(named)* | number | `1` | Opacity 0..1 |
| `id` *(named)* | string |  | Identifier for connections and relative placement |
| `rotate` *(named)* | number | `0` | Rotation in degrees around the center |
| `dash` *(named)* | any |  | Dashed stroke: true or a list of lengths [dash, gap, …] |
| `cap` *(named)* | butt \| round \| square | `"butt"` | Stroke line cap |
| `join` *(named)* | miter \| round \| bevel | `"miter"` | Stroke line join |
| `miterLimit` *(named)* | number |  | Miter limit 1..20 |
| `shadow` *(named)* | array |  | Limited drop shadow [dx, dy, blur, color] |
| `clip` *(named)* | string |  | Id of a geometry shape that clips this one |
| `mask` *(named)* | string |  | Id of a geometry shape used as (restricted) mask |
| `maskOpacity` *(named)* | number |  | Mask strength 0..1 |
| `animate` *(named)* | none \| fade \| pulse \| spin \| draw | `"none"` | Built-in animation |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |
| `rightOf` *(named)* | string |  | Place to the right of the sibling with this id |
| `leftOf` *(named)* | string |  | Place to the left of sibling id |
| `below` *(named)* | string |  | Place below sibling id |
| `above` *(named)* | string |  | Place above sibling id |
| `gap` *(named)* | number | `24` | Distance for relative placement / stack spacing |
| `align` *(named)* | start \| center \| end | `"center"` | Cross-axis alignment for relative placement |

```
@canvas(100, 100) {
  @arrow(10, 50, 90, 50, fill=red)
}
```

### `@path`

SVG-style path data (M L C Q A Z).

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `d` **\*** | string |  | Path data |
| `fill` *(named)* | color |  | Fill color or gradient(...) |
| `stroke` *(named)* | color |  | Stroke color |
| `strokeWidth` *(named)* | number | `1` | Stroke width |
| `opacity` *(named)* | number | `1` | Opacity 0..1 |
| `id` *(named)* | string |  | Identifier for connections and relative placement |
| `rotate` *(named)* | number | `0` | Rotation in degrees around the center |
| `dash` *(named)* | any |  | Dashed stroke: true or a list of lengths [dash, gap, …] |
| `cap` *(named)* | butt \| round \| square | `"butt"` | Stroke line cap |
| `join` *(named)* | miter \| round \| bevel | `"miter"` | Stroke line join |
| `miterLimit` *(named)* | number |  | Miter limit 1..20 |
| `shadow` *(named)* | array |  | Limited drop shadow [dx, dy, blur, color] |
| `clip` *(named)* | string |  | Id of a geometry shape that clips this one |
| `mask` *(named)* | string |  | Id of a geometry shape used as (restricted) mask |
| `maskOpacity` *(named)* | number |  | Mask strength 0..1 |
| `animate` *(named)* | none \| fade \| pulse \| spin \| draw | `"none"` | Built-in animation |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |

```
@canvas(100, 100) {
  @path("M10 80 Q50 10 90 80", stroke=red)
}
```

### `@text`

Text in @canvas (centered on x,y by default).

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `x` | number | `0` | x |
| `y` | number | `0` | y |
| `text` **\*** | string |  | Content |
| `color` *(named)* | color |  | Text color |
| `size` *(named)* | number | `14` | Font size |
| `anchor` *(named)* | start \| middle \| end | `"middle"` | Horizontal anchor |
| `bold` *(named)* | boolean | `false` | Bold |
| `id` *(named)* | string |  | Identifier |
| `rotate` *(named)* | number | `0` | Rotation |
| `opacity` *(named)* | number | `1` | Opacity |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |
| `rightOf` *(named)* | string |  | Place to the right of the sibling with this id |
| `leftOf` *(named)* | string |  | Place to the left of sibling id |
| `below` *(named)* | string |  | Place below sibling id |
| `above` *(named)* | string |  | Place above sibling id |
| `gap` *(named)* | number | `24` | Distance for relative placement / stack spacing |
| `align` *(named)* | start \| center \| end | `"center"` | Cross-axis alignment for relative placement |

```
@canvas(100, 50) {
  @text(50, 25, "Olá")
}
```

### `@icon`

Built-in icon (user, database, server, cloud, check, x, star, heart, home, mail, settings, bolt, globe, lock, search, file, chart, arrow).

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `x` | number | `0` | x (center) |
| `y` | number | `0` | y (center) |
| `name` **\*** | string |  | Icon name |
| `size` | number | `24` | Size |
| `color` *(named)* | color |  | Color |
| `id` *(named)* | string |  | Identifier |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |
| `rightOf` *(named)* | string |  | Place to the right of the sibling with this id |
| `leftOf` *(named)* | string |  | Place to the left of sibling id |
| `below` *(named)* | string |  | Place below sibling id |
| `above` *(named)* | string |  | Place above sibling id |
| `gap` *(named)* | number | `24` | Distance for relative placement / stack spacing |
| `align` *(named)* | start \| center \| end | `"center"` | Cross-axis alignment for relative placement |

```
@canvas(60, 60) {
  @icon(30, 30, "star", 32)
}
```

### `@node`

Labeled box for diagrams; auto-sizes to its label.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` **\*** | string |  | Label |
| `x` | number |  | Left (omit for relative/auto layout) |
| `y` | number |  | Top |
| `width` | number |  | Width (auto) |
| `height` | number |  | Height (auto) |
| `shape` *(named)* | rect \| pill \| circle \| diamond | `"rect"` | Shape |
| `color` *(named)* | color |  | Text color |
| `radius` *(named)* | number | `8` | Corner radius |
| `fill` *(named)* | color |  | Fill color or gradient(...) |
| `stroke` *(named)* | color |  | Stroke color |
| `strokeWidth` *(named)* | number | `1` | Stroke width |
| `opacity` *(named)* | number | `1` | Opacity 0..1 |
| `id` *(named)* | string |  | Identifier for connections and relative placement |
| `rotate` *(named)* | number | `0` | Rotation in degrees around the center |
| `dash` *(named)* | any |  | Dashed stroke: true or a list of lengths [dash, gap, …] |
| `cap` *(named)* | butt \| round \| square | `"butt"` | Stroke line cap |
| `join` *(named)* | miter \| round \| bevel | `"miter"` | Stroke line join |
| `miterLimit` *(named)* | number |  | Miter limit 1..20 |
| `shadow` *(named)* | array |  | Limited drop shadow [dx, dy, blur, color] |
| `clip` *(named)* | string |  | Id of a geometry shape that clips this one |
| `mask` *(named)* | string |  | Id of a geometry shape used as (restricted) mask |
| `maskOpacity` *(named)* | number |  | Mask strength 0..1 |
| `animate` *(named)* | none \| fade \| pulse \| spin \| draw | `"none"` | Built-in animation |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |
| `rightOf` *(named)* | string |  | Place to the right of the sibling with this id |
| `leftOf` *(named)* | string |  | Place to the left of sibling id |
| `below` *(named)* | string |  | Place below sibling id |
| `above` *(named)* | string |  | Place above sibling id |
| `gap` *(named)* | number | `24` | Distance for relative placement / stack spacing |
| `align` *(named)* | start \| center \| end | `"center"` | Cross-axis alignment for relative placement |

```
@canvas {
  @node("A", id=a)
  @node("B", id=b, rightOf=a)
  @connect(a, b)
}
```

### `@connect`

Connector between two element ids (anchors chosen automatically).

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `from` **\*** | string |  | Source id |
| `to` **\*** | string |  | Target id |
| `arrow` | boolean | `true` | Arrowhead |
| `curve` *(named)* | boolean | `false` | Curved connector |
| `label` *(named)* | string |  | Label on the middle of the connector |
| `stroke` *(named)* | color |  | Color |
| `strokeWidth` *(named)* | number | `2` | Width |
| `dash` *(named)* | boolean |  | Dashed |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@canvas {
  @node("A", id=a)
  @node("B", id=b, below=a)
  @connect(a, b, label="ok")
}
```

### `@group`

Group with transform; children use local coordinates.

| Property | Type | Default | Description |
|---|---|---|---|
| `x` | number | `0` | Translate x |
| `y` | number | `0` | Translate y |
| `rotate` *(named)* | number | `0` | Rotate (deg) |
| `scale` *(named)* | number | `1` | Scale |
| `origin` *(named)* | array |  | Pivot [x, y] for rotate/scale (default: content center) |
| `opacity` *(named)* | number | `1` | Opacity |
| `id` *(named)* | string |  | Identifier |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |
| `rightOf` *(named)* | string |  | Place to the right of the sibling with this id |
| `leftOf` *(named)* | string |  | Place to the left of sibling id |
| `below` *(named)* | string |  | Place below sibling id |
| `above` *(named)* | string |  | Place above sibling id |
| `gap` *(named)* | number | `24` | Distance for relative placement / stack spacing |
| `align` *(named)* | start \| center \| end | `"center"` | Cross-axis alignment for relative placement |

```
@canvas(100, 100) {
  @group(20, 20, rotate=15) {
    @rect(0, 0, 40, 40)
  }
}
```

### `@flow`

Auto-layout container: places children in a row or column.

| Property | Type | Default | Description |
|---|---|---|---|
| `x` | number | `0` | Left |
| `y` | number | `0` | Top |
| `direction` *(named)* | row \| column | `"row"` | Direction |
| `gap` *(named)* | number | `40` | Gap |
| `align` *(named)* | start \| center \| end | `"center"` | Cross-axis alignment |
| `id` *(named)* | string |  | Identifier |
| `click` *(named)* | action |  | Runs when the shape is clicked (e.g. selected = "a") |
| `transition` *(named)* | number |  | Seconds of CSS transition when reactive props change |
| `z` *(named)* | number | `0` | Layer (higher = on top) |
| `rightOf` *(named)* | string |  | Place to the right of the sibling with this id |
| `leftOf` *(named)* | string |  | Place to the left of sibling id |
| `below` *(named)* | string |  | Place below sibling id |
| `above` *(named)* | string |  | Place above sibling id |

```
@canvas {
  @flow(direction=row) {
    @node("A", id=a)
    @node("B", id=b)
  }
  @connect(a, b)
}
```

## Feedback

### `@alert.info`

info message box.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `text` **\*** | string |  | Message |
| `title` | string | `""` | Title |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@alert.info("Mensagem")
```

### `@alert.success`

success message box.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `text` **\*** | string |  | Message |
| `title` | string | `""` | Title |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@alert.success("Mensagem")
```

### `@alert.warning`

warning message box.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `text` **\*** | string |  | Message |
| `title` | string | `""` | Title |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@alert.warning("Mensagem")
```

### `@alert.error`

error message box.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `text` **\*** | string |  | Message |
| `title` | string | `""` | Title |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@alert.error("Mensagem")
```

### `@progress`

Progress bar.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `value` **\*** | number |  | Current value |
| `max` | number | `100` | Maximum |
| `label` | string | `""` | Label |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@progress(40)
```

### `@tooltip`

Shows text when hovering the children.

| Property | Type | Default | Description |
|---|---|---|---|
| `text` **\*** | string |  | Tooltip text |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@tooltip("Dica") {
  @badge("Passe o mouse")
}
```

### `@skeleton`

Loading placeholder.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `lines` | number | `3` | Lines |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@skeleton(3)
```

### `@spinner`

Loading indicator.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `size` | number | `20` | Size in px |
| `label` | string | `""` | Accessible label |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@spinner
```

### `@empty`

Empty state.

| Property | Type | Default | Description |
|---|---|---|---|
| `title` | string | `"Nada por aqui"` | Title |
| `text` | string | `""` | Description |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@empty("Sem dados")
```

## Multimedia

### `@video`

Video player.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `src` **\*** | url |  | Source URL |
| `controls` | boolean | `true` | Show controls |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@video("/demo.mp4")
```

### `@audio`

Audio player.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `src` **\*** | url |  | Source URL |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@audio("/som.mp3")
```

### `@image`

Image from https://, attachment://, asset:// or data: (resolved by the host under its policy).

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `src` **\*** | url |  | Source reference |
| `alt` | string | `""` | Alternative text |
| `width` *(named)* | number |  | Max width in px |
| `height` *(named)* | number |  | Height in px |
| `ratio` *(named)* | string |  | Aspect ratio, e.g. 16/9 |
| `fit` *(named)* | cover \| contain \| fill | `"cover"` | Framing |
| `caption` *(named)* | string | `""` | Caption |
| `lazy` *(named)* | boolean | `true` | Load on demand |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@image("/logo.png", "Logo", ratio="16/9")
```

### `@gallery`

Grid of images (children @image, or images=[urls]).

| Property | Type | Default | Description |
|---|---|---|---|
| `images` *(named)* | array |  | List of references |
| `cols` | number | `3` | Columns |
| `gap` | number | `2` | Gap (1 = 4px) |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@gallery {
  @image("/a.png", "A")
  @image("/b.png", "B")
}
```

### `@image.group`

Alias of @gallery.

| Property | Type | Default | Description |
|---|---|---|---|
| `images` *(named)* | array |  | List of references |
| `cols` | number | `3` | Columns |
| `gap` | number | `2` | Gap (1 = 4px) |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@image.group(cols=2) {
  @image("/a.png", "A")
}
```

## Buttons

### `@buttongroup`

Groups buttons. With `options`, it is a single-choice group bound to `bind`; without, it just lays out child @button actions side by side.

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Accessible group label |
| `bind` *(named)* | bind |  | State variable receiving the chosen option value |
| `options` *(named)* | array | `[]` | List of options: strings, numbers or { label, value, icon?, disabled? } objects. The bound value is the option value. |
| `change` *(named)* | action |  | Runs after the choice changes |
| `variant` *(named)* | primary \| secondary \| ghost \| danger \| outline | `"secondary"` | Style |
| `color` *(named)* | color |  | Accent color or semantic token |
| `size` *(named)* | sm \| md \| lg | `"md"` | Size |
| `vertical` *(named)* | boolean | `false` | Stack vertically |
| `disabled` *(named)* | boolean | `false` | Disables the group |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state range = "6m"
@buttongroup(bind=range, options=["3m", "6m", "12m"])
```

### `@segmented`

Segmented control: exclusive choice bound to state.

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Field label |
| `bind` *(named)* | bind |  | Reactive @state variable to bind |
| `change` *(named)* | action |  | Runs after the value changes |
| `options` *(named)* | array | `[]` | List of options: strings, numbers or { label, value, icon?, disabled? } objects. The bound value is the option value. |
| `color` *(named)* | color |  | Accent color or semantic token |
| `size` *(named)* | sm \| md \| lg | `"md"` | Size |
| `block` *(named)* | boolean | `false` | Full width |
| `disabled` *(named)* | boolean | `false` | Not interactive; cannot change its binding or run actions. An invalid expression also disables it |
| `readonly` *(named)* | boolean | `false` | Shows the value but cannot be edited |
| `error` *(named)* | any |  | Error message (reactive validation): shown under the field, sets aria-invalid. Empty/false = valid |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state view = "list"
@segmented(bind=view, options=["list", "grid"])
```

### `@toggle`

Toggle button: pressed/unpressed, bound to a boolean.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `text` | string | `""` | Label |
| `bind` *(named)* | bind |  | State variable (true/false) |
| `icon` *(named)* | string |  | Icon name |
| `variant` *(named)* | primary \| secondary \| ghost \| danger \| outline | `"secondary"` | Style |
| `color` *(named)* | color |  | Accent color or semantic token |
| `size` *(named)* | sm \| md \| lg | `"md"` | Size |
| `change` *(named)* | action |  | Runs after toggling |
| `disabled` *(named)* | boolean | `false` | Not interactive. An invalid expression also disables it |
| `loading` *(named)* | boolean | `false` | Busy: spinner, blocks interaction |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state fav = false
@toggle("Favorito", icon="star", bind=fav)
```

### `@iconbutton`

Compact button with only an icon. Label it with `label` or `tooltip` (accessible name).

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `icon` **\*** | string |  | Icon name (see @glyph) |
| `click` *(named)* | action |  | Action |
| `label` *(named)* | string |  | Accessible name |
| `variant` *(named)* | primary \| secondary \| ghost \| danger \| outline | `"secondary"` | Style |
| `color` *(named)* | color |  | Accent color or semantic token |
| `size` *(named)* | sm \| md \| lg | `"md"` | Size |
| `pressed` *(named)* | boolean |  | Toggle state |
| `disabled` *(named)* | boolean | `false` | Not interactive. An invalid expression also disables it |
| `loading` *(named)* | boolean | `false` | Busy: spinner, blocks interaction |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state n = 5
@iconbutton("trash", click=n = 0, label="Limpar", color=danger)
```

### `@dropdown`

Button that opens a menu of actions. Children: @item(text, click=…) entries and @divider. Arrow keys / Home / End / Esc / Enter work; choosing an item closes the menu.

| Property | Type | Default | Description |
|---|---|---|---|
| `text` | string | `""` | Label |
| `icon` *(named)* | string |  | Icon |
| `variant` *(named)* | primary \| secondary \| ghost \| danger \| outline | `"secondary"` | Style |
| `color` *(named)* | color |  | Accent color or semantic token |
| `size` *(named)* | sm \| md \| lg | `"md"` | Size |
| `align` *(named)* | left \| right | `"left"` | Menu alignment |
| `disabled` *(named)* | boolean | `false` | Not interactive. An invalid expression also disables it |
| `loading` *(named)* | boolean | `false` | Busy: spinner, blocks interaction |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state mode = "view"
@dropdown("Ações") {
  @item("Editar", click=mode = "edit")
  @item("Excluir", click=mode = "delete", color=danger)
}
```

### `@split`

Split button: the main action plus a caret that opens secondary actions. Children: @item(text, click=…) entries and @divider. Arrow keys / Home / End / Esc / Enter work; choosing an item closes the menu.

| Property | Type | Default | Description |
|---|---|---|---|
| `text` | string | `""` | Label |
| `click` *(named)* | action |  | Main action |
| `icon` *(named)* | string |  | Icon |
| `variant` *(named)* | primary \| secondary \| ghost \| danger \| outline | `"secondary"` | Style |
| `color` *(named)* | color |  | Accent color or semantic token |
| `size` *(named)* | sm \| md \| lg | `"md"` | Size |
| `align` *(named)* | left \| right | `"right"` | Menu alignment |
| `disabled` *(named)* | boolean | `false` | Not interactive. An invalid expression also disables it |
| `loading` *(named)* | boolean | `false` | Busy: spinner, blocks interaction |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state n = 0
@split("Salvar", click=n++) {
  @item("Salvar e fechar", click=n += 10)
}
```

### `@item`

Entry of @dropdown / @split.

| Property | Type | Default | Description |
|---|---|---|---|
| `text` | string | `""` | Label (or give a block body for rich content: icon + text + badge…; no interactive controls inside) |
| `click` *(named)* | action |  | Action |
| `icon` *(named)* | string |  | Icon |
| `color` *(named)* | color |  | Tone (e.g. danger) |
| `disabled` *(named)* | boolean | `false` | Not selectable |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state n = 0
@dropdown("Menu") {
  @item("Um", click=n++)
}
```

## Controls

### `@combobox`

Searchable single choice: type to filter the options, pick with mouse or keyboard.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Field label |
| `bind` *(named)* | bind |  | Reactive @state variable to bind |
| `change` *(named)* | action |  | Runs after the value changes |
| `options` *(named)* | array | `[]` | List of options: strings, numbers or { label, value, icon?, disabled? } objects. The bound value is the option value. |
| `placeholder` *(named)* | string | `""` | Placeholder |
| `emptyText` *(named)* | string | `""` | Shown when nothing matches |
| `disabled` *(named)* | boolean | `false` | Not interactive; cannot change its binding or run actions. An invalid expression also disables it |
| `readonly` *(named)* | boolean | `false` | Shows the value but cannot be edited |
| `required` *(named)* | boolean | `false` | Marks the field as required (label asterisk, aria-required) |
| `error` *(named)* | any |  | Error message (reactive validation): shown under the field, sets aria-invalid. Empty/false = valid |
| `helperText` *(named)* | string |  | Helper text under the field |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state c = null
@combobox("País", bind=c, options=["Brasil", "Chile", "Peru"])
```

### `@multiselect`

Searchable multiple choice bound to a list; selected values show as removable chips.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Field label |
| `bind` *(named)* | bind |  | Reactive @state variable to bind |
| `change` *(named)* | action |  | Runs after the value changes |
| `options` *(named)* | array | `[]` | List of options: strings, numbers or { label, value, icon?, disabled? } objects. The bound value is the option value. |
| `placeholder` *(named)* | string | `""` | Placeholder |
| `max` *(named)* | number |  | Maximum selections |
| `emptyText` *(named)* | string | `""` | Shown when nothing matches |
| `disabled` *(named)* | boolean | `false` | Not interactive; cannot change its binding or run actions. An invalid expression also disables it |
| `readonly` *(named)* | boolean | `false` | Shows the value but cannot be edited |
| `required` *(named)* | boolean | `false` | Marks the field as required (label asterisk, aria-required) |
| `error` *(named)* | any |  | Error message (reactive validation): shown under the field, sets aria-invalid. Empty/false = valid |
| `helperText` *(named)* | string |  | Helper text under the field |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state tags = ["a"]
@multiselect("Tags", bind=tags, options=["a", "b", "c"])
```

### `@checkboxgroup`

Group of checkboxes bound to a list of the checked option values.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Field label |
| `bind` *(named)* | bind |  | Reactive @state variable to bind |
| `change` *(named)* | action |  | Runs after the value changes |
| `options` *(named)* | array | `[]` | List of options: strings, numbers or { label, value, icon?, disabled? } objects. The bound value is the option value. |
| `inline` *(named)* | boolean | `false` | Lay out in a row |
| `disabled` *(named)* | boolean | `false` | Not interactive; cannot change its binding or run actions. An invalid expression also disables it |
| `readonly` *(named)* | boolean | `false` | Shows the value but cannot be edited |
| `required` *(named)* | boolean | `false` | Marks the field as required (label asterisk, aria-required) |
| `error` *(named)* | any |  | Error message (reactive validation): shown under the field, sets aria-invalid. Empty/false = valid |
| `helperText` *(named)* | string |  | Helper text under the field |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state sel = ["a"]
@checkboxgroup("Itens", bind=sel, options=["a", "b", "c"])
```

### `@rangeslider`

Two-handle slider bound to [min, max].

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Field label |
| `bind` *(named)* | bind |  | Reactive @state variable to bind |
| `change` *(named)* | action |  | Runs after the value changes |
| `min` *(named)* | number | `0` | Minimum |
| `max` *(named)* | number | `100` | Maximum |
| `step` *(named)* | number | `1` | Step |
| `disabled` *(named)* | boolean | `false` | Not interactive; cannot change its binding or run actions. An invalid expression also disables it |
| `readonly` *(named)* | boolean | `false` | Shows the value but cannot be edited |
| `required` *(named)* | boolean | `false` | Marks the field as required (label asterisk, aria-required) |
| `error` *(named)* | any |  | Error message (reactive validation): shown under the field, sets aria-invalid. Empty/false = valid |
| `helperText` *(named)* | string |  | Helper text under the field |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state r = [20, 80]
@rangeslider("Preço", bind=r, min=0, max=100)
```

### `@rating`

Interactive star rating bound to a number (0 = none).

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Field label |
| `bind` *(named)* | bind |  | Reactive @state variable to bind |
| `change` *(named)* | action |  | Runs after the value changes |
| `max` *(named)* | number | `5` | Stars |
| `clearable` *(named)* | boolean | `true` | Clicking the current value clears it |
| `disabled` *(named)* | boolean | `false` | Not interactive; cannot change its binding or run actions. An invalid expression also disables it |
| `readonly` *(named)* | boolean | `false` | Shows the value but cannot be edited |
| `required` *(named)* | boolean | `false` | Marks the field as required (label asterisk, aria-required) |
| `error` *(named)* | any |  | Error message (reactive validation): shown under the field, sets aria-invalid. Empty/false = valid |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state stars = 3
@rating("Nota", bind=stars)
```

### `@counter`

Number with − / + buttons.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Field label |
| `bind` *(named)* | bind |  | Reactive @state variable to bind |
| `change` *(named)* | action |  | Runs after the value changes |
| `min` *(named)* | number |  | Minimum |
| `max` *(named)* | number |  | Maximum |
| `step` *(named)* | number | `1` | Step |
| `disabled` *(named)* | boolean | `false` | Not interactive; cannot change its binding or run actions. An invalid expression also disables it |
| `readonly` *(named)* | boolean | `false` | Shows the value but cannot be edited |
| `required` *(named)* | boolean | `false` | Marks the field as required (label asterisk, aria-required) |
| `error` *(named)* | any |  | Error message (reactive validation): shown under the field, sets aria-invalid. Empty/false = valid |
| `helperText` *(named)* | string |  | Helper text under the field |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state qty = 1
@counter("Qtd", bind=qty, min=0, max=9)
```

### `@number`

Numeric input with stepper.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Field label |
| `bind` *(named)* | bind |  | Reactive @state variable to bind |
| `change` *(named)* | action |  | Runs after the value changes |
| `min` *(named)* | number |  | Minimum |
| `max` *(named)* | number |  | Maximum |
| `step` *(named)* | number | `1` | Step |
| `disabled` *(named)* | boolean | `false` | Not interactive; cannot change its binding or run actions. An invalid expression also disables it |
| `readonly` *(named)* | boolean | `false` | Shows the value but cannot be edited |
| `required` *(named)* | boolean | `false` | Marks the field as required (label asterisk, aria-required) |
| `error` *(named)* | any |  | Error message (reactive validation): shown under the field, sets aria-invalid. Empty/false = valid |
| `helperText` *(named)* | string |  | Helper text under the field |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state q = 2
@number("Qtd", bind=q, min=0)
```

### `@colorpicker`

Color picker bound to a hex string.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Field label |
| `bind` *(named)* | bind |  | Reactive @state variable to bind |
| `change` *(named)* | action |  | Runs after the value changes |
| `disabled` *(named)* | boolean | `false` | Not interactive; cannot change its binding or run actions. An invalid expression also disables it |
| `readonly` *(named)* | boolean | `false` | Shows the value but cannot be edited |
| `required` *(named)* | boolean | `false` | Marks the field as required (label asterisk, aria-required) |
| `error` *(named)* | any |  | Error message (reactive validation): shown under the field, sets aria-invalid. Empty/false = valid |
| `helperText` *(named)* | string |  | Helper text under the field |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state c = "#6366f1"
@colorpicker("Cor", bind=c)
```

### `@datepicker`

Date picker bound to an ISO date (YYYY-MM-DD).

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `label` | string | `""` | Field label |
| `bind` *(named)* | bind |  | Reactive @state variable to bind |
| `change` *(named)* | action |  | Runs after the value changes |
| `min` *(named)* | string |  | Min date |
| `max` *(named)* | string |  | Max date |
| `disabled` *(named)* | boolean | `false` | Not interactive; cannot change its binding or run actions. An invalid expression also disables it |
| `readonly` *(named)* | boolean | `false` | Shows the value but cannot be edited |
| `required` *(named)* | boolean | `false` | Marks the field as required (label asterisk, aria-required) |
| `error` *(named)* | any |  | Error message (reactive validation): shown under the field, sets aria-invalid. Empty/false = valid |
| `helperText` *(named)* | string |  | Helper text under the field |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state d = "2025-01-31"
@datepicker("Data", bind=d)
```

## Theme

### `@theme`

Design tokens. Top level = whole document; nested = that component subtree. Body lines are `token: value` (values may be expressions/state).

Body: **sheet**

| Property | Type | Default | Description |
|---|---|---|---|
| `name` | string |  | Theme name. Omitted = the document's base theme. `light` / `dark` also apply their tokens to that color scheme only. Any name can be selected with @useTheme(name) or @scope(theme=name). |
| `scheme` *(named)* | light \| dark |  | Applies the tokens only to this color scheme (omit = both) |
| `mode` *(named)* | light \| dark \| auto \| inherit |  | Color scheme. auto = follow the system; inherit = follow the host app. |
| `palette` *(named)* | indigo \| ocean \| forest \| sunset \| rose \| mono |  | Preset chart/accent palette. |
| `primary` *(named)* | color |  | Accent / brand color (buttons, focus, first chart series). |
| `secondary` *(named)* | color |  | Second accent (second chart series). |
| `background` *(named)* | color |  | Document background. |
| `surface` *(named)* | color |  | Cards and panels. |
| `text` *(named)* | color |  | Main text color. |
| `muted` *(named)* | color |  | Secondary text color. |
| `border` *(named)* | color |  | Borders and dividers. |
| `success` *(named)* | color |  | Positive feedback color. |
| `warning` *(named)* | color |  | Warning color. |
| `danger` *(named)* | color |  | Error / destructive color. |
| `info` *(named)* | color |  | Informational color. |
| `radius` *(named)* | number |  | Corner radius in px. |
| `density` *(named)* | compact \| comfortable \| spacious |  | Spacing scale: compact | comfortable | spacious. |
| `spacing` *(named)* | number |  | Base spacing unit in px (default 4). |
| `font` *(named)* | string |  | Font family name (e.g. Inter). |
| `fontSize` *(named)* | number |  | Base font size in px. |
| `shadow` *(named)* | none \| sm \| md \| lg |  | Elevation of cards. |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@theme {
  primary: #6366f1
  radius: 12
  density: comfortable
}
@theme dark {
  background: #09090b
}
```

## Security

### `@permissions`

Declares what this document would like to use (request only, never a grant): one permission per line, optionally `name: value, value` (event names / URL origins) and ` -- reason`. The host decides; unknown names are ignored. Renders nothing.

Body: **lines**

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@permissions {
  state.write
  events.external: "chat.send" -- sends your message
  resources.external: "https://cdn.example.com"
}
```

### `@events`

Document-level events (not a visual component): lifecycle (mount, unmount, suspend, resume), permissions (granted, revoked) and keyboard (keyDown/keyUp, only while the document has focus). Actions can read `event`.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `mount` *(named)* | action |  | Runs on mount |
| `unmount` *(named)* | action |  | Runs on unmount |
| `suspend` *(named)* | action |  | Runs on suspend |
| `resume` *(named)* | action |  | Runs on resume |
| `granted` *(named)* | action |  | Runs on granted |
| `revoked` *(named)* | action |  | Runs on revoked |
| `keyDown` *(named)* | action |  | Runs on keyDown |
| `keyUp` *(named)* | action |  | Runs on keyUp |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state n = 0
@events(keyDown=n++, resume=n = 0)
```

## Motion

### `@animation`

Defines a named keyframe animation (top level). Use it with `animate=name` on any component. Duration 16–60000 ms, repeat = number (1–1000) or infinite, at most 20 keyframes with typed values only (opacity, scale, rotate, dx, dy, bg, border, w, h). Needs the `animation` permission; infinite loops can be refused by the host; honors reduced motion.

| Property | Type | Default | Description |
|---|---|---|---|
| `name` **\*** | string |  | Animation name |
| `duration` *(named)* | number | `1000` | Milliseconds |
| `repeat` *(named)* | string | `"1"` | Number of iterations or infinite |
| `easing` *(named)* | linear \| ease \| ease-in \| ease-out \| ease-in-out | `"ease"` | Easing |
| `direction` *(named)* | normal \| reverse \| alternate \| alternate-reverse | `"normal"` | Direction |
| `delay` *(named)* | number | `0` | Milliseconds before it starts |
| `fill` *(named)* | none \| forwards \| backwards \| both | `"none"` | Style kept before/after |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@animation(pulse, duration=1200, repeat=infinite, direction=alternate) {
  @keyframe(0%, opacity=1, scale=1)
  @keyframe(100%, opacity=0.6, scale=1.08)
}
@card(animate=pulse) {
  hello
}
```

### `@keyframe`

One step of an @animation: the offset (0–100, `50%` is accepted) and the values at that point.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `offset` **\*** | number |  | Percent 0–100 |
| `opacity` *(named)* | number |  | 0–1 |
| `scale` *(named)* | number |  | 0–4 |
| `rotate` *(named)* | number |  | Degrees |
| `dx` *(named)* | number |  | Horizontal offset px |
| `dy` *(named)* | number |  | Vertical offset px |
| `bg` *(named)* | color |  | Background |
| `border` *(named)* | color |  | Border color |
| `w` *(named)* | number |  | Width px |
| `h` *(named)* | number |  | Height px |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@keyframe(50%, opacity=0.5)
```

### `@parallel`

Steps of a @timeline that start together.

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@parallel {
  @animate("a", opacity=[0, 1])
  @animate("b", opacity=[0, 1])
}
```

### `@animate`

A step of a @timeline: animates the component with this `id` from → to. Values are [from, to] pairs.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `target` **\*** | string |  | Component id |
| `opacity` *(named)* | array |  | [from, to] 0–1 |
| `scale` *(named)* | array |  | [from, to] |
| `rotate` *(named)* | array |  | [from, to] degrees |
| `dx` *(named)* | array |  | [from, to] px |
| `dy` *(named)* | array |  | [from, to] px |
| `duration` *(named)* | number | `300` | Milliseconds |
| `delay` *(named)* | number | `0` | Milliseconds after the previous step ended (or the group start) |
| `easing` *(named)* | linear \| ease \| ease-in \| ease-out \| ease-in-out | `"ease"` | Easing |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@animate("title", opacity=[0, 1], duration=300)
```

## Time

### `@timer`

Scheduled events from the host's shared scheduler (never the document's own clock). `fps` (1–60, default 30) repeats `tick`; `after` (ms) runs `timeout` once. `event.delta` is in SECONDS since the previous tick (capped at 0.25; lost ticks are never replayed). Needs the `timer` permission; stops when suspended, locked, revoked or destroyed. `enabled` starts/stops it.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `fps` *(named)* | number | `30` | Ticks per second (1–60) |
| `after` *(named)* | number |  | One-shot delay in ms (replaces fps/tick) |
| `tick` *(named)* | action |  | Runs every tick; reads event.delta (seconds) and event.time (ms since start) |
| `timeout` *(named)* | action |  | Runs once when `after` elapses |
| `enabled` *(named)* | boolean | `true` | false stops the timer |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state angle = 0
@timer(fps=30, tick=angle += 90 * event.delta)
angle={{ angle }}
```

## Navigation

### `@carousel`

Slides through ANY children (cards, charts, forms, images…).

| Property | Type | Default | Description |
|---|---|---|---|
| `bind` *(named)* | bind |  | State variable holding the slide index |
| `height` *(named)* | number |  | Min height in px |
| `dots` *(named)* | boolean | `true` | Show dots |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@carousel {
  @card("A") {
    Um
  }
  @card("B") {
    Dois
  }
}
```

### `@stepper`

Multi-step flow; children must be @step.

| Property | Type | Default | Description |
|---|---|---|---|
| `bind` *(named)* | bind |  | State variable holding the step index |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@stepper {
  @step("Dados") {
    Passo 1
  }
  @step("Revisão") {
    Passo 2
  }
}
```

### `@step`

A step inside @stepper.

| Property | Type | Default | Description |
|---|---|---|---|
| `title` **\*** | string |  | Step title |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@stepper {
  @step("A") {
    ok
  }
}
```

### `@pagination`

Page selector.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `total` **\*** | number |  | Total items |
| `pageSize` | number | `10` | Items per page |
| `bind` *(named)* | bind |  | State variable holding the page (1-based) |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state page = 1
@pagination(95, 10, bind=page)
```

### `@page`

A named page of this document (top level). Only the page selected by @outlet is rendered; its parameters are typed values passed by the outlet.

| Property | Type | Default | Description |
|---|---|---|---|
| `name` **\*** | string |  | Page name |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@page(settings) {
  # Configurações
}
```

### `@outlet`

Renders the @page whose name equals `page` (reactive). Navigation is internal to the document: it never touches the host URL, history or router. Back/forward history is not built in: keep it in @state (a list of visited pages) if you need it.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `page` **\*** | string |  | Current page name |
| `fallback` *(named)* | string |  | Page to show when `page` does not exist |
| `home` *(named)* | string |  | Default page: shown when neither `page` nor `fallback` names an existing @page (chain: page, fallback, home) |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state current = "home"
@page(home) {
  Início
}
@outlet(page=current)
```

## Overlay

### `@drawer`

Side panel. Uncontrolled: opened by its trigger. Controlled: `bind=open`. A child @trigger replaces the trigger button with any content.

| Property | Type | Default | Description |
|---|---|---|---|
| `title` **\*** | string |  | Title |
| `trigger` *(named)* | string |  | Trigger label (uncontrolled default: "Abrir") |
| `bind` *(named)* | bind |  | State variable (true/false) controlling visibility |
| `change` *(named)* | action |  | Runs when it opens or closes |
| `side` *(named)* | left \| right | `"right"` | Side |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@drawer("Filtros") {
  Conteúdo
}
```

### `@trigger`

Child of @modal, @drawer or @popover: any content that opens it (icons, avatars, buttons…).

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@popover {
  @trigger {
    @glyph("settings")
  }
  Detalhes
}
```

### `@popover`

Small floating panel next to its trigger. Controlled with `bind=open`, or a child @trigger for custom trigger content.

| Property | Type | Default | Description |
|---|---|---|---|
| `trigger` *(named)* | string |  | Trigger label (default: "Mais") |
| `bind` *(named)* | bind |  | State variable (true/false) controlling visibility |
| `change` *(named)* | action |  | Runs when it opens or closes |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@popover("Info") {
  Detalhes
}
```

## Logic

### `@emit`

Child of a @button/@form: sends a structured event to the host when the user triggers it. Args: name, payload, into (state variable that tracks pending/success/error).

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `name` **\*** | string |  | Event name, e.g. budget.submit |
| `payload` | any |  | Data sent with the event |
| `into` *(named)* | string |  | State variable receiving {status, data, error} |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state q = 2
@button("Enviar") {
  @emit("budget.submit", { quantity: q })
}
```

## Style

### `@style`

Named, reusable style. Body: `property: value` lines (typed style properties only, values may be expressions over @state) and visual-state blocks (`@hover`, `@pressed`…). Use it with `style=name`. Inside a @theme it styles that component or names a style of that theme.

Body: **sheet**

| Property | Type | Default | Description |
|---|---|---|---|
| `name` **\*** | string |  | Style name, or a component name inside @theme (`@style(button)`) |
| `extends` *(named)* | string |  | Other style(s) to start from (space separated) |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@style(action) {
  bg: primary
  fg: white
  rounded: 12
  pad: [2, 4]
  @hover {
    opacity: 0.85
  }
}
@button("Ok", style=action)
```

### `@variant`

A variant of a component: `@variant(button.neon)` then `@button("Go", variant="neon")`. Same body as @style.

Body: **sheet**

| Property | Type | Default | Description |
|---|---|---|---|
| `name` **\*** | string |  | component.variant |
| `extends` *(named)* | string |  | Other style(s) to start from |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@variant(button.neon) {
  bg: none
  fg: "#22d3ee"
  border: "#22d3ee"
  shadow: glow
}
@button("Iniciar", variant="neon")
```

### `@useTheme`

Selects which named @theme of this document is active (reactive: it may be an expression over @state). Tokens and component styles of the active theme apply on top of the base theme.

Body: **none**

| Property | Type | Default | Description |
|---|---|---|---|
| `name` **\*** | string |  | Theme name |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@state mode = "dark"
@theme(dark) {
  background: "#111827"
}
@theme(light) {
  background: "#ffffff"
}
@useTheme(mode)
```

### `@scope`

Applies a named theme (and/or design tokens) only to its children. A document cannot affect anything outside its own view.

| Property | Type | Default | Description |
|---|---|---|---|
| `theme` *(named)* | string |  | Named @theme of this document to activate for the subtree |
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@scope(theme="dark") {
  @card {
    Escuro
  }
}
```

### `@hover`

Visual state block inside @style / @variant / @style of a @theme. Pointer over the component.

Body: **sheet**

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@style(x)
  bg: surface
  @hover
    opacity: 0.8
```

### `@focus`

Visual state block inside @style / @variant / @style of a @theme. Focus is inside the component.

Body: **sheet**

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@style(x)
  bg: surface
  @focus
    opacity: 0.8
```

### `@focusVisible`

Visual state block inside @style / @variant / @style of a @theme. Keyboard focus (the mandatory focus indicator is never removed).

Body: **sheet**

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@style(x)
  bg: surface
  @focusVisible
    opacity: 0.8
```

### `@active`

Visual state block inside @style / @variant / @style of a @theme. Current item (current page, current step).

Body: **sheet**

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@style(x)
  bg: surface
  @active
    opacity: 0.8
```

### `@selected`

Visual state block inside @style / @variant / @style of a @theme. Selected item (tab, list row, chip).

Body: **sheet**

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@style(x)
  bg: surface
  @selected
    opacity: 0.8
```

### `@checked`

Visual state block inside @style / @variant / @style of a @theme. Checked checkbox / switch / radio.

Body: **sheet**

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@style(x)
  bg: surface
  @checked
    opacity: 0.8
```

### `@expanded`

Visual state block inside @style / @variant / @style of a @theme. Open accordion, menu or drawer.

Body: **sheet**

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@style(x)
  bg: surface
  @expanded
    opacity: 0.8
```

### `@pressed`

Visual state block inside @style / @variant / @style of a @theme. Pointer or key held down (or a toggle that is on).

Body: **sheet**

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@style(x)
  bg: surface
  @pressed
    opacity: 0.8
```

### `@invalid`

Visual state block inside @style / @variant / @style of a @theme. Failed validation.

Body: **sheet**

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@style(x)
  bg: surface
  @invalid
    opacity: 0.8
```

### `@dragging`

Visual state block inside @style / @variant / @style of a @theme. Being dragged.

Body: **sheet**

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@style(x)
  bg: surface
  @dragging
    opacity: 0.8
```

### `@loading`

Visual state block inside @style / @variant / @style of a @theme. Busy.

Body: **sheet**

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@style(x)
  bg: surface
  @loading
    opacity: 0.8
```

### `@readonly`

Visual state block inside @style / @variant / @style of a @theme. Shown but not editable.

Body: **sheet**

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@style(x)
  bg: surface
  @readonly
    opacity: 0.8
```

### `@disabled`

Visual state block inside @style / @variant / @style of a @theme. Not interactive. A style cannot make a disabled component look or act enabled.

Body: **sheet**

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@style(x)
  bg: surface
  @disabled
    opacity: 0.8
```

### `@locked`

Visual state block inside @style / @variant / @style of a @theme. The document is locked by the host (Interaction Lock).

Body: **sheet**

| Property | Type | Default | Description |
|---|---|---|---|
| `id` *(named)* | string |  | Stable identifier (patches, anchors, canvas references) |

```
@style(x)
  bg: surface
  @locked
    opacity: 0.8
```
