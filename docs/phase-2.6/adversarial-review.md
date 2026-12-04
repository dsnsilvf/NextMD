# Internal adversarial review — Phase 2.6 (self-review; NOT an independent audit)

Method: attack each boundary as a hostile document author, a hostile guest, and a careless integrator; then check whether the existing test would have caught the corresponding regression (mutation smoke: `docs/phase-2.6/mutation-smoke.md`, 7/7 guards killed).

| # | Attack / question | Result | Evidence |
|---|---|---|---|
| A1 | Document selects its own privileges (`@permissions`, themes, components) | requests only; grants come from host | tests/security, isolation-default |
| A2 | Untrusted runtime rendered in host DOM by mistake | refused by `NextMDView` unless explicit | tests/isolation-default.test.tsx; mutant killed |
| A3 | Guest reaches network (iframe) | blocked; host origin sees 0 requests | browser I2 (3 engines) |
| A4 | Worker reaches network | blocked; control probe reaches | browser "Worker has no network" (3 engines) |
| A5 | Forged/replayed/oversized/deep protocol messages, host→guest and guest→host | rejected, counted, fail-closed | hostile-guest test; protocol fuzz vs real guest; fuzz/security-surfaces |
| A6 | Capability without grant / wrong scope / locked / destroyed / prototype names | denied; handler never reached | fuzz capability property + positive control; mutant killed |
| A7 | Resource reference tricks (`//host`, `\\host`, userinfo, private IPs, schemes) | only absolute public https accepted | fuzz resource property with URL-parser oracle; mutants killed |
| A8 | Resource exhaustion (loops, deep layout, variants, token chains, animations, timers, repeated mount/destroy, 12 concurrent hostile docs) | bounded; host frame gaps measured; teardown leaves nothing | browser exhaustion suite (3 engines) |
| A9 | Spinning interpreter | Worker killed by shell watchdog; host unaffected in all engines | browser W-limits |
| A10 | Spinning renderer (compromised shell) | **host can freeze in Firefox/WebKit** | benchmarks/results/shell-freeze.md — accepted residual risk |
| A11 | Message impersonating host chrome | chrome is host DOM outside the iframe; iframe box is clipped | messaging browser test |
| A12 | Malformed host-supplied theme crashing the cascade | found by lab test; fixed (ignored + diagnostic) | tests/labs |
| A13 | Integrator forgets isolation | `legacyUnrestricted` warns; default profile untrusted; refusal in `NextMDView` | tests |
| A14 | Test hooks as backdoors | require host-realm code (already fully privileged); marked @internal | this review |

Known limits of the evidence: fuzzers show absence of failures for the generators used; browser tests ran on one Linux machine with headless engines (WebKit with stubbed system libraries); the frame-gap numbers are not real-time guarantees; no external audit.
