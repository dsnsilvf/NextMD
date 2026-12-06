- Inside `@canvas(width, height)` shapes use `fill stroke strokeWidth opacity rotate` — NOT `bg border w h color` (those are for layout components). `@polygon([[10,10],[50,10],[30,40]])` takes a LIST, not an SVG "x,y x,y" string. `@icon(x, y, "name", size)` and `@text(x, y, "…")` position by CENTER/anchor.
- Relative placement: `rightOf= leftOf= below= above= gap=`. Animation: `@animation(name, duration=) { @keyframe(offset, scale=, dx=) }`.
```mdx2
@canvas(120, 80) {
  @rect(10, 10, 100, 60, fill="#eef2ff", stroke="#4f46e5", radius=8)
  @circle(60, 40, 14, fill="#4f46e5")
}
```
