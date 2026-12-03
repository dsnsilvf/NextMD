# NextMD runtime stage benchmark — v2.3-run2

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB RAM, linux
- 2026-12-03T20:41:50.813Z; 5 warm-up calls, then N timed calls (N = 40, or 15 for the 500-item cases). Cells are **median / p95 / p99 in ms** (p99 = max when N < 100).
- Runtime only: no React, no DOM, no network. Single process; other load on the machine is not controlled.

## 1. Stages vs document size (cards)

| cards | size | parse | compile (parse+link+validate) | link+validate (median diff) | first resolve | update, all nodes depend | update, nothing depends |
|---|---|---|---|---|---|---|---|
| 10 | 2 KiB | 0.289 / 0.670 / 1.13 | 0.640 / 0.949 / 0.965 | 0.351 | 0.574 / 1.52 / 1.79 | 0.326 / 1.20 / 1.47 | 0.001 / 0.004 / 0.007 |
| 100 | 22 KiB | 1.90 / 3.12 / 4.52 | 5.13 / 6.94 / 7.28 | 3.23 | 8.73 / 19.01 / 20.99 | 3.78 / 7.59 / 10.65 | 0.001 / 0.001 / 0.002 |
| 500 | 108 KiB | 9.97 / 14.40 / 14.40 | 24.84 / 29.00 / 29.00 | 14.88 | 25.53 / 32.80 / 32.80 | 26.01 / 36.92 / 36.92 | 0.002 / 0.005 / 0.005 |

## 2. Patch by id on a 500-card document

| operation | apply + re-render (median / p95 / p99 ms) |
|---|---|
| @patch(b0, text=…) on 500 cards | 12.42 / 17.73 / 19.46 |

## 3. Interactive prototype (examples/service-orders.mdx2)

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 1.23 / 4.60 / 6.36 | 1.22 / 3.26 / 4.51 | 0.034 / 0.069 / 0.105 | 0.421 / 1.16 / 1.19 | 0.026 / 0.190 / 2.50 |
| 100 | 0.970 / 2.59 / 2.79 | 20.03 / 54.61 / 60.90 | 0.062 / 0.088 / 0.091 | 1.84 / 7.01 / 9.36 | 0.013 / 0.065 / 0.066 |
| 500 | 1.54 / 3.51 / 3.51 | 70.26 / 163.04 / 163.04 | 0.636 / 3.27 / 3.27 | 2.17 / 5.38 / 5.38 | 0.016 / 0.022 / 0.022 |

## 4. Memory

- 200 live calculator instances (compiled + rendered once): **58.3 KiB each** (V8 heapUsed after forced GC; no DOM)
- after destroying all: heap -96 KiB above the baseline (-0.8 % of what they held)
- 2000 further create/render/destroy cycles: heap grew 183 KiB (93.7 B per cycle)

