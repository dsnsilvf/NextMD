- Page shell: `@shell(height=640) { @header { … } @sidebar(w=220) { … } @main { … } @footer { … } }` — header/footer span the shell; sidebar and main sit side by side.
- Fixed header/footer with ONE scrolling list: `@column(h=full) { @box(h=48) { … } @scrollarea(grow=1) { … } @box(h=56) { … } }`.
- Centre vertically: parent `grow=1` + `justify=center`. Centre a child with `maxw=`: `mx=auto`. Panes as tall as the surface: `@row(grow=1, items=stretch, gap=0, wrap=false)`.
- Hide on narrow surfaces: `md.visible=false`. Theme breakpoints: `breakpoint.tablet: 800` in `@theme`, then `tablet.cols=2`.
- Per-side borders: `border="#ccc", bw=0, bb=1`. Position: `pos=sticky, top=0`.
```mdx2
@grid(cols=3, md.cols=2, sm.cols=1, gap=4) {
  @card("A") {
    One
  }
  @card("B") {
    Two
  }
  @card("C") {
    Three
  }
}
```
