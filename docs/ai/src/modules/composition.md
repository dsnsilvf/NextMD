- Define once, call directly: `@component Stat(label, value, trend = "") { @card(pad=5) { @text(label) @heading(value, level=2) @slot(footer) { @text(trend) } } }` then `@Stat(label="Revenue", value="$24k", trend="+12%")`. Parameter kinds: plain, `n: number = 1`, `v: binding` (writable ref for actions like `click=v++` and nested user components; native `bind=` on inputs requires a top-level state variable, so pass bound controls via a slot), `act: action`.
- Named slots: `@slot(footer)` in the definition, `@fill(footer) { @badge("a") }` in the call. Scoped: `@slot(row, item=x)` + `@fill(row, as=d)`; the fill body goes on its own lines:
```mdx2
@component List2(items) {
  @for x in items key=x {
    @slot(row, item=x)
  }
}
@List2(["a", "b"]) {
  @fill(row, as=d) {
    {{ d.item }}
  }
}
```
- Calling components repeatedly in data-driven UI: `@for r in rows key=r.id { @Stat(r.label, r.value) }`.
- `@use` / `@module` import from other modules (host-provided); they are NOT how you call a component declared in the same document.
```mdx2
@component Stat(label, value, trend = "") {
  @card(pad=5) {
    @column(gap=1) {
      @caption(label)
      @heading(value, level=2)
      @caption(trend)
    }
  }
}
@Stat(label="Revenue", value="$24,580", trend="+12%")
```
