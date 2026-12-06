- `@theme(name) { token: value … }` tokens: primary background surface text muted border radius font fontSize density mode. Declarations ONE PER LINE. Theme names are one word. Activate with `@useTheme("name")` (page background included).
- Reusable looks: nested `@style(panel) { bg: "#fff" ⏎ rounded: 12 }` then `style=panel`; variants `@variant(button.danger) { … }`; states as nested `@hover { … }` or props `hover.bg="#0f0"`.
- Dark mode: `mode=dark` in `@theme`, or let the host choose. Break out of the default look entirely by overriding tokens and styles — nothing is locked.
```mdx2
@theme(brand) {
  primary: "#0ea5e9"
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
