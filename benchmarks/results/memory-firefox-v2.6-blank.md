# Memory — firefox — v2.6-blank

13th Gen Intel(R) Core(TM) i5-13420H ×12; 2026-12-04T11:41:35.862Z. Method and measurement kinds: header of `benchmarks/memory.ts`. **PSS = DIRECT for the whole browser, INDIRECT per document.** Noise floor (3 baseline samples): ±14.4 MiB.

| state | total PSS MiB (all browser processes) | Δ vs baseline | processes | iframes (DOM) | JS heap / workers |
|---|---:|---:|---:|---:|---|
| baseline #1 | 478.7 | +0.0 | 8 | 0 | n/a (no API in this engine) |
| baseline #2 | 476.3 | -2.4 | 8 | 0 | n/a (no API in this engine) |
| baseline #3 | 490.7 | +12.0 | 8 | 0 | n/a (no API in this engine) |
| 1 live document | 524.5 | +45.8 | 8 | 1 | n/a (no API in this engine) |
| 10 live documents | 797.0 | +318.4 | 8 | 10 | n/a (no API in this engine) |
| 30 live documents | 1159.2 | +680.6 | 8 | 30 | n/a (no API in this engine) |
| 30 suspended (iframes kept) | 1149.4 | +670.7 | 8 | 30 | n/a (no API in this engine) |
| 30 resumed | 1052.7 | +574.0 | 8 | 30 | n/a (no API in this engine) |
| after destroying 30 | 923.3 | +444.6 | 8 | 0 | n/a (no API in this engine) |
| after cycle 1 (20 create+destroy) | 994.9 | +516.2 | 8 | 0 | n/a (no API in this engine) |
| after cycle 2 (20 create+destroy) | 1392.2 | +913.5 | 8 | 0 | n/a (no API in this engine) |
| after cycle 3 (20 create+destroy) | 1657.2 | +1178.5 | 8 | 0 | n/a (no API in this engine) |
| after cycle 4 (20 create+destroy) | 1749.3 | +1270.6 | 8 | 0 | n/a (no API in this engine) |
| after cycle 5 (20 create+destroy) | 1704.2 | +1225.5 | 8 | 0 | n/a (no API in this engine) |
| after cycle 6 (20 create+destroy) | 1948.3 | +1469.6 | 8 | 0 | n/a (no API in this engine) |
| 25 s idle after all cycles (deferred reclamation?) | 1819.4 | +1340.7 | 8 | 0 | n/a (no API in this engine) |

* Per-document estimate (INDIRECT, Δ/N): 21.9 MiB per additional live document (between 1 and 30 live). Includes shared effects; valid only if ≫ noise floor.
* Residual after destroying 30: 444.6 MiB vs baseline.
* Growth across repeated create/destroy cycles 2–6 (20 documents each): slope +115.9 MiB per cycle (ABOVE noise floor: investigate).

## Controls (is the residual growth ours or the engine's?)
* control A: 20 sandboxed iframes with a 700 KB inert srcdoc: 1972.2 → 2658.4 MiB, slope +136.6 MiB/cycle
* control B: 20 sandboxed iframes each running an idle blob Worker (our worker bundle, never initialised): 2784.8 → 2996.4 MiB, slope +25.7 MiB/cycle
