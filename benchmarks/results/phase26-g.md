# Phase 2.6 micro-benchmarks — g

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB, linux; 2026-12-04T10:42:42.389Z
- 7 runs × 30 timed calls per cell (+5 warm-up). Value = median of per-run medians (ms); p95 = median of per-run p95; min/max = range of per-run medians (dispersion). Single process, other load uncontrolled.

| cell | median | p95 | min | max |
|---|---|---|---|---|
| style: compile 200 styled cards | 2.881 | 3.594 | 2.819 | 3.784 |
| style: first resolve 200 styled cards | 1.947 | 3.734 | 1.891 | 2.318 |
| style: update (state change) 200 styled cards | 0.000 | 0.000 | 0.000 | 0.000 |
| theme: switch @useTheme on 200 cards | 0.611 | 0.989 | 0.576 | 0.696 |
| geometry: buildScene + svg, 500 circles | 1.174 | 1.633 | 1.141 | 1.224 |
| lifecycle: host.create + render + destroy (40 instances) | 22.393 | 26.393 | 21.826 | 23.654 |
| (2.6) protocol validate, 10k messages | 2.071 | 2.270 | 2.052 | 2.111 |
| (2.6) capability request, 1k calls (rate limit stops most: measures deny path too) | 1.185 | 1.355 | 1.181 | 1.503 |
| (2.6) accessibility report, 200 styled cards | 0.306 | 0.349 | 0.302 | 0.315 |
