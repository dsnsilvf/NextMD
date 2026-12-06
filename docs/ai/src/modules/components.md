- Tabs: `@tabs(bind=tab) { @tab("One") @tab("Two") }`. Accordion: `@accordion("Title")` with its content as a block. Modal/drawer/popover open with `bind=open` (a `@state open = false`) and close by setting it back.
- Compose labels with a block (children on their own lines, never `@badge { … Ok }` on one line):
```mdx2
@state n = 0
@badge {
  @glyph("check")
  Ok
}
@button(click=n++) {
  @glyph("save")
  Save
}
```
- Never nest buttons, links or inputs inside each other.
```mdx2
@state open = false
@button("Details", click=open = true)
@modal("Details", bind=open) {
  Body text.
  @button("Close", click=open = false)
}
```
