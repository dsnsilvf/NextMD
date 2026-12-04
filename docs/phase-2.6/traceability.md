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

## Final status (Phase 2.6 completion pass)
| ID | Status | Evidence / residual |
|---|---|---|
| R01 | IMPLEMENTED | this file |
| R02 | IMPLEMENTED | threat-model-2.6.md + addendum; adversarial-review.md |
| R03 | IMPLEMENTED | Worker (ADR-2.6-9); browser W-limits in 3 engines; uncooperative kill. Residual: renderer main thread (Firefox/WebKit) |
| R04 | IMPLEMENTED | taxonomy ADR-2.6-13; deterministic limits + watchdogs + budgets; tests/browser/exhaustion.test.ts. No real-time guarantee claimed |
| R05 | IMPLEMENTED | sandbox/CSP verified in Chromium, Firefox, WebKit |
| R06 | IMPLEMENTED | secure default, `renderMode`, `renderTrust` gate, `legacyUnrestricted` deprecated (ADR-2.6-11); tests/isolation-default |
| R07 | IMPLEMENTED | protocol.ts; fuzz in node + against a real guest (3 engines) |
| R08 | IMPLEMENTED | broker.ts; capability fuzz with positive control; mutation-killed |
| R09 | IMPLEMENTED | one ResourceBroker in core for both modes (ADR-2.6-10); tests/resource-unified; fuzz with URL-parser oracle |
| R10 | IMPLEMENTED | token chain ≤16, style layers ≤64, defs ≤600, themes ≤20, tokens ≤500; tests/style/limits |
| R11 | IMPLEMENTED | extend/replace/unstyled observable (Chromium, jsdom); still CSS-class based, documented |
| R12 | PARTIALLY_IMPLEMENTED | universal props typed/limited; no per-component audit of every prop combination |
| R13 | IMPLEMENTED | `@anchor`, clipped surfaces; overlays/focus verified in 3 engines (modal focus, Escape, no key leak) |
| R14 | IMPLEMENTED | geometry + limits + hit-test; fuzz; regression fixed (geometry-regression.md). 5000-item stress not done |
| R15 | IMPLEMENTED | tests/slots |
| R16 | IMPLEMENTED | contrast/name diagnostics, host high contrast, focus/Escape/keyboard/aria snapshot in 3 engines. No screen-reader testing |
| R17 | PARTIALLY_IMPLEMENTED | inspectStyle/inspectPrivileged; per-node budget consumption and reactive dependencies not exposed |
| R18 | IMPLEMENTED | lifecycle, lazy/budget, 60-doc cycles, multi-document messaging benchmark |
| R19 | IMPLEMENTED | 4 labs on public SDK; tests/labs (found and fixed a real crash); explicit trusted profile |
| R20 | IMPLEMENTED | 14 examples render in sandbox in 3 engines |
| R21 | IMPLEMENTED | `npm run test:browsers` (Chromium, Firefox, WebKit) |
| R22 | IMPLEMENTED | fuzz: style/geometry/path/layout/capabilities/resources/events/protocol + real guest; seeds in report. Evidence = absence of failures for these generators |
| R23 | PARTIALLY_IMPLEMENTED | benchmarks per engine/mode (init, suspend, resume, destroy, frames, multi-document); heap only Chromium host heap (inconclusive); tokenizers: OpenAI o200k/cl100k and legacy Claude tokenizer only — no official tokenizer for current Claude models, so token counts for Claude 5 are unknown |
| R24 | BLOCKED (needs maintainer decision) | check:bundle fails against original budget; proposal in bundle-analysis.md; budget file untouched |
| R25 | IMPLEMENTED | contracts.ts, tests/contracts |
| R26 | IMPLEMENTED | ADR-2.6-1…13, spec §30, isolation guide, threat model, this matrix, report |

## Update — final acceptance pass
| ID | Status | Evidence |
|---|---|---|
| R12 | IMPLEMENTED | `tests/universal-props-audit.test.tsx`: every registered component × every universal prop × hostile values (no throw, no script/handler/javascript: URL, bounded DOM, all combinations executed) |
| R17 | IMPLEMENTED | `inspectStyle().reactive` = reactive dependencies + per-node steps/nodes vs limits; `tests/introspect-reactive.test.tsx` (static node depends on nothing; heavier node costs more; deps follow state changes) |
| R23 | PARTIALLY_IMPLEMENTED (external/authorization limits) | memory benchmarks implemented with PSS/CDP/controls in 3 engines (`memory.md`); **open:** boundedness on Firefox/WebKit not established; official Claude token counts need an API key/network (`tokens-official.ts`, not run) |
| R24 | IMPLEMENTED | approved per-module/aggregate budgets enforced by `check:bundle`; ADR-2.6-14; methodology in `bundle-analysis.md` |
| R04/R13/R18 (renderer) | IMPLEMENTED | `renderer-limits.md`, ADR-2.6-15, `tests/browser/renderer-limits.test.ts`, geometry 5000 stress |
| R16 | IMPLEMENTED (automated) / PENDING (assistive technology) | `a11y-audit-*.md`, `a11y-manual-protocol.md` |
| R21 | IMPLEMENTED | 3 engines on the dev machine and in the official image |
