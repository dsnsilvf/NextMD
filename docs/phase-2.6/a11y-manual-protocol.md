# Accessibility — what is verified automatically and the manual protocol that remains PENDING

## Verified automatically (every run, three engines; `tests/browser/a11y-audit.test.ts`, `tests/browser/a11y-protocol.test.ts`, `tests/a11y.test.tsx`)
For all 38 non-security examples rendered **inside the sandbox**:
* every visible interactive element (button, link, input, select, textarea, role=button/tab/switch/checkbox/radio/slider/menuitem/option/combobox/link) has an accessible name (aria-label/labelledby, `<label>`, content, title, alt); interactive canvas groups get their text or a generic name;
* keyboard: Tab reaches controls; focus never escapes to the host page unexpectedly; every `:focus-visible` stop shows a visible indicator (own outline/shadow, or a `:focus-within` container for the combobox pattern);
* contrast: WCAG ratio of each text run against its effective opaque background (AA 4.5, large text 3.0); gradients and images are skipped (reported as not computable); non-text states (rating stars) checked at ≥ 3:1 where surfaced;
* images have `alt`; modal: `role=dialog`, `aria-modal`, accessible name, focus moved inside, Escape closes and never reaches the host; host high contrast is imposed from outside;
* design-time report `accessibilityReport()` (names, contrast, heading structure) in jsdom.
Findings fixed while building the audit: unnamed interactive canvas shapes; default palette and theme tokens below AA (blue/green/red/orange/yellow/indigo/muted/warn/info); combobox focus ring only on `:focus`; rating stars at 1.24:1; several examples with failing author colors.

## What this does NOT establish
Automated checks cover a minority of WCAG success criteria. Not covered: real screen-reader output and reading order, speech/voice control, zoom/reflow at 200–400 %, text spacing overrides, Windows High Contrast / forced-colors on a real OS, reduced-motion on real systems, touch target sizes, live-region announcements (`role=alert`), gradient/image backgrounds, dark theme contrast (palette values are tuned for light; dark keeps ≥ 3:1 non-text), cognitive criteria. **No claim of WCAG conformance is made.** Assistive technology was not available in this environment (no screen reader installed in the headless setup).

## Manual validation protocol (PENDING — to be executed by a person; record results in the table below)
Environments (minimum): NVDA + Firefox and NVDA + Chrome (Windows); JAWS + Chrome (Windows, if licensed); VoiceOver + Safari (macOS and iOS); TalkBack + Chrome (Android); Orca + Firefox (Linux). Use the playground (`npm run dev`, Labs → Isolation lab) and the messaging reference integration (`createMessagingSurface`).

For each environment, test these documents: `examples/calculator.mdx2`, `examples/forms-advanced.mdx2`, `examples/controlled-modals.mdx2`, `examples/multiselect.mdx2`, `examples/service-orders.mdx2`, `examples/style/14-alto-contraste-e-execucao-isolada.mdx2`, both normally and **inside the isolated iframe**.

| # | Check | Pass criterion |
|---|---|---|
| 1 | Reading order (browse mode) | content is read in visual order; the iframe has an announced title/name and can be entered/exited |
| 2 | Controls | each control announces role, name, state (checked/selected/expanded/invalid/disabled) and value |
| 3 | Forms | labels, required, helper and error text are announced; errors announced when they appear (`role=alert`) |
| 4 | Modal / drawer | focus moves in, is announced as dialog with its name, Escape closes, focus returns to the opener, background is not reachable |
| 5 | Combobox / multiselect | active option announced while arrowing; chip removal announced |
| 6 | Tabs / accordion / menu | arrow-key navigation, selected state announced |
| 7 | Canvas / charts | name and a text alternative exist; interactive shapes are operable by keyboard |
| 8 | Locked document | locked/disabled state is announced and no control is falsely announced as actionable |
| 9 | Host chrome vs document | the host's sender/unlock/report controls are distinguishable from document content |
| 10 | Zoom 200 % and 400 % | no loss of content or function; no horizontal scroll for text |
| 11 | OS high contrast / forced-colors | content readable; focus visible |
| 12 | Reduced motion | animations stop |

Record: engine/AT/version/OS, document, check #, pass/fail, notes, tester, date. A failure opens an issue; Phase 2.6 classifies assistive-technology verification as **PENDING (external)** until the table is filled.
