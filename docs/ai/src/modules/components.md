- Tabs: `@tabs(bind=tab) { @tab("One") { … } @tab("Two") { … } }`. Accordion: `@accordion("Title") { … }`. Modal/drawer/popover open with `bind=open` (a `@state open = false`) and close by setting it back.
- Compose labels with a block: `@badge { @glyph("check") Ok }`, `@button(click=save) { @glyph("save") Save }`.
- Never nest buttons, links or inputs inside each other.
```mdx2
@state open = false
@button("Details", click=open = true)
@modal("Details", bind=open) {
  Body text.
  @button("Close", click=open = false)
}
```
