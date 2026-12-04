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
