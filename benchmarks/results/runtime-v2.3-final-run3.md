# NextMD runtime stage benchmark — v2.3-final-run3

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB RAM, linux
- 2026-12-04T00:21:05.618Z; 5 warm-up calls, then N timed calls (N = 40, or 15 for the 500-item cases). Cells are **median / p95 / p99 in ms** (p99 = max when N < 100).
- Runtime only: no React, no DOM, no network. Single process; other load on the machine is not controlled.

## 1. Stages vs document size (cards)

| cards | size | parse | compile (parse+link+validate) | link+validate (median diff) | first resolve | update, all nodes depend | update, nothing depends |
|---|---|---|---|---|---|---|---|
| 10 | 2 KiB | 0.232 / 0.560 / 0.749 | 0.442 / 0.666 / 0.713 | 0.210 | 0.575 / 1.45 / 2.30 | 0.318 / 0.576 / 0.886 | 0.001 / 0.004 / 0.006 |
| 100 | 22 KiB | 1.57 / 2.46 / 3.15 | 4.13 / 5.03 / 5.15 | 2.56 | 5.27 / 9.20 / 10.38 | 3.29 / 5.78 / 7.58 | 0.001 / 0.001 / 0.002 |
| 500 | 108 KiB | 7.91 / 9.92 / 9.92 | 19.58 / 22.71 / 22.71 | 11.68 | 25.03 / 33.04 / 33.04 | 18.27 / 24.23 / 24.23 | 0.001 / 0.002 / 0.002 |

## 2. Patch by id on a 500-card document

| operation | apply + re-render (median / p95 / p99 ms) |
|---|---|
| @patch(b0, text=…) on 500 cards | 11.58 / 14.42 / 15.43 |

## 3. Interactive prototype (examples/service-orders.mdx2)

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 1.11 / 3.07 / 8.00 | 1.22 / 2.51 / 3.24 | 0.035 / 0.077 / 0.095 | 0.301 / 0.637 / 0.698 | 0.014 / 0.027 / 0.039 |
| 100 | 1.02 / 1.70 / 2.54 | 11.12 / 20.34 / 23.68 | 0.063 / 0.145 / 0.336 | 0.475 / 0.690 / 3.20 | 0.010 / 0.022 / 0.025 |
| 500 | 1.22 / 2.59 / 2.59 | 52.55 / 75.42 / 75.42 | 0.262 / 3.85 / 3.85 | 1.90 / 4.41 / 4.41 | 0.016 / 0.017 / 0.017 |

## 4. Memory

- 200 live calculator instances (compiled + rendered once): **58.3 KiB each** (V8 heapUsed after forced GC; no DOM)
- after destroying all: heap -90 KiB above the baseline (-0.8 % of what they held)
- 2000 further create/render/destroy cycles: heap grew 184 KiB (94.2 B per cycle)

