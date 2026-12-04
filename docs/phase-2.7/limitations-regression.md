# §26 — Benchmark limitations as permanent regression tests

Rule applied: a limitation is called resolved only when a test checks the **rendered result** (real browser or rendered DOM, not "it compiles"), with a positive and a negative control.
Column **Failed before the fix?** says whether I actually ran the test against the pre-fix code and saw it fail. "Not re-verified" means the test has controls but I did not re-run it against the old code in the final stage; treat that as weaker evidence.

| Limitation (spec §26) | Where it is tested | Positive / negative control | Failed before the fix? |
|---|---|---|---|
| 40 × 40 coloured circle with centred icon | `tests/browser/box-model.test.ts` "a 40×40 coloured circle…" (3 engines) | size, colour and radius measured on ONE element | Not re-verified |
| Size and appearance on the same component | same file, "unified box model" block | box and self styles on the same node | Not re-verified |
| Surface background | "surface background and shell regions" | whole surface painted, not just content height | Not re-verified |
| Header and sidebar in the shell | same block | region geometry measured | Not re-verified |
| Components inside tables | `tests/syntax-tables.test.tsx` | real `<table>`, buttons/badges/avatars in cells; interactive content invalid outside | Not re-verified |
| Links | `tests/syntax-links.test.tsx` + browser | external → host event, `#id` scroll, relative rejected, nested interactive rejected | Not re-verified |
| Inline vs external variants | `tests/style/variant-parity.test.tsx`, browser "demonstration themes" | same variant through both paths gives the same computed style | Not re-verified (root cause corrected in stage 4: built-in variant names, not inline vs external) |
| Chart customization | `tests/charts-custom.test.tsx`, browser "chart customization" | each option has an effect; hostile values clamped / dropped | New feature (no previous behaviour) |
| Responsiveness | `tests/syntax-responsive.test.tsx`, browser responsive block | base vs `md.`/`sm.` values; unknown breakpoint reported with a suggestion | Not re-verified |
| Disabled states | browser "theme consistency regressions L7/L12" + "L7/L12 root cause: the LOCKED preview" | disabled dimmed vs enabled full opacity; locked state dims everything to .75 | The root-cause test reproduces the OLD observation (locked → 0.75); positive control = unlocked |
| Ignored properties | `tests/dx.test.tsx`, `tests/style/new-props.test.tsx`, browser "card padding" | unknown/invalid prop → diagnostic with hint; `@card(pad=0)` removes the inner spacing | **Yes** — card padding: 17 px inset before, ≤ 2 px after |
| Identifier vs string ambiguity | `tests/syntax-identifiers.test.tsx` | enum literal wins over a same-named variable (ADR-2.7-02) | Not re-verified |
| `grow` did not fill (found by B02 rendering) | browser "grow fills" | `grow=1` centres children vertically; negative control without `grow` | **Yes** — column was 541 px in a 900 px surface; with the fix 900 px |
| `@navitem(icon=)` ignored (found by B03) | `tests/syntax-links.test.tsx` "@navitem icon" | svg present with `icon`, absent without | Not re-verified (the renderer simply did not read the prop) |

## L7, L8, L12 (investigation result)
* **L7** (primary button paler): **not a button bug.** The round-1 harness photographed the document while it was still **locked**; the guest CSS dims every control to `opacity: .75 !important` in that state. 75 % of `#4f46e5` over white is the pale tone seen. Fixed in the harness (`shoot.ts` unlocks before capturing). Test: browser "L7/L12 root cause".
* **L12** (disabled navitem looked enabled): same cause — the locked `!important` opacity hides the difference between enabled and disabled.
* **L8** (`@variant(button.ghost)` inline vs external): real, fixed in stage 4; root cause was built-in variant names.

## Not covered
* Hit-testing equivalence (geometry): covered by the Phase 2.6 geometry suite, not re-tested here.
* No regression test asserts that locked documents *should* look dimmed beyond the two controls above; that is a design decision, documented in the guide for authors.
