# Phase 2.6 micro-benchmarks — final

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB, linux; 2026-12-04T13:23:23.968Z
- 5 runs × 30 timed calls per cell (+5 warm-up). Value = median of per-run medians (ms); p95 = median of per-run p95; min/max = range of per-run medians (dispersion). Single process, other load uncontrolled.

| cell | median | p95 | min | max |
|---|---|---|---|---|
| style: compile 200 styled cards | 6.584 | 9.381 | 5.992 | 6.787 |
| style: first resolve 200 styled cards | 4.485 | 8.572 | 4.144 | 6.246 |
| style: update (state change) 200 styled cards | 0.000 | 0.000 | 0.000 | 0.000 |
| theme: switch @useTheme on 200 cards | 1.874 | 3.424 | 1.252 | 2.004 |
| geometry: buildScene + svg, 500 circles | 2.308 | 3.426 | 2.001 | 2.817 |
| lifecycle: host.create + render + destroy (40 instances) | 45.732 | 56.909 | 44.061 | 47.425 |
| (2.6) protocol validate, 10k messages | 3.484 | 5.522 | 3.326 | 3.816 |
| (2.6) capability request, 1k calls (rate limit stops most: measures deny path too) | 2.179 | 3.535 | 1.940 | 2.979 |
| (2.6) accessibility report, 200 styled cards | 0.535 | 1.482 | 0.469 | 0.665 |
