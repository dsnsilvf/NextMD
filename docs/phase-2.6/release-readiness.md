# Release readiness — Phase 2.6 (kept separate on purpose)

| Dimension | Status | Basis | What is missing |
|---|---|---|---|
| **1. Implementation completion** | COMPLETE for the engineering scope of this phase, with named exceptions: R12/R17 complete; R23 memory on Firefox/WebKit and official-tokenizer counts open | traceability matrix; code on branch `phase-2.6-isolation` | see "Open items" |
| **2. Automated verification** | PASSED (see `docs/phase-2.6/ci-final.md`): typecheck, unit/DOM/integration/fuzz tests, 3-engine browser suites, bundle budgets (new), audit | CI log, seeds 1/777/31337/20261203/20261204 × 1500 runs, mutation smoke 7/7 | automated tests prove absence of failures for the generators/scenarios used, not absence of defects |
| **3. Cross-platform compatibility** | Chromium, Firefox and WebKit verified **in the official Playwright image (Ubuntu 24.04)** and on the dev machine; GitHub workflow provided | `browsers-docker.log`, `browser-verification.md` | no macOS/Windows/iOS/Android runs; no real-device WebKit/Safari; the GitHub workflow was not executed from this machine |
| **4. Readiness for controlled experimentation** | **READY** with first-party or invited users and the isolated backend, `LiveBudget` set, host chrome outside the iframe, server-side validation of emitted events | threat model, isolation guide, reference integration, exhaustion + stress results | host must follow `docs/security/isolation.md` |
| **5. Readiness for production with third-party content** | **NOT READY** | independent audit missing; assistive-technology validation pending; Firefox/WebKit renderer stall risk and memory retention unbounded-ness not excluded; no long-run soak; no real-user telemetry | see release gates |
| **6. Independent audit** | **NOT DONE — remains a release gate** | The internal adversarial review (`adversarial-review.md`) is a self-review and **does not substitute** for it | external security review of: sandbox/CSP/Worker configuration, broker + protocol, resource broker (SSRF/DNS rebinding in host resolvers), message-size/rate limits, renderer limits |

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
