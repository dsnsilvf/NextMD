# Threat analysis per visual feature (Phase 2.7.1)

The Phase 2.6 boundaries are unchanged: untrusted documents render inside a sandboxed iframe (`allow-scripts`, opaque origin) with the runtime in a Worker, and every value reaches CSS only through typed parsers plus the final `safeDecl` filter (no quotes, `url(`, `expression`, `@import`, `;{}<>\`, backslash; camelCase property names only). Evidence column = test or code that enforces it.

| Feature | Threat | Control | Evidence |
|---|---|---|---|
| Gradients `linear()`/`radial()` | external fetch via `url()`, huge stop lists | colours go through `sanitizeColor`; 2–8 stops; no URL syntax exists | `tests/style/direct-states.test.tsx`, `safeDecl` |
| Shadows (multiple, inset) | layout/paint bombs, CSS injection | ≤ 4 layers; offsets ±64, blur ≤ 64, spread ±32 clamped; colours sanitized | `style.ts` shadow parser; test «≥5 layers rejected» |
| Transforms (`scale rotate skew dx dy origin`), also in states | content escaping its box, DoS by extreme values | clamped (scale 0–4, rotate ±3600°, skew ±60°, translate ±300 px); the iframe clips to its surface | `compileProps`, motion props |
| Positioning (`pos`, insets, `z`) | covering host UI, clickjacking | no `fixed`; absolute is relative to a positioned ancestor inside the surface; `z` 0–10 local; the iframe cannot paint outside its box | `docs`/spec in `pos` def; `tests/browser/app-layout.test.ts` positioning case |
| State props (`hover.bg=`) | style injection through the prefix | prefix must be a known visual state, property must be a registered style prop or a bounded motion prop, value goes through the same parsers | `resolve.ts`, `unknown-state-prop` |
| Theme breakpoints | unbounded media logic | numeric px 1–8000, ≤ 8 custom names; no media queries emitted from document text | `bps()` in `resolve.ts` |
| Scoped slots (`@fill(as=d)`) | expression escape, runaway expansion | data evaluated by the same sandboxed expression evaluator (no calls except built-ins); shares the iteration/node limits; recursion reported | `tests/slots-typed.test.tsx` |
| Flexible `@scrollarea` / `grow` | layout bombs | sizes clamped (0–4000); no new capability | `style.ts` |
| Icons (`unknown-icon`) | none new | names only, rendered from a fixed set | `tests/icons.test.ts` |
| Hidden chart table | text injection | rendered as text nodes by React (escaped) | `tests/chart-a11y.test.tsx` |
| Overlay focus restore | focus theft | restores focus only to an element that had it inside the same guest document | `overlays.tsx` |
| Optimistic binding writes (immutable) | state confusion between guest and worker | the Worker stays authoritative; pending values are dropped on acknowledgement | ADR-2.7.1-01 |

**What this does not establish.** The suite (960 Vitest tests, 2000-run fuzz suites: 28 tests pass) is evidence for the listed controls, not proof of absence of bugs, and the project makes no claim that hostile content is production-ready.
