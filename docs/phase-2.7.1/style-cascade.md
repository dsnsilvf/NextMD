# Style cascade (Phase 2.7.1)

Lowest to highest precedence. Each layer overrides only the properties it declares; the layers are visible in the style inspector (`origins`).

| # | Layer | Source |
|---|---|---|
| 1 | Internal defaults | renderer CSS (`.nmd-btn`, …) — structural only, replaced by anything below |
| 2 | Host design system | `styling.designSystem` (a public `ThemeDef`) |
| 3 | Surface theme | `styling.surfaceTheme` |
| 4 | Document theme | top-level `@theme` / `@style(component)`; the active named theme after it |
| 5 | Built-in / custom variant | `@variant(component.name)`, selected with `variant=` |
| 6 | Named style | `@style name { … }`, selected with `style=` (≤ 8 per element) |
| 7 | Component props | direct typed props: `bg=`, `rounded=`, … (reactive allowed unless the host denies it) |
| 8 | State overrides | `hover.bg=`, `focus.shadow=`, `pressed.scale=`: separate rules, never replace the base value |
| 9 | Responsive args | `md.cols=2`, `tablet.cols=2`: select values by SURFACE width before layers 7–8 are compiled |
| – | Security & host protection | `protectedProps`, allow-listed values (`safeDecl`), limits: applied to every layer, cannot be overridden |

Modes: `extend` (default: internal CSS stays as the base), `replace` (the design system replaces internal visuals), `unstyled` (structure and accessibility only). Accessibility invariants (focus ring, `disabled`, `aria-*`, reduced motion) are not style properties and no layer can remove them.

Hard-coded decoration in renderers is limited to structure (layout, focus ring, minimum hit area); colours, radii and shadows come from tokens. Verified by `tests/style/cascade-order.test.tsx`, `tests/style/variant-parity.test.tsx`, `tests/style/new-props.test.tsx`.
