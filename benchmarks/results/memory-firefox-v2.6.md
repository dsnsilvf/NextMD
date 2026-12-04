# Memory — firefox — v2.6

13th Gen Intel(R) Core(TM) i5-13420H ×12; 2026-12-04T11:38:24.505Z. Method and measurement kinds: header of `benchmarks/memory.ts`. **PSS = DIRECT for the whole browser, INDIRECT per document.** Noise floor (3 baseline samples): ±14.3 MiB.

| state | total PSS MiB (all browser processes) | Δ vs baseline | processes | iframes (DOM) | JS heap / workers |
|---|---:|---:|---:|---:|---|
| baseline #1 | 481.8 | +0.0 | 8 | 0 | n/a (no API in this engine) |
| baseline #2 | 479.8 | -1.9 | 8 | 0 | n/a (no API in this engine) |
| baseline #3 | 494.1 | +12.3 | 8 | 0 | n/a (no API in this engine) |
| 1 live document | 527.7 | +45.9 | 8 | 1 | n/a (no API in this engine) |
| 10 live documents | 804.0 | +322.2 | 8 | 10 | n/a (no API in this engine) |
| 30 live documents | 1169.3 | +687.5 | 8 | 30 | n/a (no API in this engine) |
| 30 suspended (iframes kept) | 1161.4 | +679.6 | 8 | 30 | n/a (no API in this engine) |
| 30 resumed | 1065.5 | +583.8 | 8 | 30 | n/a (no API in this engine) |
| after destroying 30 | 979.7 | +497.9 | 8 | 0 | n/a (no API in this engine) |
| after cycle 1 (20 create+destroy) | 1154.2 | +672.4 | 8 | 0 | n/a (no API in this engine) |
| after cycle 2 (20 create+destroy) | 1443.2 | +961.4 | 8 | 0 | n/a (no API in this engine) |
| after cycle 3 (20 create+destroy) | 1669.9 | +1188.1 | 8 | 0 | n/a (no API in this engine) |
| after cycle 4 (20 create+destroy) | 1754.7 | +1273.0 | 8 | 0 | n/a (no API in this engine) |
| after cycle 5 (20 create+destroy) | 2009.8 | +1528.0 | 8 | 0 | n/a (no API in this engine) |
| after cycle 6 (20 create+destroy) | 1958.8 | +1477.1 | 8 | 0 | n/a (no API in this engine) |
| 25 s idle after all cycles (deferred reclamation?) | 1710.4 | +1228.6 | 8 | 0 | n/a (no API in this engine) |

* Per-document estimate (INDIRECT, Δ/N): 22.1 MiB per additional live document (between 1 and 30 live). Includes shared effects; valid only if ≫ noise floor.
* Residual after destroying 30: 497.9 MiB vs baseline.
* Growth across repeated create/destroy cycles 2–6 (20 documents each): slope +137.1 MiB per cycle (ABOVE noise floor: investigate).

## Controls (is the residual growth ours or the engine's?)
* control A: 20 sandboxed iframes with a 700 KB inert srcdoc: 1876.1 → 2440.5 MiB, slope +104.4 MiB/cycle
* control B: 20 sandboxed iframes each running an idle blob Worker (our worker bundle, never initialised): 2572.0 → 2702.1 MiB, slope +5.2 MiB/cycle
