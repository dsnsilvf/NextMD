# Geometry stress (5000 items = documented limit) — v2.6

13th Gen Intel(R) Core(TM) i5-13420H ×12; Node v26.13.1; 2026-12-04T12:14:14.800Z. Medians over repeated runs (3 warm-ups). **No DOM/paint cost** (browser frame times: `benchmarks/results/geometry-stress-browser-*.md`). Representing 5000 items ≠ rendering them at 60 fps.

| scenario | items kept | compile+first resolve ms | buildScene med / p95 ms | scene→vnode med / p95 ms | vnode JSON KiB | diagnostics |
|---|---:|---:|---|---|---:|---|
| 5000 simple (circle/rect) | 5000 | 98.4 | 3.65 / 7.49 | 9.12 / 10.42 | 660 | — |
| 5000 complex (star/ring/arc/20-cmd path/ngon/sector, dashes) | 5000 | 50.4 | 20.91 / 28.49 | 4.50 / 5.67 | 909 | — |
| 5000 transformed (500 rotated/scaled groups × 9) | 500 | 116.5 | 4.95 / 7.89 | 11.79 / 13.87 | 732 | — |
| 5000 with 30 clips/masks (150 clipped shapes) | 5000 | 100.6 | 4.17 / 7.11 | 10.01 / 10.60 | 634 | — |
| 5000 animated requests (limit 100 animated) | 5000 | 96.8 | 4.47 / 7.28 | 8.85 / 9.30 | 562 | Animation limit (100) exceeded: further  |
| 6000 simple (over the 5000 limit) | 0 | 119.4 | 0.78 / 1.73 | 0.00 / 0.00 | 0 | Canvas item limit (5000) exceeded |

* hit-testing 5000 items (budget default 5000): hit 52 µs / query (p95 58); miss 69 µs / query.
* reactive update of all 5000 items (state change → resolve + buildScene + vnode): median 46.7 ms, p95 56.8 ms over 40 updates (this is the per-update CPU budget; at 30 trees/s the Worker alone uses ≈ 140 % of a core).
