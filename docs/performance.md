# Performance, stress and methodology (Phase 2.3)

Everything here was MEASURED on one machine (Intel i5-13420H ×12, 15.3 GiB, Linux, Node v26.13.1, Chromium 152 inside the Claude desktop app) in one session. The machine was not isolated: run-to-run variation of the same code is **±15–30 %** on the multi-millisecond cells (see the two runs below). Differences smaller than that are not claims. Raw outputs: `benchmarks/results/`.

## Method
* `benchmarks/runtime.ts` (runtime stages, no DOM): 5 warm-up calls, 40 timed calls (15 for the 500-item cases), median / p95 / p99. Stages are separate: parse · link+validate (= compile − parse) · first resolve · update · patch · interaction. Workloads are the *same generators* as `benchmarks/run.ts` (so they match `baseline-phase-2.2.md`).
* **2.2 vs 2.3 were run on the same machine in the same session, interleaved (2.2, 2.3, 2.2, 2.3)**, by checking the 2.2 commit out into a git worktree and running the identical script against it. Nothing in the workloads was changed.
* `benchmarks/streaming.ts` (parser only): fixed generated documents, seeded chunking (1-char / 1–24 chars / interrupted at 60 %), per-write p95/p99/max; cases whose first run exceeds 1.5 s are measured once.
* `benchmarks/tokens.ts`: real tokenizers (o200k, cl100k, and `@anthropic-ai/tokenizer` — the Claude 1/2 tokenizer, a *proxy*: current Claude tokenizers are not public).
* Runtime and browser numbers are never mixed. Browser numbers come from the production build of `apps/playground/lab.html`.
* CI runs none of the timing benchmarks (noisy runners); it runs tests, bounded fuzz, bundle-size and audit. Benchmarks run nightly (`.github/workflows/nightly.yml`).

## 1. Runtime: 2.2 vs 2.3 (median / p95 ms; two runs each)

| cell (500 cards, 108 KiB) | 2.2 run1 | 2.2 run2 | 2.3 run1 | 2.3 run2 |
|---|---|---|---|---|
| parse | 9.4 / 15.1 | 7.6 / 10.5 | 7.9 / 11.8 | 10.0 / 14.4 |
| compile (parse+link+validate) | 20.4 / 26.9 | 24.1 / 36.6 | 21.1 / 26.6 | 24.8 / 29.0 |
| first resolve | 24.9 / 30.4 | 24.1 / 32.9 | 24.3 / 32.2 | 25.5 / 32.8 |
| update, all nodes depend | 24.0 / 46.6 | 19.0 / 32.8 | 15.6 / 18.9 | 26.0 / 36.9 |
| update, nothing depends | 0.003 | 0.001 | 0.002 | 0.002 |
| @patch by id + re-render | 13.9 / 23.3 | 10.1 / 12.9 | 10.7 / 13.5 | 12.4 / 17.7 |

**Reading:** no difference outside the run-to-run noise. 2.3 added work in the validator (static types, ~+2.5 ms per 500 cards before optimization; after caching/short-circuiting, `validate()` alone measured 10.6 ms vs 10.0 ms for 2.2, a ~5 % cost) and in resolution (operation budget, layout clamps); neither is visible above the noise in the table. A first 2.3 run *before* the validator optimization showed compile 22.0–23.0 vs 17.8–18.3 ms; that regression was real and was removed, not hidden.

Service-orders prototype (500 orders): first render 47–79 ms (2.2) vs 45–70 ms (2.3); one order changed 1.35–2.7 ms vs 1.4–3.7 ms; toggling an unrelated flag 15–25 µs vs 14–18 µs. The 500-order first-render cell varied more *within* a version (47→79 ms) than between versions.

### Memory (JS heap, forced GC; no DOM)
| | 2.2 | 2.3 |
|---|---|---|
| per live instance (calculator, rendered) | 57.5–57.6 KiB | 58.3 KiB (+1 %) |
| heap after destroying 200 instances | ≈ baseline (−0.3…−0.9 %) | ≈ baseline |
| **2000 create/render/destroy cycles** | **+69 481 KiB (35.6 KB per cycle)** | **+185 KiB (94 B per cycle)** |

The last row is a **leak that existed in 2.2 and was found by this benchmark**: `NextMD.create()` registered every instance in a map and `instance.destroy()` never removed it, so a host that destroyed instances itself (the natural usage) retained all of them. Fixed (`release` hook); regression test `tests/phase23-perf.test.ts` ("lifecycle") and `tests/lifecycle-memory.test.tsx`.

## 2. Streaming parser (parser only)

