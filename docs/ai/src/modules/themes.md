- A `@theme(name)` block holds `token: value` lines; tokens: primary background surface text muted border radius font fontSize density mode. Declarations ONE PER LINE. Theme names are one word. Use `background` for the page background token (`bg` is for style blocks and component props, not theme tokens). `font` takes ONE family name, without commas or quotes (e.g. `font: Georgia`, `sans`, `serif`, `mono`, `system`). Activate with `@useTheme("name")` (page background included).
- Reusable looks: a nested `@style(panel)` block holding `bg: "#fff"` and `rounded: 12` on separate lines (see the example below), then `style=panel` (quote `style="panel"` if a variable or parameter shares the name; naming a style block after a built-in component such as `sidebar` styles that component automatically instead of creating a `style=` name); variants as `@variant(button.danger)` blocks; states as nested `@hover` blocks or props `hover.bg="#0f0"`.
- Dark mode: `mode=dark` in `@theme`, or let the host choose. Break out of the default look entirely by overriding tokens and styles — nothing is locked.
```mdx2
@theme(brand) {
  primary: "#0ea5e9"
  font: Georgia
  @style(panel) {
    bg: "#f1f5f9"
    rounded: 12
  }
}
@useTheme("brand")
@card(style=panel) {
  Themed
}
```
