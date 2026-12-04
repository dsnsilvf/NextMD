# Memory — webkit — v2.6

13th Gen Intel(R) Core(TM) i5-13420H ×12; 2026-12-04T11:39:50.840Z. Method and measurement kinds: header of `benchmarks/memory.ts`. **PSS = DIRECT for the whole browser, INDIRECT per document.** Noise floor (3 baseline samples): ±1.3 MiB.

| state | total PSS MiB (all browser processes) | Δ vs baseline | processes | iframes (DOM) | JS heap / workers |
|---|---:|---:|---:|---:|---|
| baseline #1 | 266.6 | +0.0 | 5 | 0 | n/a (no API in this engine) |
| baseline #2 | 265.6 | -1.0 | 5 | 0 | n/a (no API in this engine) |
| baseline #3 | 265.3 | -1.3 | 5 | 0 | n/a (no API in this engine) |
| 1 live document | 306.2 | +39.6 | 5 | 1 | n/a (no API in this engine) |
| 10 live documents | 465.3 | +198.6 | 5 | 10 | n/a (no API in this engine) |
| 30 live documents | 779.0 | +512.4 | 5 | 30 | n/a (no API in this engine) |
| 30 suspended (iframes kept) | 770.1 | +503.5 | 5 | 30 | n/a (no API in this engine) |
| 30 resumed | 749.9 | +483.2 | 5 | 30 | n/a (no API in this engine) |
| after destroying 30 | 530.4 | +263.7 | 5 | 0 | n/a (no API in this engine) |
| after cycle 1 (20 create+destroy) | 654.9 | +388.2 | 5 | 0 | n/a (no API in this engine) |
| after cycle 2 (20 create+destroy) | 816.6 | +549.9 | 5 | 0 | n/a (no API in this engine) |
| after cycle 3 (20 create+destroy) | 922.6 | +656.0 | 5 | 0 | n/a (no API in this engine) |
| after cycle 4 (20 create+destroy) | 993.2 | +726.6 | 5 | 0 | n/a (no API in this engine) |
| after cycle 5 (20 create+destroy) | 1057.3 | +790.7 | 5 | 0 | n/a (no API in this engine) |
| after cycle 6 (20 create+destroy) | 1066.7 | +800.1 | 5 | 0 | n/a (no API in this engine) |
| 25 s idle after all cycles (deferred reclamation?) | 971.6 | +705.0 | 5 | 0 | n/a (no API in this engine) |

* Per-document estimate (INDIRECT, Δ/N): 16.3 MiB per additional live document (between 1 and 30 live). Includes shared effects; valid only if ≫ noise floor.
* Residual after destroying 30: 263.7 MiB vs baseline.
* Growth across repeated create/destroy cycles 2–6 (20 documents each): slope +63.5 MiB per cycle (ABOVE noise floor: investigate).

## Controls (is the residual growth ours or the engine's?)
* control A: 20 sandboxed iframes with a 700 KB inert srcdoc: 1019.1 → 985.7 MiB, slope +18.9 MiB/cycle
* control B: 20 sandboxed iframes each running an idle blob Worker (our worker bundle, never initialised): 1007.9 → 1098.1 MiB, slope +17.6 MiB/cycle
