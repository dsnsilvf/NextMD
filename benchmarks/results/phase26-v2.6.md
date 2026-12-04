# Phase 2.6 micro-benchmarks — v2.6

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB, linux; 2026-12-04T04:03:42.810Z
- 5 runs × 30 timed calls per cell (+5 warm-up). Value = median of per-run medians (ms); p95 = median of per-run p95; min/max = range of per-run medians (dispersion). Single process, other load uncontrolled.

| cell | median | p95 | min | max |
|---|---|---|---|---|
| style: compile 200 styled cards | 2.865 | 4.982 | 2.760 | 3.501 |
| style: first resolve 200 styled cards | 1.948 | 3.773 | 1.908 | 2.385 |
| style: update (state change) 200 styled cards | 0.000 | 0.000 | 0.000 | 0.000 |
| theme: switch @useTheme on 200 cards | 0.626 | 0.787 | 0.565 | 0.682 |
| geometry: buildScene + svg, 500 circles | 1.237 | 1.589 | 1.204 | 1.322 |
| lifecycle: host.create + render + destroy (40 instances) | 22.396 | 25.526 | 21.954 | 23.237 |
| (2.6) protocol validate, 10k messages | 2.024 | 2.182 | 2.014 | 2.027 |
| (2.6) capability request, 1k calls (rate limit stops most: measures deny path too) | 1.198 | 1.347 | 1.196 | 1.521 |
| (2.6) accessibility report, 200 styled cards | 0.298 | 0.313 | 0.286 | 0.316 |
