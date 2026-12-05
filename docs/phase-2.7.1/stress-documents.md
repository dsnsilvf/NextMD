# Expressiveness stress documents A–G (Phase 2.7.1, Stage E)

Seven documents written in real NextMD (`benchmarks/stress/*.mdx2`, 832–1182 characters each), rendered by `npx tsx benchmarks/stress/run.ts` in the real isolated mode of Chromium at 1200×800, 768×700 and 390×700. Screenshots and `report.md` are written to `benchmarks/stress/out/`.

| doc | what it stresses |
|---|---|
| A financial dashboard | tabs, KPI grid that changes column count by surface width, area chart with gradient and compact format |
| B messaging | sidebar + conversation, independent scroll regions, header and composer that never scroll, bubbles aligned with `place` |
| C editorial | theme with serif font, measure (`maxw`), typographic props, quote, divider |
| D developer tools | dark theme, monospace, toolbar, log list with semantic badges, scroll region |
| E e-commerce | gradient image placeholder with `ratio`, radio, quantity stepper, `hover.scale` / `pressed.scale`, 4-column product grid |
| F app shell | `@shell` with sidebar that collapses to icons on narrow surfaces, header menu, scrolling content |
| G component library | user `@component`s with typed parameters, named slots, scoped slot (`@fill(cell, as=d)`) |

**Result:** 0 diagnostics and 0 px of horizontal overflow in all 21 renders. Documents that are taller than the surface scroll the document (dashboards, store); the app layouts (B, D, F, G) fit exactly.

## What the exercise found (all fixed unless stated)
1. `ratio` made no visible box when the box had no content (the placeholder was 48 px tall) → the visible element now fills a ratio wrapper (`tests/browser/ratio.test.ts`, 3 engines).
2. The validator rejected state-prefixed props (`hover.scale`) and theme-declared breakpoints as unknown breakpoints → both are accepted; unknown ones keep a did-you-mean.
3. An unknown icon name rendered nothing and no diagnostic → `unknown-icon` warning with suggestion (`tests/icons.test.ts`).
4. A declared relative size (`h=full`) was given `flex-shrink: 0` by the new flex defaults, which stopped a column from shrinking in a row → only absolute px sizes do that now.
5. **Not fixed (DX notes):** `@row` wraps by default, so a sidebar + main row needs `wrap=false`; string arguments are not interpolated (`"…{{ x }}"` stays literal, use `+`); the expression language has no string methods (pass the tone as data); chart axis text scales with the chart width (large on wide surfaces).
