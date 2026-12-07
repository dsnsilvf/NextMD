# NextMD Language Specification — v0.1 (draft, with Phase 2 extensions in §8–§16 and Phase 2.2 in §17–§27)

File extension: `.mdx2` · Encoding: UTF-8 · Line endings: `\n` or `\r\n`.

A NextMD document is a **CommonMark document extended with directives**. Anything that is not a directive or a comment is
Markdown and is handed to a CommonMark renderer unchanged (after `{{ }}` interpolation).

## 1. Lexical structure

The complete, normative description of the structural grammar is `docs/language/grammar.md`; this section is its summary.

* **Block**: hierarchy is expressed ONLY by explicit braces: `@name(args) { … }`. Indentation has no structural meaning (two spaces per level is the formatter's layout).
* **Directive**: `@` immediately followed by a letter or `_`, at the start of a line or after a completed component on the same line (compact form, `@row { @glyph("x") @caption("y") }`). To start a prose line with a literal `@`, write `\@`.
* **Closing brace**: a `}` that is the first non-blank character of a line, or follows a completed component on the same line, closes the innermost open block. To start a prose line with a literal `}`, write `\}`. Braces anywhere else in Markdown text are plain text.
* **Comment**: `//` at the start of a line or after a component; ignored (also not rendered).
* **Code fences** (```` ``` ```` or `~~~`) are opaque: no directives, braces, comments or interpolation inside.
* **Interpolation**: `{{ expression }}` inside Markdown text. `\{{` yields a literal `{{`.
* Braces inside strings and inside expressions (object literals) are consumed by the expression lexer and are never structural.
* Leaf components take no block (`@badge("Paid")`); `@if`, `@for` and `@component` require one; other components accept one when their schema has a node body.

## 2. Grammar (EBNF)

```
document     = { pragma | item } ;
pragma       = "@nextmd" version ;                   (* e.g. @nextmd 0.1 *)
item         = directive | markdown-lines | comment ;
directive    = header [ block ] ;
block        = "{" { item | directive-on-same-line } "}" ;
header       =
      "@state" ident "=" expr
    | "@computed" ident "=" expr
    | "@component" Ident [ "(" [ param { "," param } ] ")" ]          (* block required *)
    | "@if" expr                                                       (* block required; continued by `} @else if expr {` / `} @else {` *)
    | "@for" ident [ "," ident ] "in" expr [ "key" "=" expr ]          (* block required *)
    | "@slot"
    | "@" name [ "(" [ arg { "," arg } ] ")" ] ;                       (* native or user component *)
name         = ident { "." ident } ;
param        = ident [ ":" type ] [ "=" expr ] ;
arg          = [ ident "=" ] expr ;                  (* positional or named *)
```

Hierarchy rules: a directive owns exactly the items between its `{` and the matching `}`. Plain text lines never own children. `@else` must follow
the closing brace of an `@if`/`@else if` (same line or the next directive). Compact blocks (items on the opening line) hold components only.

### Expressions

```
expr     = assign ;
assign   = ternary [ ("=" | "+=" | "-=" | "*=" | "/=") assign ] ;   (* only in event handlers *)
ternary  = binary [ "?" assign ":" assign ] ;
binary   = unary { op unary } ;     (* precedence, low→high: ?? ; || ; && ; == != ; < > <= >= ; + - ; * / % ; ** *)
unary    = ( "!" | "-" | "+" ) unary | postfix ;
postfix  = primary { "." ident | "?." ident | "[" expr "]" | "(" [ expr { "," expr } ] ")" } ;
primary  = number | string | "true" | "false" | "null" | ident | "(" expr ")" | "[" … "]" | "{" key ":" expr … "}" ;
```

Strings use `'` or `"` with `\n \t \\ \uXXXX` escapes. There are no template literals and no lambdas.

## 3. Semantics

* **Arguments**: positional arguments fill the component's properties in declaration order; named arguments (`name=value`) set a property directly.
* **Bare words**: an unquoted identifier is never silently a string, except in text-like properties. In a `string`, `color` or `url` property an identifier that is not a known variable is the string of the same
  name (`fill=blue` ≡ `fill="blue"`, `@badge(Hello)` shows "Hello"), and a state of that name wins: quote the value for an unconditional literal. In an `enum` property a declared value is always that literal
  (`type=email` even when `@state email` exists; `color=green` is a palette name); any other identifier is a reference to state (an undeclared one is an error). When a declared value collides with a state, computed or other variable of the same name, the literal wins and the info diagnostic `enum-collision` says so (quote it, or write `name + ""` to read the variable). The same info is reported for `variant` (the built-in name is used unless the variable holds a custom variant name) and for closed-set universal style keywords such as `justify=between` (there the VARIABLE wins today); each message says which side wins. A single rule for all of them is only a proposal (decisions.md, 2.7.6.3.3.2). A named `id` gives a node a stable key only when it is a quoted string (`id="client"`); a bare `id=client` keeps positional identity. Several words, `a-b` or `[a, b]` are expressions, not
  strings. Inside calls (e.g. `gradient(...)`) strings must be quoted (ADR-2.7-02).
* **State**: `@state` (top level only) declares reactive values, evaluated in order. `@computed` values are derived lazily and cached per dependency versions (only the variables they read);
  cycles are diagnosed statically (`circular`) and at runtime.
* **Binding**: `bind=path` (path = state variable, optionally `a.b` / `a[0]`) gives two-way binding to form components.
* **Events**: properties of type *action* (`click`, `change`) take an assignment (`n += 1`), an assignment list `[a = 1, b = 2]` or a
  conditional of those. Only `@state` roots are assignable; loop variables and parameters are read-only.
* **Conditionals / loops**: `@if/@else`, `@for item in list` (lists, objects → values, numbers → `1..n`).
* **Components**: `@component Name(a, b=1)` defines a lexically-scoped component (body only sees its parameters, state and built-ins).
  `@slot` renders the caller's block children.
* **Data bodies**: some components interpret their text body instead of child nodes: `pairs` (`label: v1, v2`), `rows` (`a | b | c`), `lines`.

## 4. Canvas

`@canvas(width, height)` contains shapes (`rect circle ellipse line polygon path text icon node`), containers (`group flow`) and `@connect`.
Coordinates are local to the nearest container. Layout features:

* **Relative placement** between siblings: `rightOf= leftOf= below= above=` with `gap=` and `align=start|center|end`, referencing `id=`.
* **Auto layout**: `@flow(direction=row|column, gap=, align=)`; `@node` without coordinates auto-flows to the right of its previous sibling.
* **Connections**: `@connect(from, to, arrow=, curve=, label=)` anchors to the closest sides of the referenced boxes (resolved after layout, works across containers).
* **Responsive**: the SVG scales to its container; omit the size to auto-fit content.
* **Animation hook**: `animate=fade|pulse|spin|draw` (scene items carry `style.anim`; renderers map it).

## 5. Security model

Documents are untrusted. Raw HTML is not supported (escaped), URLs are checked against a resource policy, colors are validated tokens,
expressions run in an interpreter with an allow-list of functions and hard limits (steps, depth, loops, nodes, string/list size, component recursion).
See `docs/decisions.md` (ADR-004).

## 6. Diagnostics

Every diagnostic has `severity`, `code`, `message`, `span` (1-based line/column) and optional `hint`. Phases: `syntax` (parser), `semantic` (validator), `runtime` (resolver/events).
Parsing never throws; erroneous directives are dropped and the rest of the document still renders.
In **streaming mode** errors on the last non-blank line are reported as `incomplete` info, so partially received LLM output renders what is complete.

## 7. Versioning

`SPEC_VERSION = "0.1"`. `@nextmd 0.1` is optional; a different major/minor produces a `spec-version` warning.
Pre-1.0: minor versions may break syntax; each change is recorded here. 1.0 will follow semver for the language.

---

# Phase 2 extensions

All of the following are additive: Phase-1 documents parse and render unchanged.

## 8. Syntax additions

* **Multi-line directive arguments.** An argument list may continue on following lines while `(`, `[` or `{` is open (max 40 lines). Newlines count as whitespace inside expressions.
* **Paren-less shorthand.** `@theme dark`, `@use a.B`, `@export A, B`, `@render dashboard` — bare words after a directive name are its arguments.
* **Increment/decrement.** `n++`, `n--` in action position (sugar for `n += 1` / `n -= 1`).
* **Aliases.** `onClick` is accepted for `click`.
* **`id`.** Every component accepts `id="literal"`. Ids are the stable address used by patches and by the resolver's node cache; keep them unique (duplicates are not diagnosed yet — the first match wins for patches).

## 9. Themes and design tokens

```
@theme                       // base tokens
  primary: "#6366f1"
  radius: radius             // a token may be bound to @state
@theme dark                  // overrides applied when the scheme is dark
  background: #09090b
```

* Tokens: `mode palette primary secondary background surface text muted border success warning danger info radius density spacing font fontSize shadow`. Values are validated (colors, enums, numeric ranges) — invalid tokens are diagnosed and ignored, never injected into CSS.
* `mode`: `light | dark | auto | inherit`. The effective scheme is `resolveScheme(mode, { hostMode, lock, hostDark, systemDark })`; a host that sets `theme.lock` ignores the document's `mode`.
* A `@theme` placed inside a container applies **only to that subtree** (scoped via a `display: contents` wrapper with CSS variables). A document never changes the host application's theme: variables are declared on the document root, not on `:root`/`body`.
* Tokens bound to `@state` re-theme live (see `examples/themed.mdx2`).

## 10. Component composition and capabilities

* Any container can hold any component unless the spec declares `allowChildren` (e.g. `tabs` → `tab`); violations yield `invalid-child`.
* Diagnostics about placement and silent no-ops (Phase 2.7.6.2.4, all warnings or info, never errors): `outside-canvas` (a shape outside `@canvas` draws nothing), `not-drawable-in-canvas` (a flow component inside `@canvas` is not drawn), `bare-word-text` (an unquoted word one typo away from a state is shown as literal text), `style-misplaced` (info: a state block such as `@hover` outside `@style`/`@variant`/`@theme` has no effect), and `bad-prop` for `@polygon` points that are not `[x, y]` pairs or fewer than 3. Every diagnostic that proposes a fix carries it in `hint`, and only proposes what is valid in that context.
* **Capability profiles** — `basic` (markdown, theme, media, charts, canvas — static, no state), `interactive` (+ state, interactive controls, forms, events, patches), `full` (+ modules, multi-file, user components, animations). A host can also pass an explicit feature list/denylist.
* The **host** chooses the profile; a document cannot grant itself capabilities. A component outside the profile is *degraded*: it is replaced by a diagnostic (`capability-denied`) and its children are rendered inside a plain stack, so the information is not lost.
* `host.catalog(profile)` returns a compact text catalog of what this client supports, generated from the registry, for use as an LLM system prompt.

## 11. Reactivity

* The store keeps a **version per variable**. Resolving a node records which variables (and computed values) it read; after a change only nodes whose recorded versions changed are re-resolved. Unchanged subtrees keep object identity so React's `memo` skips them.
* Computed values are cached per dependency versions; cycles are diagnosed (`circular`).
* Nodes with a literal `id` are cached under `#id` so reordering siblings does not lose their cache.
* Components that receive slot children are not cached (their output depends on the caller's scope).

## 12. Events and external actions

* **Internal actions** (`click=n++`, `change=…`) only assign `@state` and run synchronously in the interpreter.
* **External actions** go to the host: `emit("name", payload, "intoVar")` inside an action, or a child `@emit("name", payload, into=var)` of `@button`/`@form`. `into` receives `{ status: "pending" | "success" | "error", data?, error? }`; the host completes it with `instance.respond(requestId, { data } | { error })`.
* Emission is rate-limited and payloads are sanitized (depth/size/keys) by the host. **While a document is streaming, no external action ever fires.**
* Values computed in the document are **never trusted**: the backend must revalidate prices, permissions, quantities, etc.

## 13. Virtual modules, projects and bundles

```
@module components               @main {
  @component Kpi(label, value)     @use theme {
    …                              @render dashboard
  }
  @export Kpi
}
```

* `@module name` defines a namespace inside one document; `@use name` imports it; `@use mod.Name` imports one component; `@export A, B` restricts exports (all by default); `@render mod` instantiates a module's content; `@main` is the entry. Components are referenced as `mod.Name`; module state is name-mangled (`mod__x`) so modules cannot collide. Import cycles are diagnosed.
* **Physical projects**: `main.mdx2` ⇄ `@main`, `a/b.mdx2` ⇄ `@module a.b`. `nextmd bundle <dir>` produces one document (with a source map so diagnostics point at the original file/line); `nextmd unpack <file>` does the reverse. Round trip preserves rendering.

## 14. Patches (incremental edits by id)

```
@patch("revenue", type="chart.line", title="Receita")   // shorthand: set props (+ body replaces data)
  Jan: 12000
  Fev: 18000

@patch(base=3) {                                        // block form; all ops or none
  @set("revenue", title="T")
  @insert(after="clients") {
    @metric("Novo", 99, id="new")
  }
  @move("end", before="revenue")
  @remove("clients")
}
```

Ops: `set data replace insert remove move`. Patches are applied to the *pre-link AST*, addressed by `id`, **atomically**: if the result would add errors (unknown target, unknown component, bad prop, undefined variable…) nothing changes. The host adds versioning (`base=N` → `conflict` if the document moved on), history and `undo`. State and untouched nodes survive a patch.

## 15. Streaming

`IncrementalParser.write(chunk)` accepts chunks cut anywhere. A top-level item is *committed* (parsed once, identity kept) when the next top-level directive begins on a complete line (continuation- and fence-aware); the open tail is re-parsed per chunk. `finish()` yields exactly `parse(fullSource)` (tested with random chunking on every example). Streamed documents never run external actions.

## 16. Resources

URL schemes: `https://`, `attachment://id`, `asset://id`, `data:` (raster images, size-limited). `attachment://` and `asset://` are opaque ids resolved by **host resolvers** (`registerResolver(scheme, fn)`; sync or async) subject to mime/size limits and a final scheme check on the resolved URL. Unresolved or blocked media render a neutral "unavailable" placeholder.

---

# Phase 2.2 — universal interactivity

Principles: *everything that can change should be bindable; everything reusable should be composable; everything privileged is controlled by the host.*

## 17. Reactive properties and universal props

Every declared property of every component is an expression evaluated reactively (this was already true of the runtime; Phase 2.2 exposes the missing properties). Besides each component's own properties, all visual components accept the **universal props** (documented once in `docs/components.md`): `visible tooltip bg border rounded pad w h opacity`. They are typed and validated (palette/semantic color tokens, enum radii, bounded numbers) — never raw CSS.

* `visible=false` *hides* a component but keeps it mounted (same DOM node, internal state, typed text, focus). To remove it from the tree, use `@if`.
* The wrapper element for universal props exists whenever one of them is *written* in the source, so toggling a value never changes the DOM shape.
* **Interaction flags fail closed.** `disabled`, `loading`, `readonly` and `valid` use truthiness (like `@if`); if their expression errors, the control is disabled / the form blocked (and `visible` hides). A typo such as `disable=true` is an error diagnostic **and** disables the control, even in tolerant mode.
* A disabled/loading/readonly control's actions become no-ops and its bindings stop writing at the **runtime** level, so no interaction path (mouse, keyboard, programmatic) can bypass it.
* Semantic color tokens `primary success warning danger info muted surface border text` follow the active theme.
* **Size properties** (`w`, `h`, `minw`, `maxw`, `minh`, `maxh`): accept px (`0–4000`), percentages (`0–100%`), and `"full"` (`100%`); `w`/`h` also accept `"auto"` and `"fit"`, and `maxw`/`maxh` also accept `"fit"`. CSS viewport/root units (`vh`, `vw`, `rem`) are not supported.
* **Padding properties** (`pad`, `px`, `py`, `pt`, `pr`, `pb`, `pl`): target `self` on the spacing scale (`0–24` × 4 px or explicit `"Npx"`; `"auto"` is not accepted). `px` sets `paddingLeft`/`paddingRight` and `py` sets `paddingTop`/`paddingBottom`; precedence follows declaration and cascade layer order (matching `pad` × `pt`/`pr`/`pb`/`pl` and `m` × `mx`/`my`).

## 18. Buttons

`@button(text|label, icon, iconPosition, color, variant, size, disabled, loading, pressed, block, click, + universal)`. One primitive renders `@button`, `@toggle`, `@iconbutton`, `@split`, `@dropdown` and the option buttons of `@buttongroup`/`@segmented`.

```
@button(active ? "Desativar" : "Ativar", icon=active ? "power-off" : "power", color=active ? "danger" : "success", click=active = !active)
@button("Comprar " + quantity, disabled=!accepted)
```

## 19. External actions: states and concurrency

`emit(name, payload, "intoVar", { policy, timeout })` (or a child `@emit`). The target variable holds `{status: "idle" | "pending" | "success" | "error", data?, error?}`; `idle()` builds the initial value and `busy(x)` tests for `pending`.

| policy | behavior while a request to the same target is pending |
|---|---|
| `drop` (default when there is a target) | the new request is ignored (diagnostic `event-dropped`) |
| `replace` | the old request is abandoned (`onCancel` told the host); its late answer is discarded |
| `queue` | runs after the current one, in order (max 20 queued) |
| `parallel` (default without a target) | independent requests |

Every request has its own id; `respond(id, …)` returns `false` for unknown/obsolete requests. `timeout` (default 30000 ms, `0` = none; host option `actionTimeoutMs`) turns a request into `{status:"error", error:"timeout"}` and discards a late answer. `cancel(id)` returns the target to `idle`. The protection lives in the runtime, so it applies to any component that emits. A restored document never starts `pending` (`getState()` persists it as `idle`). **Side effects still require authorization, validation and idempotency in the backend.**

## 20. Component parameters: value, binding, action

```
@component Counter(value: binding, step: number = 1) {
  @row {
    @button("-", click=value -= step)
    @heading(value)
    @button("+", click=value += step)
  }
}

@component ActionButton(label, act: action, off) {
  @button(label, click=act, disabled=off)
}

@Counter(quantity, 2)
@ActionButton("Incrementar", count++, false)
```

Types: `value` (default), `binding`, `action`, and checked values `string number boolean list object any`. A **binding** is passed by reference: the argument must be a `@state` path (`quantity`, `user.age`, `items[i].qty`) or another binding parameter; reading evaluates it in the caller's scope and assigning writes the caller's state. An **action** is not executed when the call is evaluated; it runs when triggered, in the caller's scope, and may be a list/conditional/`emit`. Value parameters are read-only. Diagnostics: `bad-binding`, `action-as-value`, `bad-param`, `missing-arg`, `type-mismatch`. Components cannot do more than the host allows: `emit` still obeys capabilities, rate limits and policies. (`emit`'s `into` is a state *name string*, not a binding parameter.)

## 21. Controllable state

`@tabs(bind=tab)` (index or tab title), `@modal`/`@drawer`/`@popover(bind=open)`, `@accordion(bind=open)`, plus `change` actions. With `bind` the state lives in the document (readable, restorable, writable from buttons); without it the component keeps internal state and needs no declaration. Controlled overlays show no trigger unless `trigger=` or a child `@trigger` (any content) is given. Esc, backdrop and ✕ close overlays; tabs support arrow keys/Home/End.

## 22. Interactive components

`@buttongroup`, `@segmented`, `@toggle`, `@iconbutton`, `@dropdown`/`@split` (+ `@item`, `@divider`), `@combobox`, `@multiselect`, `@checkboxgroup`, `@rangeslider`, `@rating`, `@counter`; `@chip` gains `selected`, `bind`, `removable`, `remove`, `click`, `disabled`. Options are strings/numbers or `{label, value, icon?, disabled?}`; the bound value is the option value. All support keyboard navigation (see each component's a11y note).

## 23. Forms

Fields accept `disabled readonly required error helperText`. `error` is a reactive expression (empty/false = valid) → `aria-invalid` + message; validation is just expressions (`error=len(email) > 0 && !str.includes(email, "@") ? "Inválido" : ""`). `@form(submit, valid, loading, disabled, reset, submitText, resetText)`: submission (button or Enter) is blocked unless the form is valid and not disabled/loading. **Enter semantics (all engines):** Enter submits once, only from a single-line text-entry field (text, email, password, number, …, checkbox/radio inputs); never from textarea, slider, select/combobox, switch, buttons or other controls; never while an IME is composing (`isComposing` or WebKit's `keyCode` 229); a held key (auto-repeat) does not re-submit; an Enter already handled (`defaultPrevented`) is ignored; in a nested `@form` only the innermost submit runs. **Bindings are typed:** controls declare `bindsTo` = `scalar | boolean | list`; an incompatible variable is a `bind-type` error (static when the initializer is a literal, otherwise at runtime) and the control is inert rather than wrong.

## 24. Collections (no lambdas)

`list.where/filter(list, field[, op], value)`, `find`, `some`, `every`, `count`, `indexOf`, `search(list, text[, fields])`, `sortBy(list, field[, "desc"])`, `unique`, `values`, `groupBy`, `countBy`, `sumBy/avgBy/minBy/maxBy`, `pairs(object)` (→ `[{label,value}]` for charts), `keys`, and immutable CRUD helpers `update(list, field, value, {changes})`, `removeBy`, `toggle`, `push`, `remove`. Fields are *names* (`"owner.name"`), operators are strings (`== != < <= > >= contains startsWith in`); there is no way to pass code. Results are capped by the list limit; prototype keys are blocked.

## 25. Iteration identity and data bodies

`@for p in products key=p.id` gives each item a stable identity (DOM node, typed text, focus, render cache survive reorder/insert/remove). Duplicate keys → `duplicate-key` warning; non-scalar keys → `bad-key`. Without `key`, identity is the position. Data bodies (`pairs rows lines config`: charts, tables, lists, timelines, `@theme`) accept `@for` and `@if` that generate lines; components inside them are an `invalid-child` error.

## 26. Validation modes

`mode: "tolerant"` (default; editing and streaming): recovers, renders what is valid, keeps diagnostics. `mode: "strict"` (API `compile(…, {mode})` / host `create({mode})`, CLI `check --strict`, playground toggle): every warning becomes an error, `compiled.ok` is false, and the host does **not render** a document with errors (`instance.rejected`). Streaming is always tolerant until `finish()`. Patches are validated in the document's mode.

## 27. Prototyping use case

NextMD is also a format for AI-generated, self-contained *functional prototypes* of interfaces (data, search, filters, forms, modals, status changes, derived metrics, theming) before a real React/Vue/Laravel implementation exists. `examples/service-orders.mdx2` is the reference prototype and an integration test (`tests/prototype.test.tsx`). Nothing in it is playground-specific; the backend must still revalidate everything the document computes.

## 28. Stability and security (Phase 2.3)
Full model: `docs/security/threat-model.md`; measurements: `docs/performance.md`.
* **Budgets.** Every render and every action has a shared operation budget (`maxOperations`, default 1 000 000) in addition to steps/depth/iterations/nodes/string/array limits. Built-in function calls are charged by the size of their inputs. Exhaustion is a structured diagnostic (`limit-steps`, `limit-operations`, …), the result is not cached, and the next render recovers. Hosts set all limits through `InstanceOptions.limits` (`HostLimits`, which also covers parse, patch and resource limits).
* **External actions.** `InstanceOptions.events` is an allowlist (`['order.create']`) or a map of typed schemas (`{ 'order.create': { fields: { qty: 'number' }, required: ['qty'], maxBytes: 2000 } }`). Refused events resolve the target state to `{status:"error", error: code}` (`event-not-allowed`, `payload-invalid`, `payload-rejected`, `rate-limited`, `suspended`). Default (no option): every name allowed — set it for untrusted documents.
* **Lifecycle.** `Instance.suspend()` / `resume()` / `destroy()`; suspended = no external events, no new resource loads, media and animations paused. `NextMDView autoSuspend` suspends off-screen messages.
* **Overlays.** `@modal` / `@drawer` are drawn inside the view's own box. `NextMDView overlays="viewport"` allows full-viewport overlays only when opened by a user gesture inside the view; a document-initiated overlay never takes focus. No listeners are added to the host document.
* **Layout limits.** Numeric layout props outside their range are clamped with an info diagnostic `value-clamped` (gap 0–64, cols 1–24, size 0–512, height/width/maxWidth 0–10 000, padding 0–64, …). Canvas animates at most 100 shapes (the rest are static).
* **Resources.** Resolvers receive an `AbortSignal`, may return `{url, mime, size, revoke}`; limits: concurrency 6, pending 100, cache 300, timeout 15 s, 10 MB, 25 megapixels. `allowExternal` excludes localhost/private/link-local hosts unless named in `allowedHosts`.
* **Tabs and accordions.** `@tab(id=…)` gives a tab a stable identity (a bound value matches `id`, then title, then index). `@accordions(multiple=?, bind=?)` groups `@accordion` items.
* **`@form disabled`** disables every control below it (any depth, through overlays), not only the form's own buttons.
* **Source authority.** The AST is authoritative. `Instance.exportSource()` returns the original text until the first patch/stream, then the canonical print (`printDocument`); comments and formatting are not preserved after a patch.
* **Static types.** The validator reports certain type errors as warnings (`operator-type`, `argument-type`, `type-mismatch`, `member-of-primitive`, `index-type`, `state-type-drift`); unknown types never produce findings.

## 29. Permissions, events and motion (Phase 2.4)
Full description: `docs/security/permissions.md`. Summary of the language additions:
* `@permissions` (top level): a **request** list (`events.external: "chat.send"`, `resources.external: "https://…"`, `animation`, `timer`…). Never grants anything.
* Universal events on every visual component: `click doubleClick pointerDown pointerUp pointerMove enter leave dragStart drag dragEnd swipe keyDown keyUp focus blur enterViewport leaveViewport mount unmount animationStart animationEnd animationIteration animationCancel` (the full catalog with fields is `EVENT_CATALOG` in `@nextmd/core`); handlers see `event` (frozen plain data: `type id x y w h dx dy button value key repeat shift ctrl alt meta direction delta time animation permission`). Document-level: `@events(mount, unmount, suspend, resume, granted, revoked, keyDown, keyUp)`.
* Universal motion props: `scale rotate dx dy opacity transition(ms) delay(ms) ease animate`.
* `@animation(name, duration, repeat, easing, direction, delay, fill)` with `@keyframe(offset%, props…)` children; `animate="name"` on any component. Offsets accept `50%`.
* `@timeline(name, play, repeat, done)` with `@animate(target, prop=[from, to], duration, delay, easing)` and `@parallel`; the data-line `@timeline` still works.
* `@timer(fps, after, tick, timeout, enabled)`: ticks expose `event.delta` in seconds; no catch-up.
* Everything above is an *effect* and only runs when the host permits it (`animation`, `timer`, `events.external`…); blocked effects are dropped, never queued.

## 30. Isolation, slots, accessibility and geometry (Phase 2.6)
* **Render modes.** Static (`preview` profile), trusted interactive (host-chosen profile in the host realm) and isolated interactive (`createIsolatedView`, sandboxed iframe). A document never selects its mode. An unconfigured host is `untrusted`.
* **Slots.** In a `@component`: `@slot` (default) and `@slot(name, required=true, accepts="badge,heading", max=1)` with default content as children. A call fills them with `@fill(name)` blocks; remaining children fill the default slot. Diagnostics: `missing-slot`, `unknown-slot`, `duplicate-fill`, `slot-rejects-content`, `slot-too-many`, `fill-outside-call`.
* **Layout.** `@anchor(left, top, right, bottom)` positions inside the nearest `@layer` (clamped; cannot leave the layer).
* **Geometry.** Shapes `star ngon triangle diamond arc sector ring arrow`; stroke `dash` (list), `cap`, `join`, `miterLimit`; `shadow=[dx,dy,blur,color]` (≤ 50 per canvas, blur ≤ 20, offset ≤ 50); `clip=id` / `mask=id`(+`maskOpacity`) by geometry shape (≤ 32); group depth ≤ 8; paths use a strict grammar (≤ 2000 commands, finite numbers ≤ 1e6); canvas side ≤ 10000. Enum props that collide with functions (`round`) need quotes: `cap="round"`.
* **Accessibility.** `instance.accessibilityReport()` (static contrast, accessible names; not a conformance claim). Host-imposed high contrast (`NextMDView highContrast` / isolated `config.highContrast`) uses system colors and cannot be overridden by documents or themes.
* **Introspection.** `host.schemas()`, `instance.inspect()`, `instance.inspectStyle(id)` (author view, with origin layers), `instance.inspectPrivileged(id)` (host only).
