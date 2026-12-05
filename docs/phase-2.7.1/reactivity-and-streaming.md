# Reactivity audit and streaming robustness (Phase 2.7.1, Stage D)

## Reactivity model (local only)
* State lives in one `Store` per document instance (`@state`, `@computed`); expressions record the variables they read, so only the affected parts re-resolve (node cache keyed by dependencies, `stats.hits/misses`).
* Writes come from three places only: the document's own actions (`click=n += 1`), bound controls (`bind=`), and host calls on the instance. In the isolated mode the Worker owns the state; the guest holds an *optimistic* copy of a binding until the Worker acknowledges (`ack`/`cseq`).
* There is no shared or distributed state, no CRDT, no multi-user merge and no document-defined controller code: this phase adds none (non-goals).

## Defects found and fixed in this phase
| # | Defect | Effect | Fix |
|---|---|---|---|
| 1 | render version could repeat after optimistic writes | React skipped a commit: Escape did nothing after typing | strictly increasing version (ADR-2.7.1-01) |
| 2 | optimistic write mutated nodes in place | memoized subtrees never re-rendered; keystrokes lost in bursts | immutable path update (ADR-2.7.1-01) |
| 3 | no focus restore when an overlay closed | Escape stopped working in the outer modal after closing an inner one | focus returns to the opener |

## Robustness tests (Chromium, Firefox, WebKit; no sleeps)
`tests/browser/escape.test.ts`: Escape right after typing (×5); after a 10- and a 60-keystroke burst with no keystroke lost; after a focus change; while the host streams `update()` every 20 ms; nested modals (innermost first).
Not measured in this phase: sustained streaming throughput numbers beyond Phase 2.7's `benchmarks/phase27-perf.ts`; a new measured series belongs to the Stage G performance run.

## Runtime modularization
Evaluated in `bundle-audit.md`: not adopted (no measurable benefit; adds a loading surface). Budgets unchanged.