Diagnosis (documented 2.2 limit, reproduced first): the incremental parser committed only **top-level** items; a document that is one `@grid` with hundreds of children re-parsed the whole open item on every chunk (O(n²)) — 2.2 measured 1.0× vs naive. Fix: closed blocks (followed by a complete line that cannot belong to them) are memoized at any depth, keyed by absolute line and context, keeping node identity; markdown runs likewise; `@if` chains are excluded (a later `@else` mutates them). While fixing it, a second, older bug surfaced through fuzzing: a code fence opened inside an indented block and "closed" at a lower indent made the incremental result differ from a full parse; fixed (fence-owner tracking) and fuzzed.

| document | chunking | before (ms) | after (ms) | per-write p95 before→after | max write before→after |
|---|---|---:|---:|---|---|
| 1 @grid, 300 children (19.6 KB) | 1 char | 14 871 (1 run) | 766 | 1.46 → 0.07 ms | 6.8 → 1.5 ms |
| 1 @grid, 300 children | 1–24 chars | 1 138 | 71 | 1.41 → 0.07 | 2.6 → 1.0 |
| 1 @grid, 800 children (39.8 KB) | 1 char | 50 287 (1 run) | 3 413 | 2.45 → 0.16 | 7.8 → 1.1 |
| 1 @grid, 800 children | 1–24 chars | 4 060 | 269 | 2.45 → 0.15 | 4.8 → 0.6 |
| 100 flat top-level cards | 1–24 chars | 6 | 7 | same | same |
| 24-level nesting | 1 char | 172 | 147 | | |
| markdown-heavy under one @card | 1 char | 521 | 277 | | |
| service-orders / dashboard / modules | any | ≤ 11 | ≤ 9 | | |

~15–19× on single-top-level documents, no change on flat ones (they were already linear). **Residual:** per-write cost is still linear in the number of *siblings at the open nesting levels* (each is a cheap memo hit): 800 children with 1-char chunks still totals 3.4 s (0.16 ms p95 per write). Real LLM chunks are ~4 chars, i.e. the "1–24 chars" rows. The naive column of the run shows what a host without the incremental parser pays (4.5 s for the same document).
Guards: `tests/phase23-perf.test.ts` (node identity of closed children across writes; memo size; resolver cache hits while streaming — deterministic, no timings) and the fuzz property "every intermediate snapshot equals a full streaming parse of the prefix".

## 3. Browser stress: a conversation of N messages (production build, real Chromium)

Each message = its own document + own React root: card, metric, 3-bar chart, input, button, badge, markdown with `{{ }}`, `@if` (51 DOM nodes). One instance per message, `suspend`/`offscreen` as noted. `mountMs` is the *synchronous* cost of creating + mounting all N in one loop (a worse case than messages arriving one by one).

| N | variant | mount total | per message | DOM nodes | first style+layout | click → DOM updated | style+layout per scroll step (median / max) | long tasks (count, max) | unmount all |
|---:|---|---:|---:|---:|---:|---:|---|---|---:|
| 10 | plain | 14 ms | 1.4 ms | 519 | 3.6 ms | 0.4 ms | 0.1 / 0.3 ms | 0 | 1 ms |
| 50 | plain | 41 ms | 0.8 ms | 2 559 | 19 ms | 0.6 ms | 0.5 / 0.7 ms | 1 (60 ms) | 2 ms |
| 100 | plain | 105 ms | 1.1 ms | 5 109 | 32 ms | 0.7 ms | 1.1 / 2.3 ms | 2 (137 ms) | 6 ms |
| 500 | plain | 377 ms | 0.75 ms | 25 509 | 150 ms | 0.7 ms | 6.7 / 8.8 ms | 2 (527 ms) | 25 ms |
| 500 | `offscreen="skip"` | 348 ms | 0.7 ms | 25 509 | 6 ms | 6.6 ms | 0.2 / 0.5 ms | 1 (354 ms) | 12 ms |
| 1000 | plain | 759 ms | 0.76 ms | 51 009 | 295 ms | 4.2 ms | 13 / 16 ms | 3 (1 054 ms) | 58 ms |
| 1000 | `offscreen="skip"` | 683 ms | 0.68 ms | 51 009 | 12 ms | 7.1 ms | 0.5 / 0.8 ms | 1 (694 ms) | 29 ms |

