- Operators: `+ - * / % ** == != < > && || ?? ?:`; access `a.b`, `a[i]`. No lambdas, no methods on values, no JavaScript; only the built-ins listed in `docs/functions.md`.
- Namespaces: `format.currency(n, "USD")`, `format.number`, `format.percent`, `math.*`, `str.slice/includes/lower/upper/len`, `list.where/search/sortBy/find/some/every/count/groupBy/countBy/sumBy/pairs/update/removeBy/toggle` (fields are NAME strings: `list.where(rows, "done", true)`), `len sum avg min max round range gradient`.
- String args are not interpolated: `"Total: " + n`, or use `{{ n }}` in Markdown lines.
```mdx2
@state items = [{n: "a", qty: 2}, {n: "b", qty: 5}]
Total {{ list.sumBy(items, "qty") }} · {{ str.upper("ok") }}
```
