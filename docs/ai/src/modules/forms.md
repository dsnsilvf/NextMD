- Every control: `label` first (positional), `bind=stateVar` (required to be editable), `change=` action, `disabled readonly required error helperText`. Errors are expressions: `error=len(name) < 2 ? "Too short" : ""`.
- `@form(submit=n++, valid=ok, submitText="Save")` blocks submit (button and Enter) while `valid` is false, and while `disabled` or `loading`. The submit/reset buttons exist only when `submit`/`reset` is set; `submitText`/`resetText` default to Portuguese ("Enviar"/"Limpar"), so always set them. `reset=[a = "", b = false]` runs on the reset button (it restores state; it is not a browser reset). A plain `@button` inside a form just runs its own `click` and never submits; do not nest `@form` (a nested one is a group with its own submit; Enter and its buttons run only the innermost form).
- `required=true` is only a mark (asterisk, aria-required): it never blocks submission. Validate with `valid=len(name) > 1 && str.includes(email, "@")` and show the reason with `error=`. `disabled=true` on the form disables every field and button inside.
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