* After unmounting everything, the DOM returns to the page skeleton (9 nodes) and the host registry to 0 instances in every run.
* `offscreen="skip"` (CSS `content-visibility:auto`) removes ~98 % of the layout cost of off-screen messages (first layout 295 → 12 ms at 1000; per-scroll-step layout 13 → 0.5 ms) at the price of clipping popovers that extend outside the message box (documented on the prop). Interaction in a skipped message pays one layout of that message (≈ 5–7 ms).
* `autoSuspend` verified with 60 messages in a 400 px scroller: 56 suspended while off-screen, the last one resumed when scrolled into view, 0 suspended after unmount.
* **Not measured, because this environment cannot:** real scroll FPS / frame times and paint cost (the Browser pane throttled `requestAnimationFrame` to ~3 Hz, so a frame-rate figure would be fiction; style+layout cost per scroll step is reported as a proxy and excludes paint/compositing); reliable heap numbers (no forced GC in the page — the heap columns in the raw run are uncollected deltas and are not quoted); memory recovery in the browser beyond the DOM/registry counts. Re-run `window.__stress(N, variant)` (see `apps/playground/src/lab.tsx`) on a real display for these.
* The long tasks are the synchronous 1000-message loop itself. A host should mount messages as they arrive (≈ 0.7–1.4 ms each) or batch them over frames; the numbers show no single message needs more than a few ms.

## 4. Web Workers: evaluated, not implemented
`benchmarks/worker-eval.ts` (node `worker_threads`, same structured clone as browsers), service-orders prototype:

| orders | compute (compile+resolve) | tree size | deserialize on main | main-thread saving |
|---:|---:|---:|---:|---:|
| 5 | 3.3 ms | 15 KiB | 0.11 ms | 97 % |
| 100 | 14.4 ms | 204 KiB | 1.34 ms | 91 % |
| 500 | 50.6 ms | 1 006 KiB | 6.6 ms | 87 % |
| 2000 | 150.5 ms | 3 098 KiB | 27.4 ms | 82 % |

The benefit is real only for rare large documents (> ~100 rows) and is bounded by the DOM/React work, which a worker does not remove. The costs are structural: functions (actions, bindings) cannot be posted, so every interaction becomes an RPC and **controlled inputs become asynchronous** (caret jumps, dropped keystrokes); two state copies to keep consistent; a bigger API surface. Typical messages compute in < 3 ms. Decision: no worker in the product; the resource and operation budgets bound the worst case instead. A Worker is also not a security boundary (the runtime already has no ambient authority); it would only isolate CPU. Hosts that need a hard wall-clock bound can run `compile()` + `validate` for untrusted drafts in their own worker today (pure functions).

## 5. Tokens (real tokenizers; `benchmarks/results/tokens.md`)
* **chars/4 underestimates real token counts by 15–17 % for NextMD documents** (calculator: 208 estimated vs 251 o200k / 255 cl100k / 267 claude-legacy). The earlier "≈ tokens" columns were therefore low in absolute terms; ratios between formats were unaffected in order of magnitude.
* Calculator: NextMD 251 · MDX sample 419 · JSON-tree sample 526 tokens (o200k) → 0.60× / 0.48× (hand-written approximations of the other formats, see `benchmarks/samples/README.md`).
* Tokens per component across the 22 examples: median ≈ 20 (7.7 for `modules`, 57 for the data-heavy `external-states`).
* Capability catalog (the teaching prompt): basic 1 024 · interactive 2 025 · full 2 079 tokens (o200k) — the 2.2 doc said 780/1 559/1 601 (chars/4). Need-based catalogs (`catalog(caps, { components })`: full signatures only for the expected components, the rest by name) cost 743–1 068 tokens for dashboard/form/diagram/service-orders: **−49 % to −64 % of the full catalog**.
* Multi-step actions: `click=[a = 1, b = 2, c = 3]` is 22 tokens vs 33 for three separate handlers; no new grammar is warranted by this data.

### Not measured (needs live model generations)
Validity rate, invented properties and syntax-error rate per model, and the effect of need-based catalogs on them. The repo provides what is needed to measure it (`nextmd check --strict`, diagnostics with codes, `unknown-prop`/`unknown-component` classes) but **no generation was run**, so no number is claimed.

## 6. Engineering goals (honest status)
| goal | status |
|---|---|
| recover the 2.2 regression | The only regressions found were in 2.3's own additions (validator cost, +22 % compile) and were removed; against 2.2 the runtime is within noise. Streaming of single-top-level documents: ~15–19× faster. |
| less memory | per-instance memory unchanged (+1 %); **the create/destroy leak (35 KB/cycle) is fixed**; DOM for off-screen messages can be skipped. |
| no long tasks | A single message never produces one (≈ 1 ms). A synchronous 1000-message batch does (0.7–1.1 s); that is the host's batching decision. |
| controlled failure | operation budgets, resource timeouts/limits, rejected emits, contained overlays — see the threat model. |
| better nested streaming | done (above), residual linear-in-siblings cost documented. |
| backward compatibility | 2.2 API intact; new options are additive. Behavior changes: overlays are contained by default; `allowExternal` no longer reaches private hosts; numeric layout props are clamped; `NextMD.create()` instances leave the registry on destroy. |

