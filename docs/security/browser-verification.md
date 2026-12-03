# Real-browser verification (Phase 2.3)

happy-dom has no layout and an unreliable focus model, so these claims were checked in a real Chromium (the Claude desktop app's built-in browser pane, 855×916 viewport) against `apps/playground/lab.html` (`npm run dev -w @nextmd/playground`, open `/lab.html`). The lab mounts a document through the real host API and React renderer and exposes `window.__nmd.mount(source, element)`.

**Not automated in CI yet** (see threat model, residual risk 8). Re-run the scripts below after changing overlays, popups or `visible`.

Note on method: the pane did not have OS-level window focus (`document.hasFocus() === false`), but `document.activeElement` and focus fix-up behaved normally.

## `visible=false` — identity, value, focus, restoration

Document: `@card(visible=show)` containing `@input(bind=name)`, state toggled through the store.

| Observation | Result |
|---|---|
| Hidden subtree stays mounted | yes — wrapper gets `hidden` + `display:none`; the same `<input>` node (identity) survives hide/show |
| Value / state | preserved (`"abc"`, and a typed `"xyz"` after hide→show) |
| Focus when the focused control is hidden | browser moves focus to `<body>` after layout (`activeElement` = BODY); programmatic `.focus()` on the hidden input does nothing |
| Focus restoration on show | **not restored** — focus stays on body; NextMD does not try to restore it (restoring focus on a state change the user did not make would be focus theft) |
| Tab order / a11y | hidden wrapper is `display:none` + `hidden`: not focusable, not in the accessibility tree |

Conclusion: the 2.2 claim "hidden controls are not focusable and keep their state" is correct; "focus is restored" would have been wrong and is not claimed.

## Edge-aware popups (`useEdgeFit`)

| Case | Result |
|---|---|
| `@dropdown(align="left")` anchored 4 px from the right edge | menu shifted left; right edge at 846.8 ≤ 855 viewport |
| `@popover` 6 px above the bottom edge | flipped above the trigger; bottom 868 ≤ 916 |
| `@popover` 2 px from the right edge | right edge 846.8 ≤ 855 |

## Contained overlay

360 px wide host box, document with `@modal(open=true)` at load, focus on a host `<input>`:
backdrop `position:absolute`, rectangle identical to the view's root (inside = true), `data-nmd-backdrop="contained"`, host input kept focus.
