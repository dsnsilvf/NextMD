# NextMD runtime stage benchmark — v2.4-run1

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB RAM, linux
- 2026-12-04T00:17:15.853Z; 5 warm-up calls, then N timed calls (N = 40, or 15 for the 500-item cases). Cells are **median / p95 / p99 in ms** (p99 = max when N < 100).
- Runtime only: no React, no DOM, no network. Single process; other load on the machine is not controlled.

## 1. Stages vs document size (cards)

| cards | size | parse | compile (parse+link+validate) | link+validate (median diff) | first resolve | update, all nodes depend | update, nothing depends |
|---|---|---|---|---|---|---|---|
| 10 | 2 KiB | 0.290 / 0.429 / 0.546 | 0.460 / 1.05 / 1.06 | 0.170 | 0.624 / 1.57 / 1.76 | 0.361 / 0.747 / 0.868 | 0.001 / 0.003 / 0.006 |
| 100 | 22 KiB | 1.47 / 2.33 / 2.71 | 4.22 / 5.34 / 7.89 | 2.74 | 5.89 / 9.70 / 10.53 | 3.59 / 6.70 / 10.43 | 0.001 / 0.002 / 0.003 |
| 500 | 108 KiB | 7.14 / 8.63 / 8.63 | 20.09 / 23.88 / 23.88 | 12.96 | 28.70 / 34.06 / 34.06 | 17.59 / 19.72 / 19.72 | 0.001 / 0.002 / 0.002 |

## 2. Patch by id on a 500-card document

| operation | apply + re-render (median / p95 / p99 ms) |
|---|---|
| @patch(b0, text=…) on 500 cards | 12.39 / 15.78 / 29.80 |

## 3. Interactive prototype (examples/service-orders.mdx2)

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 1.13 / 1.83 / 2.25 | 1.36 / 2.70 / 4.31 | 0.043 / 0.096 / 0.107 | 0.340 / 0.528 / 2.04 | 0.017 / 0.030 / 0.031 |
| 100 | 0.994 / 1.49 / 2.79 | 13.83 / 17.00 / 18.42 | 0.071 / 0.135 / 1.73 | 0.539 / 1.19 / 1.32 | 0.014 / 0.021 / 0.025 |
| 500 | 1.23 / 1.61 / 1.61 | 62.19 / 85.46 / 85.46 | 0.250 / 0.344 / 0.344 | 1.58 / 2.54 / 2.54 | 0.018 / 0.019 / 0.019 |

## 4. Memory

- 200 live calculator instances (compiled + rendered once): **70.6 KiB each** (V8 heapUsed after forced GC; no DOM)
- after destroying all: heap 9 KiB above the baseline (0.1 % of what they held)
- 2000 further create/render/destroy cycles: heap grew 163 KiB (83.3 B per cycle)

