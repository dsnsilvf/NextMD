- Every control: `label` first (positional), `bind=stateVar` (required to be editable), `change=` action, `disabled readonly required error helperText`. Errors are expressions: `error=len(name) < 2 ? "Too short" : ""`.
- `@form(submit=…, valid=expr, submitText="Save")` blocks submit while `valid` is false.
- Choices: `options=["a","b"]` (list of strings or `{label, value}`); multi-value controls (`@multiselect`, `@checkboxgroup`) bind to a list state.
- A placeholder-only input: `@input("", placeholder="Search…", bind=q)`.
```mdx2
@state name = ""
@state plan = "Free"
@form(submit=name = "", valid=len(name) > 1, submitText="Save") {
  @input("Name", bind=name, required=true, error=len(name) == 1 ? "Too short" : "")
  @select("Plan", bind=plan, options=["Free", "Pro"])
}
```
