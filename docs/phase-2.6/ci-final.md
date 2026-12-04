# Final CI (after the last code change) — log: `ci-final.log`
| Step | Result |
|---|---|
| typecheck | pass |
| unit/DOM/integration/security/bounded fuzz (`vitest run`, browser suites excluded) | **64 files, 692 tests, 0 failures** |
| build | pass |
| `check:bundle` with the approved budgets | pass (host 230.4/240, isolated 13.6/15, guest 170.9/180, worker 87.2/92, untrusted aggregate 271.8/285, trusted aggregate 238.4/248, playground JS 645.8/690, CSS 8.1/9 KiB gz) |
| `npm audit --omit=dev --audit-level=high` | pass |
| fuzzers, seeds 1, 777, 31337, 20261203, 20261204 × 1500 runs | 6 files / 24 tests pass on every seed |
| mutation smoke (7 guards) | 7/7 killed |
| browsers on the dev machine | Chromium 89/89; Firefox 88 + 1 skipped; WebKit (substituted libs) 88 + 1 skipped |
| **browsers in the official Playwright image (Ubuntu 24.04, no substitutions)** | **Chromium 89/89; Firefox 88 + 1 skipped; WebKit 88 + 1 skipped** |
| benchmarks | `isolated-modes final`, `phase26 final` executed; memory, geometry-stress, bundle results committed under `benchmarks/results/` |
The skipped test is Chromium-only by design (an iframe main-thread spin freezes the host in Firefox/WebKit; covered there by the Worker test). Not run from here: the GitHub `browsers` workflow, `tokens-official.ts`.
Changes made because of this run: `vitest.config.ts` now excludes `tests/browser` unless `NMD_BROWSER` is set (timing-sensitive suites no longer compete with unit/fuzz workers; run them with `npm run test:browsers`) and `testTimeout` is 30 s.
