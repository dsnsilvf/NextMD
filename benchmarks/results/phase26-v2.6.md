# Phase 2.6 micro-benchmarks — v2.6

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB, linux; 2026-12-04T04:03:27.623Z
- 5 runs × 30 timed calls per cell (+5 warm-up). Value = median of per-run medians (ms); p95 = median of per-run p95; min/max = range of per-run medians (dispersion). Single process, other load uncontrolled.

| cell | median | p95 | min | max |
|---|---|---|---|---|
| style: compile 200 styled cards | 3.221 | 4.587 | 3.015 | 3.615 |
| style: first resolve 200 styled cards | 1.956 | 3.929 | 1.941 | 2.262 |
| style: update (state change) 200 styled cards | 0.000 | 0.000 | 0.000 | 0.000 |
| theme: switch @useTheme on 200 cards | 0.615 | 0.906 | 0.554 | 0.636 |
| geometry: buildScene + svg, 500 circles | 1.404 | 1.855 | 1.334 | 1.746 |
| lifecycle: host.create + render + destroy (40 instances) | 22.442 | 25.971 | 22.075 | 23.769 |
| (2.6) protocol validate, 10k messages | 2.103 | 2.274 | 2.057 | 2.123 |
| (2.6) capability request, 1k calls (rate limit stops most: measures deny path too) | 1.208 | 1.387 | 1.202 | 1.531 |
| (2.6) accessibility report, 200 styled cards | 0.303 | 0.343 | 0.294 | 0.359 |
