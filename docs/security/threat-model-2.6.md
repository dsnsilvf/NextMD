# Threat model v2.6 (versioned)

Scope: documents `.mdx2`, external themes, props, expressions, events, state, params and referenced resources are **fully attacker-controlled**. Hosts, host policy and host UI are trusted.

## Assets
Host DOM/JS realm, cookies/storage/credentials, host origin network position, other documents' state/permissions, user attention (UI trust), CPU/memory/GPU, user-visible actions (events, navigation), future shared state (3.0).

## Trust boundaries
1. Document source ↔ parser/runtime (untrusted input).
2. Isolated context (sandboxed iframe, opaque origin) ↔ Trusted host (MessagePort protocol; every message validated).
3. Document ↔ Capability Broker (declarative requests only, deny-by-default).
4. Document ↔ Resource Broker (all external fetches mediated).
5. Document surface ↔ host chrome (identity, permissions, report, close are outside the surface).

## Attacker capabilities
Author arbitrary documents/themes; send many documents; alter documents later; time events; craft huge/deep/pathological structures; forge messages if code runs in the isolated context; observe only what the host returns.

## Scenarios → mitigations
| Scenario | Mitigation | Residual |
|---|---|---|
| Malicious doc in chat | Isolated mode: sandbox iframe, no `allow-same-origin`, CSP `default-src 'none'`, no network | browser sandbox bugs; side channels |
| Compromised external theme | Themes parsed statically (values only), protected tokens, resolved values re-validated | visual deception inside the surface |
| Doc mutated later | Permission/analysis bound to revision (2.4) | — |
| Escape surface | iframe bounds + host-clamped resize; CSS containment inside | iframe is the real boundary |
| Access host data | no shared realm in isolated mode; only broker-mediated capabilities | trusted mode shares the realm (host's choice) |
| Impersonate privileged UI | host chrome outside iframe; visible third-party framing | users may still be deceived by in-box content |
| Cross-document access | per-instance iframe+channel; instance id bound to every message | — |
| CPU/memory/GPU abuse | deterministic budgets + host watchdog that destroys the iframe | no hard CPU/GPU guarantee from the platform |
| Unauthorized external actions | Capability Broker deny-by-default, scoped grants, rate limits | host grants chosen by host |
| Parser/compiler/renderer bugs | run inside the sandbox in isolated mode; fuzzing | zero-days |
| Message manipulation | MessageChannel port owned by host, schema validation, sequence/instance ids, size caps | — |
| Shared-state/capability abuse (future) | contracts only in 2.6; authority stays with host/server | 3.0 must re-assess |

## Invariants (tested)
I1 isolated document cannot reach host `window`, `document`, cookies, storage. I2 no network request leaves the sandbox except via the Resource Broker. I3 message with wrong instance/sequence/schema is dropped and counted. I4 document policy can only narrow host policy. I5 after destroy no message is processed. I6 host chrome is never inside the document's surface.

## Assumptions
Browser enforces `sandbox`/CSP/permissions policy. Host configures a mode explicitly. Host-side resolvers (proxy) handle SSRF. Not covered: side channels, speculative-execution attacks, browser zero-days, GPU DoS.

## Addendum — Worker architecture and final review
* **New boundary:** shell ⇄ Worker (blob Worker inside the opaque iframe). The Worker has no DOM, no network (CSP inherited; probe-verified), and receives only validated messages; the shell receives only a validated tree with function stubs. Either side being killed does not require cooperation.
* **Engine asymmetry:** Firefox/WebKit run iframes on the host's process/thread budget (frozen host ≈2.5 s when the iframe main thread spins). Mitigation: interpreter in Worker; residual: renderer cost.
* **Reference integration** (`createMessagingSurface`): grants are created only from a trusted click on host UI; mapping instance→message is host-side; events outside the allowlist are denied by guest gate and again by the broker.
* **Test hooks:** `IsolatedView.__testRawPost` (host-side raw post) and `setUnsafeUnisolatedDefault` (global test switch) exist; both require host-realm code, which already holds full authority. Not reachable from documents.
* See `docs/phase-2.6/adversarial-review.md` (internal review, not an independent audit).

## Addendum — Phase 2.7 (what changed, what did not)
**Unchanged and re-verified by the full suite after the last change:** iframe `sandbox="allow-scripts"` only (browser test I1, three engines), opaque origin, broker protocol, budgets, fuzzers (28 tests, also at 2000 and 1000 runs with another seed).
**New surfaces and their controls:**
* *New grammar (`{ }` blocks):* limits `maxDepth 40`, `maxNodes 20000`, `maxLineLength 4000`, `maxBlockChildren 20000`; property-based fuzz of unbalanced/hostile input (`tests/fuzz/blocks.fuzz.test.ts`).
* *`@link`:* never navigates by itself; external destinations are requests (`link.open`), denied by default; relative references rejected; no interactive content inside links (`tests/syntax-links.test.tsx`).
* *New CSS properties and chart options:* pass the same allow-list (`safeDecl`); costly ones are clamped; hostile values (`url()`, `;}`, `</style>`) are dropped (`tests/style/new-props.test.tsx`, `tests/charts-custom.test.tsx`).
* *Responsive arguments:* surface width is rounded to 8 px and rate-limited (`surface-rate`) so resizing is neither a precise side channel nor an unbounded CPU lever.
* *`complete()` / "did you mean":* pure functions over the registry and the author's own text; they read no host state.
**Not claimed:** production readiness with hostile content. No new external penetration review was done in this phase.