## 7. Phase 2.4 — permissions, events, motion (`benchmarks/results/security-v2.4.md`, `runtime-v2.{3,4}-final-run*.md`)

Method: the 2.3 final commit (`fe13245`) was checked out into a git worktree and `benchmarks/runtime.ts` was run against it and against the current tree **interleaved on the same machine in the same session** (2.3, 2.4, 2.3, 2.4, 2.3, 2.4). `benchmarks/security.ts` (new) measures the layer itself; it has no 2.3 counterpart because the layer did not exist. Cells are medians of three runs; the files hold median / p95 / max.

| cell | 2.3 | 2.4 | reading |
|---|---|---|---|
| parse, 500 cards | 7.6 / 7.4 / 7.9 ms | 7.4 / 7.0 / 7.1 ms | no difference |
| compile (parse+link+validate) | 19.4 / 19.1 / 19.6 | 19.3 / 19.6 / 19.6 | no difference |
| first resolve, 500 cards | 22.2 / 22.6 / 25.0 | 19.0 / 18.9 / 20.1 | **faster** (see below) |
| update, all nodes depend | 16.7 / 15.9 / 18.3 | 14.6 / 15.5 / 14.8 | within noise / slightly faster |
| service-orders first render, 500 | 44.2 / 47.3 / 52.6 | 40.4 / 38.1 / 37.8 | faster |
| patch by id, 500 cards | 10.7 / 10.6 / 11.6 | 11.4 / 11.7 / 11.4 | ≈ +5 % (analysis re-run on patch) |
| heap per live instance (rendered) | 58.3 KiB | 62.2 KiB | **+6.7 %** (gate, dispatcher, meter, analysis) |
| 2000 create/render/destroy cycles | +169…188 KiB | +163…175 KiB | no leak growth |

**An intermediate regression was found and removed, not hidden.** The first 2.4 runs showed first resolve at 28.7–28.9 ms (+22 %), service-orders first render 62–64 ms (+35 %) and update +10 %. A CPU profile put it in `element()`: universal props grew from ~14 to ~55 (events + motion), and every element scanned and `delete`d all of them. Resolution now keeps a per-spec index (`propIndex`) and handles a universal prop only when the document wrote it. This also removed work that 2.3 was doing for every element, which is why 2.4 is now faster than 2.3 in those cells; the improvement is the optimization, not the security layer, which has a cost of its own (below).

### Cost of the layer itself (ns; Node 26, i5-13420H)

| operation | cost |
|---|---|
| `gate.check` (legacy / allow / allowlisted event) | 46 / 52 / 66 ns |
| `gate.check` with 5 scoped grants / ask-denied / locked-denied | 237 / 327 / 138 ns |
| `makeSafeEvent` | 136 ns |
| processed click (`n++`), no security / trusted / locked-denied | 3.9 / 4.1 / 4.7 µs (includes the re-render) |
| `emit` click | ≈ 5.0 µs |
| capability analysis, 10 / 100 / 500 cards | 0.02 / 0.17 / 0.85 ms |
| scheduler, per timer tick | 5.4–6.6 µs; 300 documents × 2 timers: 100 admitted, 10 s of virtual time = 27 ms CPU |
| create+render+destroy ×1000 (none / trusted / untrusted) | 259 / 254 / 243 ms |

A flood of clicks measures much less (≈45 ns per call) because the dispatcher drops the excess by design; `security.ts` therefore measures processed clicks on fresh instances.

### Bundle
Playground gzip JS 331.5 → 361.4 KB (+9.0 %), CSS 7.4 → 7.8 KB. About 2 400 lines of library code (permissions, gate, dispatcher, scheduler, analyzer, motion, events) plus the Security lab (~6 KB source gzip) and ten example documents (~3 KB gzip). The budget in `benchmarks/bundle-budget.json` was raised **deliberately** in the commit that adds the feature (it failed at +5 %). The library-only share was not measured separately; it is below the total.

### Not measured
Browser frame cost of keyframes/WAAPI with hundreds of animated nodes; a real-Chromium stress run of the new features (the harness exists for 2.3 but was not re-run); worker/iframe isolation (not implemented).
