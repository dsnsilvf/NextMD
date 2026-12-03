# NextMD runtime stage benchmark — v2.3-run2

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB RAM, linux
- 2026-12-03T20:39:58.918Z; 5 warm-up calls, then N timed calls (N = 40, or 15 for the 500-item cases). Cells are **median / p95 / p99 in ms** (p99 = max when N < 100).
- Runtime only: no React, no DOM, no network. Single process; other load on the machine is not controlled.

## 1. Stages vs document size (cards)

| cards | size | parse | compile (parse+link+validate) | link+validate (median diff) | first resolve | update, all nodes depend | update, nothing depends |
|---|---|---|---|---|---|---|---|
| 10 | 2 KiB | 0.252 / 0.566 / 1.05 | 0.544 / 0.871 / 0.934 | 0.292 | 0.603 / 1.45 / 1.47 | 0.318 / 0.728 / 1.40 | 0.001 / 0.004 / 0.006 |
| 100 | 22 KiB | 1.59 / 2.75 / 4.57 | 4.81 / 6.82 / 6.85 | 3.22 | 4.91 / 10.12 / 10.18 | 3.24 / 6.07 / 10.26 | 0.003 / 0.014 / 0.016 |
| 500 | 108 KiB | 7.55 / 9.32 / 9.32 | 22.99 / 27.09 / 27.09 | 15.44 | 23.03 / 25.59 / 25.59 | 15.96 / 19.77 / 19.77 | 0.003 / 0.004 / 0.004 |

## 2. Patch by id on a 500-card document

| operation | apply + re-render (median / p95 / p99 ms) |
|---|---|
| @patch(b0, text=…) on 500 cards | 0.001 / 15.44 / 16.22 |

## 3. Interactive prototype (examples/service-orders.mdx2)

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 1.09 / 2.09 / 2.21 | 0.997 / 1.45 / 2.63 | 0.033 / 0.116 / 0.143 | 0.308 / 2.74 / 2.90 | 0.010 / 0.016 / 0.016 |
| 100 | 1.14 / 1.62 / 2.86 | 9.19 / 13.69 / 13.75 | 0.060 / 0.068 / 0.068 | 0.451 / 0.775 / 2.69 | 0.010 / 0.011 / 0.019 |
| 500 | 1.18 / 3.01 / 3.01 | 50.07 / 56.88 / 56.88 | 0.238 / 0.457 / 0.457 | 1.49 / 3.96 / 3.96 | 0.015 / 0.021 / 0.021 |

## 4. Memory

- 200 live calculator instances (compiled + rendered once): **58.2 KiB each** (V8 heapUsed after forced GC; no DOM)
- after destroying all: heap -36 KiB above the baseline (-0.3 % of what they held)
- 2000 further create/render/destroy cycles: heap grew 71266 KiB (36488.4 B per cycle)

