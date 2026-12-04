# Release readiness — Phase 2.6 (kept separate on purpose)

| Dimension | Status | Basis | What is missing |
|---|---|---|---|
| **1. Implementation completion** | COMPLETE for the engineering scope of this phase, with named exceptions: R12/R17 complete; R23 memory on Firefox/WebKit and official-tokenizer counts open | traceability matrix; code on branch `phase-2.6-isolation` | see "Open items" |
| **2. Automated verification** | PASSED (see `docs/phase-2.6/ci-final.md`): typecheck, unit/DOM/integration/fuzz tests, 3-engine browser suites, bundle budgets (new), audit | CI log, seeds 1/777/31337/20261203/20261204 × 1500 runs, mutation smoke 7/7 | automated tests prove absence of failures for the generators/scenarios used, not absence of defects |
| **3. Cross-platform compatibility** | Chromium, Firefox and WebKit verified **in the official Playwright image (Ubuntu 24.04)** and on the dev machine; GitHub workflow provided | `browsers-docker.log`, `browser-verification.md` | no macOS/Windows/iOS/Android runs; no real-device WebKit/Safari; the GitHub workflow was not executed from this machine |
| **4. Readiness for controlled experimentation** | **READY** with first-party or invited users and the isolated backend, `LiveBudget` set, host chrome outside the iframe, server-side validation of emitted events | threat model, isolation guide, reference integration, exhaustion + stress results | host must follow `docs/security/isolation.md` |
| **5. Readiness for production with third-party content** | **NOT READY** | independent audit missing; assistive-technology validation pending; Firefox/WebKit renderer stall risk and memory retention unbounded-ness not excluded; no long-run soak; no real-user telemetry | see release gates |
| **6. Independent audit** | **NOT DONE — remains a release gate** | The internal adversarial review (`adversarial-review.md`) is a self-review and **does not substitute** for it | external security review of: sandbox/CSP/Worker configuration, broker + protocol, resource broker (SSRF/DNS rebinding in host resolvers), message-size/rate limits, renderer limits |

## Closing verifications (maintainer review, 2026-12-04)
1. Vitest 714 → 692 is a reorganisation, not lost coverage: test-by-test comparison of `cd6c97f` vs HEAD shows the only removals from the default run are 39 real-browser tests (isolated 30, exhaustion 2, a11y-protocol 7), which moved to the separate `npm run test:browsers` / `browsers` workflow (89 tests on Chromium); 17 new tests were added (universal-props 2, introspect-reactive 3, geometry-stress 5, render-guard 7). 714 − 39 + 17 = 692.
2. Browser suites run as their own job (`.github/workflows/browsers.yml`, triggers: pull_request, push, nightly) and cannot be skipped silently: a missing engine throws when `NMD_BROWSER` is set (`tests/browser/env.ts`), and `scripts/check-browser-run.mjs` fails the job on failures, fewer than 85 passed, more than 1 skipped (the documented I5 watchdog case on Firefox/WebKit) or any suite without a passing test. Marking the `browsers` jobs as *required* status checks is a repository setting the maintainer must apply on GitHub (not executable from here).
3. `tests/universal-props-audit.test.tsx` now has positive functional controls (benign values must take effect: opacity, visible, tooltip, transform, style rule, and a hostile value must not disable the benign one) in addition to the adversarial matrix.

## Operational risk to investigate in parallel with later phases
* **Firefox/WebKit retain memory after document destroy** (growth across create/destroy cycles; partly reproduced by inert controls in Firefox; ≈2 MiB/doc unexplained in WebKit). Boundedness is not established. Treat as an operational risk: cap churn/live documents, monitor process memory, investigate with a native WebKit soak.

## Explicit pending verification / production items
* Dark-theme contrast audit (palette tuned and audited for light; dark only checked for ≥ 3:1 non-text).
* Screen-reader / assistive-technology testing (manual protocol, PENDING).
* Long-duration (hours) soak tests on Firefox and WebKit.
* Independent security audit (release gate; internal review does not replace it).
* Production with hostile third-party content: NOT READY. No claim of absolute security.

## Release gates for production with third-party content
1. Independent security audit of the isolation architecture (item 6).
2. Manual assistive-technology pass (`a11y-manual-protocol.md`) with fixes for any failure.
3. Long-run soak (hours) on Firefox and WebKit (native WebKit/Safari, headful) showing memory plateaus under document churn, or a host-side churn cap in production.
4. Decision on the renderer-stall residual risk for Firefox/WebKit (accept, cap live documents, or move rendering off the shell main thread).
5. CI `browsers` workflow green on GitHub-hosted runners; macOS/Windows spot checks.
6. Official token counts (`benchmarks/tokens-official.ts`) if token cost claims are published.
7. Production configuration review per `docs/security/isolation.md` (server-side validation of events, resolver SSRF controls, CSP of the host page, asset caching).

## Open items (honest list)
* R23: memory boundedness on Firefox/WebKit not established (engine retention partly reproduced by inert controls; ≈2 MiB/doc unexplained in WebKit); official Claude token counts not obtained (needs key/network authorization).
* Screen-reader/AT verification pending (external).
* Renderer main-thread stalls cannot be preempted by design (platform limit); mitigated, not eliminated.
