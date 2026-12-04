# Phase 2.7 — traceability matrix (honest status)

Branch `phase-2.7-design-language`, baseline `fd261cc` (benchmark) on top of `1e0d649` (Phase 2.6 closed). Status vocabulary: **Done** (implemented, tests pass), **Partial** (some of the section, listed), **Not started**.
Nothing marked Not started should be read as done anywhere in the docs.

## Requirements

| § | Requirement | Status | Evidence / what is missing |
|---|---|---|---|
| 3 | Audit, branch, baseline, matrix | Done | this file; branch created; historical benchmark results untouched |
| 4 | Explicit `{ }` blocks, no indentation structure, one parser | **Done** | `packages/parser/src/parser.ts`; legacy parser removed from the product; `tests/syntax-blocks.test.ts` |
| 4.1 | Leaf components without blocks; formal rule when a block is required | Done (syntax) / Partial (schema) | `docs/language/grammar.md` §2; the schema-level `body` kind already drives the `unexpected-body` warning; no new per-component "block required" flag |
| 4.2 | Structural directives share the syntax (`@if/@else/@for/@component/@slot/@theme/@style…`) | Done | all use the same block rule |
| 4.3 | Markdown compatibility, fences, braces in strings/URLs, escapes, incomplete blocks, formal grammar | Done | grammar §3–§5, hand-written scanner, tests + fuzz |
| 4.4 | Compact one-line blocks | Done | `@row { @glyph("x") @caption("y") }`; components only |
| 5 | Identifier/string ambiguity | Partial | ADR-2.7-02 + `tests/syntax-identifiers.test.tsx` (enum props). `string`/`color`/`url` shadowing diagnostic **not** implemented |
| 6 | Parser/AST/printer/formatter/diagnostics/highlighting/limits/round-trip/fuzz | Done (syntax scope) | `formatSource`, `nextmd fmt`, `tests/fuzz/blocks.fuzz.test.ts`; playground highlighter patched for `{ }` (not visually re-verified in the browser). **Editor error recovery beyond the existing diagnostics: not started** |
| 7 | Unified box model (size + appearance on one box; 40×40 circle) | **Done** for @box/@row/@column/@card (real-browser tests, 3 engines) | `tests/browser/box-model.test.ts`; sized wrapper makes the visible element fill it. Not yet covered: every other component type (controls, charts) — they keep wrapper+inner behaviour |
| 8 | Design primitives (`@box @text @link @image @stack…`, consolidation audit) | Partial | `@box` added (generic container). No consolidation audit; `@link` not started |
| 9 | Universal visual properties (dimensions, spacing sides, gradients, per-corner radius, typography, positioning, transforms, filters…) | **Partial** — rounded per-corner, tt, clamp, fblur, backdrop, gapx/gapy, mx/my, pos+insets implemented and tested (`tests/style/new-props.test.tsx`, browser box-model); gradients/transforms/typography extras not done | existing universal props unchanged |
| 10 | Surface background; `@shell` regions (header not a 3rd column) | **Done** (scope below) | `background` token paints the document root, and an `application` surface is filled completely; `@shell` has top/middle/bottom regions with independent scroll. Not done: shell collapse still follows the viewport media query, not the surface width (needs §11) |
| 11 | Container-based responsiveness (breakpoints, `md.cols`) | **Partial** | `@grid(cols=4, md.cols=2, sm.cols=1)` on any property, driven by the surface width, re-resolved on resize without remount, rate-limited; real-browser resize test on 3 engines. **Not done:** breakpoints are fixed (sm 640 / md 1024 / lg 1280), theme-defined custom breakpoints pending; no responsive `@shell` collapse by surface width yet; precedence with variants/states not formalised |
| 12 | Rich composition (buttons/links/badges/nav items with children) | **Partial** | `@button` and `@link` take content blocks (same implementation as the compact form); nested interactive controls are an error. **Not done:** badge, navitem, tabs, cards headers, dialogs, composed inputs; no `@text` primitive (name clashes with canvas `@text`, decision pending) |
| 13 | Rich semantic tables | **Partial** | `@table { @thead/@tbody/@tfoot/@tr/@th/@td }` renders a real `<table>`; cells hold any component; align, colspan, striping, hover, overflow scroll; `@for` generates rows. **Not done:** resizable columns, row selection, sticky headers, per-row states; the compact `a | b` text form is the data-oriented shortcut that already existed |
| 14 | `@link` with policy | **Done** for anchors, external, mailto/tel | `#id` stays inside the document; external goes to the host as `link.open` (deny-by-default under a security profile); relative/`javascript:`/`data:`/`file:`/protocol-relative are blocked with a diagnostic. **Not done:** navigation between NextMD pages (`@page/@outlet` integration) |
| 15 | Chart customization | **Partial** — aspect, color(s), stroke, grid, axes, legend (donut), labels, markers, tooltip, ymin/ymax, ticks, curve, gradient, radius on bar/line/area/scatter/donut/pie/radar; options bounded and colors sanitized. **Not done:** multi-series legend for line/bar, per-axis titles, log/time scales, stacked bars, gauge options | `tests/charts-custom.test.tsx`, browser `chart customization` |
| 16 | Theme consistency (L7, L8, L12) | **Done as far as reproducible** — L8 fixed (root cause: built-in variant names). L7 and L12 do **not reproduce** on the current build (exact colour `#4f46e5` rendered; disabled navitem has opacity .5 + not-allowed); cause of the original reports not identified — plausibly fixed by the unified box model, unconfirmed. Locked with regression tests | `tests/style/variant-parity.test.tsx`, browser `theme consistency regressions L7/L12` |
| 17 | Default design system + five demonstration themes | **Partial** — five themes (`themes/saas, mono, devtools, editorial, enterprise .nmdtheme`) use only `@theme/@style/@variant`; no renderer code mentions them; AA contrast checked on declared tokens; applied in 3 real engines. **Not done:** redesign of the built-in default look; themes cover buttons/cards/tokens only (no per-theme table/nav styling); theme names cannot contain `-` (parsed as an expression, confusing diagnostic — DX finding) | `tests/style/demo-themes.test.tsx`, browser `demonstration themes` |
| 18 | Advanced component authoring | **Partial** — new diagnostics: parameter typo suggestion, `duplicate-param`, `unused-children` (content passed to a component with no `@slot`; handles `@slot` inside `@if`). **Not done:** typed slots, default slot content, static recursion detection (runtime limit only), per-component style API | `tests/dx.test.tsx` (§18 block) |
| 19 | Preserve reactivity | Done | all 697 pre-existing unit tests + 89 Chromium browser tests pass after migration; reactive behaviour unchanged |
| 20 | Security invariants | Preserved for what changed | isolation/CSP/broker/limits untouched; parser limits kept and tested. New visual properties: n/a (none added) |
| 21 | Developer experience (formatter, diagnostics, autocomplete, "did you mean") | **Mostly done** — formatter (`nextmd fmt`), precise block diagnostics, "did you mean" for components, props, enum values, breakpoints, variants, named styles and component parameters; `complete(registry, source, offset)` (pure, bounded, works on non-parsing documents: components, directives, declared `@component`, property names, enum/boolean/variant/style values, state names in `{{ }}`); `host.schemas()` introspection and `inspectStyle` already existed. **Not done:** computed-style inspector UI, completion of token/theme names and of `@for` loop variables, LSP/editor integration (`complete` is a library function only) | `tests/dx.test.tsx` |
| 22 | Token impact measured | Done | `docs/phase-2.7/token-impact.md` (+4.5 % o200k on 34 documents) |
| 23 | Playground redesign | Not started (the existing playground loads the migrated examples) | |
| 24 | Dogfooding site rebuilt | Not started (the existing prototype was migrated to the new syntax, still passes its build) | |
| 25 | Second benchmark round, B04–B10, nextmd-2.6 vs 2.7 | Not started | only the syntax token comparison exists |
| 26 | Benchmark limitations as regression tests | Partial | ambiguity (enum) done; the others not started |
| 27 | AI package | Partial | `docs/ai/llms.txt` regenerated, 7/7 examples validated by the real runtime (4 166 tokens); independent package ZIP **not rebuilt** |
| 28 | Testing (Firefox/WebKit, etc.) | Partial | 727 unit tests pass; Firefox 88 pass/1 skipped and WebKit 88 pass/1 skipped (suite guard satisfied); Chromium 88/89: the test `a11y-protocol › modal: opens… Escape closes it` is **intermittent on this machine** — it fails identically on the untouched baseline `fd261cc` (2 failures in the full file, 6/6 when run alone), so it is not caused by the syntax change; root cause not investigated, recorded as an open environmental issue |
| 29 | Performance / budgets | Partial | no budget changed; incremental parser re-parses only the open top-level item (no nested memo): a single very large top-level block costs O(size) per chunk — **to be measured** against Phase 2.6 numbers |
| 30 | Documentation | Partial | spec §1–§2, grammar, philosophy, ADR-2.7-01/02, token impact; `docs/styling.md` and security docs still describe unchanged behaviour |
| 33 | Final report | Not started | |

## Benchmark limitations (from `docs/relatorio-expressividade.md`)

| id | Limitation | Status |
|---|---|---|
| L-box | size on wrapper, appearance on inner element | **Fixed** (box tests) |
| L-bg | `background` token does not paint the surface | **Fixed** (test + negative control) |
| L-shell | `@shell` header becomes a third column | **Fixed** (test; legacy header-in-main shape still tested) |
| L-table | table cells text only | **Fixed** (rich table tests) |
| L-link | no link component | **Fixed** (link tests, 3 engines) |
| L7 | B02 primary button paler than reference | **Does not reproduce** on the current build; regression test added; cause unconfirmed |
| L8 | `@variant(button.ghost)` works in `.nmdtheme` but not inline `@theme` | **Fixed**. Real root cause: built-in variant names (not inline vs external). Regression: `tests/style/variant-parity.test.tsx`. L7 and L12 remain open. |
| L12 | disabled navitem not visually disabled | **Does not reproduce** on the current build; regression test added; cause unconfirmed |
| responsive | breakpoints only via `surface.width` ternaries | **Fixed** (prefixed args + resize test) |
| ambiguity | `type=email` with `@state email` (independent experiment) | **Fixed** with regression test and a negative/positive control |
