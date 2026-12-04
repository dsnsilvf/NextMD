# Renderer resource limits, backpressure and the 5000-item geometry stress (Phase 2.6)

**What this is:** mechanisms that *bound the work* the renderer (shell main thread) accepts, so that availability risks remain tolerable. **What this is not:** a way to interrupt a blocked thread. The browser gives no such guarantee: a main thread stuck in a long synchronous task cannot be preempted by a watchdog running on that same thread, and in Firefox and WebKit the iframe shares the host's thread budget (measured: ≈2.5 s host freeze for a spinning shell). The only uncooperative remedy is for the host to remove the iframe from a thread that is still alive — impossible if that thread is the blocked one. These limits therefore reduce the probability and size of stalls; they do not rule them out.

## Mechanisms (all host-controlled; documents can neither read nor change them)
| Concern | Mechanism | Where | Default | Configure |
|---|---|---|---|---|
| Render work per update | Worker→shell **admission control**: a tree over a limit is rejected, the last good tree stays, violation `render-limit:<kind>` | shell `checkTree` (iterative, cycle-safe, stops early) | nodes 20000, depth 120 | `GuestConfig.render.{maxNodes,maxDepth}` |
| Style complexity | declarations per node / in total | `checkTree` | 400 / 150 000 | `render.{maxDeclsPerNode,maxStyleDecls}` |
| Geometry | items per `@canvas` (guard) and per `buildScene` (fail-closed above the limit, one diagnostic) | shell guard + canvas | 5000 | `render.maxCanvasItems`, `limits.maxCanvasItems` (HostLimits) |
| Animations | simultaneously animated shapes per canvas (rest drawn static); `animation` permission off ⇒ 0 | canvas + gate | 100 | `render.maxAnimatedShapes`, `limits.maxAnimatedShapes` |
| Deep layouts | parser depth (40), runtime component depth (24), shell tree depth | parser/runtime/guard | see left | HostLimits / `render.maxDepth` |
| Update frequency | Worker emits ≤ N trees/s (leading edge immediate, trailing edge carries the latest state; intermediate states dropped, never queued) | Worker | 30/s | `render.maxTreesPerSecond` |
| **Backpressure** | at most `maxInflight` unacknowledged trees; the shell acks every tree (committed, superseded or rejected) | Worker ⇄ shell | 2 | `render.maxInflight` |
| Coalescing | shell commits only the newest queued tree per macrotask | shell | always | — |
| Patches / updates from the host | `update()` coalesced to the newest source (≤ `maxUpdatesPerSecond`); `patch()` queued ≤ `maxQueuedPatches`, overflow dropped and reported (`host:patch-queue-full`) | parent | 20/s; 60/s, queue 200 | `createIsolatedView` options |
| Concurrent documents | `LiveBudget` (evicts to static preview), lazy mounting | parent | 8 | `new LiveBudget(max)` |
| Cancellation | superseded trees are never rendered; `terminate()` removes the iframe and clears timers/queues | shell/parent | — | — |

Surface presets also cap nodes (`inline` 600, `panel` 3000, `canvas` 4000, `application` 10 000): a 5000-item canvas needs an `application` surface or a raised host limit — the stress below uses `application`. Host→guest messages are capped at 256 KiB, so large drawings should be generated with `@for`, not expanded in source.

Considered and **not** done: chunked/incremental React rendering (React concurrent rendering cannot interrupt a single synchronous component, and `useSyncExternalStore` — used by the renderer — forces synchronous commits); rendering canvases to `<canvas>`/OffscreenCanvas in a Worker (would change the renderer's output model; out of scope for this phase). Both are recorded as options if the residual risk must shrink further.

## 5000-item geometry stress
Reproduce: `node --expose-gc --import tsx benchmarks/geometry-stress.ts v2.6` (Node, no DOM), `NMD_BROWSER=<engine> npx vitest run tests/browser/geometry-stress.test.ts` (writes `benchmarks/results/geometry-stress-browser-<engine>.md`). Results are for one headless machine; **they are not a 60 fps guarantee**.

* **Node (build costs):** 5000 simple shapes: buildScene ≈ 3.7 ms + vnode ≈ 9 ms; 5000 complex (stars, rings, arcs, 20-segment paths, n-gons, sectors, dashes): ≈ 21 ms + 5 ms; clipped (30 shared clips): ≈ 4 ms + 10 ms; hit-test ≈ 50 µs per query over 5000 items (hit and miss); reactive update of all 5000 items ≈ 46 ms per state change (Worker-side resolve + scene + vnode).
* **Browser (inside the sandbox, rAF):** every *static* scenario renders all 5000 shapes with a steady 16–17 ms frame interval in all three engines after the first paint; the first paint blocks the host for ≈ 40–50 ms (Chromium, out of process) and ≈ 70–120 ms (Firefox/WebKit, shared thread). The **reactive 5000-shape scene at a 30 Hz timer** cannot keep up: shell frame interval ≈ 22 ms (Chromium), ≈ 27 ms (WebKit), ≈ 100 ms (Firefox, ≈ 10 fps) — backpressure turns the overload into a lower effective update rate instead of a growing queue; host gaps stay ≤ 110 ms. After `terminate()` the host recovers (≤ 20 ms gap) in all engines and no iframe remains.
* **Adaptive policy (predictable, host-configurable):** the effective tree rate is `min(maxTreesPerSecond, 1 / (Worker cost + shell render cost))` because at most `maxInflight` trees are outstanding. Hosts with weak clients should lower `maxTreesPerSecond`, `maxCanvasItems` and `maxAnimatedShapes`, or the live-document budget; nothing adapts silently to wall-clock performance.
* **Findings fixed during the stress:** shapes sharing a clip/mask target now share one definition (the limit of 32 counts *distinct* definitions; previously 150 users of 30 clips exceeded it and emitted 100+ identical diagnostics); limit diagnostics are reported once.

## Residual risks inherent to the platform
* A pathological but *legal* tree (≤ limits) can still cost tens to hundreds of ms of shell main-thread time per update; on Firefox/WebKit that time is also host time.
* A compromised shell (renderer bug) is not constrained by its own guard; only removing the iframe from the host can stop it, and only if the host thread is responsive.
* Memory retention after destroy on Firefox/WebKit (see `docs/phase-2.6/memory.md`).
