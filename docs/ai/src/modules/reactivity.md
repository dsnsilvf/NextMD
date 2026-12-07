- `@state x = v` (top level) · `@computed y = expr` · read with `{{ x }}` in Markdown or as an expression in args. Actions: `click=n++`, `n = expr`, several in a list: `[a++, b = false]`.
- Host events: `click=emit("name", {data}, "intoVar")` or a child `@emit(...)`; the target var holds `{status: idle|pending|success|error}`.
- Incremental updates to a running document: give components `id="x"`, then `@patch("x", prop=v)`.
- `@if cond { @badge("a") } @else { @badge("b") }`; `@for i, x in list key=x.id { @badge(x.name) }`.
```mdx2
@state n = 0
@computed double = n * 2
@button("Add", click=n++)
Count {{ n }} → {{ double }}
```
