- Operators: `+ - * / % ** == != < > && || ?? ?:`; access `a.b`, `a[i]`. No lambdas, no methods on values, no JavaScript; only the built-ins listed in `docs/functions.md`.
- Namespaces: `format.currency(n, "USD")`, `format.number`, `format.percent`, `math.*`, `str.slice/includes/lower/upper/len`, `list.where/search/sortBy/find/some/every/count/groupBy/countBy/sumBy/pairs/update/removeBy/toggle` (fields are NAME strings: `list.where(rows, "done", true)`), `len sum avg min max round range gradient`. `list.search(rows, query, ["name"])`: the text to look for is the 2nd argument, optional field names are 3rd (`list.search(rows, "name", q)` is wrong). `format.currency/number/percent` default to the pt-BR locale (`US$ 1.234,50`); pass a locale for English: `format.currency(n, "USD", "en-US")`.
- String args are not interpolated: `"Total: " + n`, or use `{{ n }}` in Markdown lines.
```mdx2
@state items = [{n: "a", qty: 2}, {n: "b", qty: 5}]
Total {{ list.sumBy(items, "qty") }} · {{ str.upper("ok") }}
```
