# Phase 2.6 — traceability matrix (living document)

Status: IMPLEMENTED | PARTIALLY_IMPLEMENTED | NOT_IMPLEMENTED | BLOCKED | NOT_VERIFIED. Updated as work lands; final state is in the report.
Audit baseline (start of 2.6, branch `phase-2.5-styling` @ c02ec26): see "Initial state".

| ID | Requirement (spec §) | Initial state | Key files | Acceptance criteria | Evidence |
|---|---|---|---|---|---|
| R01 | Repo audit + matrix (§2) | — | this file | matrix exists, kept current | this file |
| R02 | Formal threat model (§3) | partial (2.4 §3.9) | docs/security/threat-model-2.6.md | assets/boundaries/invariants/residual | doc |
| R03 | Isolated runtime, terminable (§5) | NOT_IMPLEMENTED (worker only evaluated) | host/isolated.ts | host kills runtime w/o cooperation | tests/browser |
| R04 | Deterministic limits vs watchdog (§5) | partial (op budget, gov.) | runtime/guard.ts | documented split | docs |
| R05 | Sandboxed renderer backend (§6) | NOT_IMPLEMENTED | host/isolated.ts | sandbox/CSP verified in real browser | tests/browser |
| R06 | Render modes + secure default (§7) | legacy = allow-all | host/index.ts | explicit mode; default not privileged | tests |
| R07 | Validated protocol (§8) | NOT_IMPLEMENTED | host/protocol.ts | runtime validation both directions | tests+fuzz |
| R08 | Capability Broker (§9) | partial (Gate/Permissions 2.4) | host/broker.ts | schemas, scope, rate limit, audit | tests |
| R09 | Resource Broker (§10) | partial (ResourceManager) | runtime/resources.ts, host | URL/size/redirect policy | tests |
| R10 | Style security + limits (§11) | partial | core/style.ts | structured validation, limits | tests |
| R11 | True extend/replace/unstyled (§12) | PARTIAL (CSS reset only) | renderer-react | observable in real browser | tests/browser |
| R12 | Universal props / free positioning (§13) | partial | core/registry.ts | diagnostics for invalid props | tests |
| R13 | Layouts + containment (§14) | partial | renderer-react/layout.tsx | overlay cannot escape surface | tests/browser |
| R14 | Advanced geometry (§15) | partial (shapes only) | canvas | dash/caps/joins/clip/mask/shadow/hit-test + limits | tests |
| R15 | Typed slots (§16) | NOT_IMPLEMENTED | components, runtime | validated slots | tests |
| R16 | Accessibility (§17) | NOT_IMPLEMENTED (reduced motion exists) | host/a11y.ts | contrast diagnostics, host-forced high contrast | tests |
| R17 | inspectStyle (§18) | NOT_IMPLEMENTED | host/introspect.ts | per-node origins | tests |
| R18 | Lifecycle/scalability (§19) | partial (suspend/destroy) | host | many instances, no leaks | tests |
| R19 | Playground labs (§20) | NOT_IMPLEMENTED | apps/playground | Theme/Surface/Geometry labs on real APIs | build |
| R20 | 14 examples + theme files (§21) | 6/14 | examples/style | compile+render tests | tests |
| R21 | Browser tests Chromium/Firefox/WebKit (§22) | NOT_IMPLEMENTED | tests/browser | real browsers | run logs |
| R22 | Fuzzing (§22) | parser/runtime/security only | tests/fuzz | styles/geometry/protocol/capability | run logs |
| R23 | Benchmarks + tokenizers (§23) | partial | benchmarks | reproducible | results |
| R24 | Bundle budget respected, no unilateral raise (§23) | budget raised unilaterally in 2.5 → restored | benchmarks/bundle-budget.json | check:bundle | report |
| R25 | Phase 3.0 contracts (§24) | NOT_IMPLEMENTED | core/identity.ts | ids, versioned msgs, state scopes | tests |
| R26 | Docs/ADRs/specs (§25) | partial | docs | match behaviour | docs |

## Final status (end of this execution)
| ID | Status | Evidence / gap |
|---|---|---|
| R01 | IMPLEMENTED | this file |
| R02 | IMPLEMENTED | docs/security/threat-model-2.6.md |
| R03 | PARTIALLY_IMPLEMENTED | iframe holds runtime+renderer, host terminates uncooperatively (browser test "infinite loop"); **no Worker** (ADR-2.6-1) |
| R04 | PARTIALLY_IMPLEMENTED | deterministic budgets pre-existing; watchdog added; no new compile/eval time limits |
| R05 | PARTIALLY_IMPLEMENTED | Chromium verified (tests/browser, 28 tests); Firefox/WebKit NOT_VERIFIED |
| R06 | PARTIALLY_IMPLEMENTED | secure default + `legacyUnrestricted`; no single `renderMode` option object |
| R07 | IMPLEMENTED | packages/isolated/src/protocol.ts, tests/isolated, hostile-guest browser test |
| R08 | IMPLEMENTED | broker.ts, tests/isolated; trusted-mode permissions remain the 2.4 Gate |
| R09 | PARTIALLY_IMPLEMENTED | ResourceBroker used by isolated mode; trusted mode still uses 2.4 ResourceManager |
| R10 | PARTIALLY_IMPLEMENTED | adversarial+fuzz tests; no new variant-explosion / token-chain limits |
| R11 | PARTIALLY_IMPLEMENTED | observable differences in Chromium; still a CSS reset over utility classes |
| R12 | PARTIALLY_IMPLEMENTED | `opacity` in style blocks, `@anchor`; no audit of every component's universal props |
| R13 | PARTIALLY_IMPLEMENTED | `@anchor`; overlay containment pre-existing, not re-tested in a real browser |
| R14 | PARTIALLY_IMPLEMENTED | shapes, dash/cap/join/miter, shadow, clip, mask, hit-test/bbox/distance/toLocal, limits; 5000-item cost review not done |
| R15 | IMPLEMENTED | tests/slots.test.tsx |
| R16 | PARTIALLY_IMPLEMENTED | contrast/name diagnostics, host high contrast (Chromium-tested); focus order/overlay focus not extended |
| R17 | PARTIALLY_IMPLEMENTED | inspectStyle/inspectPrivileged; no per-node budget consumption, reactive deps |
| R18 | IMPLEMENTED | lifecycle + lazy/budget browser tests |
| R19 | PARTIALLY_IMPLEMENTED | 4 labs build and typecheck; NOT exercised manually |
| R20 | IMPLEMENTED | 14 examples + 2 theme files + usage example; jsdom and Chromium sandbox tests |
| R21 | PARTIALLY_IMPLEMENTED | Chromium only |
| R22 | PARTIALLY_IMPLEMENTED | fuzz added for style/geometry/path/protocol; none for layouts, capability requests, resource refs, event payloads |
| R23 | PARTIALLY_IMPLEMENTED | phase26 + isolated benchmarks; token results with legacy Claude + OpenAI tokenizers only |
| R24 | BLOCKED | build exceeds original budget; not raised (see report) |
| R25 | IMPLEMENTED | contracts.ts, tests/contracts.test.tsx |
| R26 | PARTIALLY_IMPLEMENTED | ADRs, spec §30, styling/isolation docs; not every spec doc rewritten |
