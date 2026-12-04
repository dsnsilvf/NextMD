# Memory — chromium — v2.6

13th Gen Intel(R) Core(TM) i5-13420H ×12; 2026-12-04T11:36:55.898Z. Method and measurement kinds: header of `benchmarks/memory.ts`. **PSS = DIRECT for the whole browser, INDIRECT per document.** Noise floor (3 baseline samples): ±0.5 MiB.

| state | total PSS MiB (all browser processes) | Δ vs baseline | processes | iframes (DOM) | JS heap MiB (CDP, direct) | worker targets |
|---|---:|---:|---:|---:|---|
| baseline #1 | 389.5 | +0.0 | 11 | 0 | 0.0 | 0 |
| baseline #2 | 390.0 | +0.5 | 11 | 0 | 0.0 | 0 |
| baseline #3 | 389.6 | +0.1 | 11 | 0 | 0.0 | 0 |
| 1 live document | 420.8 | +31.3 | 12 | 1 | 0.0 | 1 |
| 10 live documents | 551.0 | +161.5 | 12 | 10 | 0.0 | 10 |
| 30 live documents | 764.6 | +375.1 | 12 | 30 | 0.0 | 30 |
| 30 suspended (iframes kept) | 740.2 | +350.8 | 12 | 30 | 0.0 | 30 |
| 30 resumed | 724.2 | +334.7 | 12 | 30 | 0.0 | 30 |
| after destroying 30 | 357.9 | -31.6 | 11 | 0 | 0.0 | 0 |
| after cycle 1 (20 create+destroy) | 350.3 | -39.2 | 11 | 0 | 0.0 | 0 |
| after cycle 2 (20 create+destroy) | 349.5 | -40.0 | 11 | 0 | 0.0 | 0 |
| after cycle 3 (20 create+destroy) | 349.2 | -40.2 | 11 | 0 | 0.0 | 0 |
| after cycle 4 (20 create+destroy) | 350.2 | -39.3 | 11 | 0 | 0.0 | 0 |
| after cycle 5 (20 create+destroy) | 350.7 | -38.8 | 11 | 0 | 0.0 | 0 |
| after cycle 6 (20 create+destroy) | 343.9 | -45.6 | 11 | 0 | 0.0 | 0 |
| 25 s idle after all cycles (deferred reclamation?) | 324.1 | -65.4 | 11 | 0 | 0.0 | 0 |

* Per-document estimate (INDIRECT, Δ/N): 11.9 MiB per additional live document (between 1 and 30 live). Includes shared effects; valid only if ≫ noise floor.
* Residual after destroying 30: -31.6 MiB vs baseline.
* Growth across repeated create/destroy cycles 2–6 (20 documents each): slope -1.0 MiB per cycle (ABOVE noise floor: investigate).

## Controls (is the residual growth ours or the engine's?)
* control A: 20 sandboxed iframes with a 700 KB inert srcdoc: 336.5 → 288.1 MiB, slope -10.5 MiB/cycle
* control B: 20 sandboxed iframes each running an idle blob Worker (our worker bundle, never initialised): 289.5 → 249.2 MiB, slope -7.0 MiB/cycle
