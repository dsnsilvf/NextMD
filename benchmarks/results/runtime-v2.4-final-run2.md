# NextMD runtime stage benchmark — v2.4-final-run2

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB RAM, linux
- 2026-12-04T00:20:59.762Z; 5 warm-up calls, then N timed calls (N = 40, or 15 for the 500-item cases). Cells are **median / p95 / p99 in ms** (p99 = max when N < 100).
- Runtime only: no React, no DOM, no network. Single process; other load on the machine is not controlled.

## 1. Stages vs document size (cards)

| cards | size | parse | compile (parse+link+validate) | link+validate (median diff) | first resolve | update, all nodes depend | update, nothing depends |
|---|---|---|---|---|---|---|---|
| 10 | 2 KiB | 0.315 / 0.589 / 0.719 | 0.448 / 0.667 / 0.718 | 0.132 | 0.477 / 1.07 / 1.31 | 0.315 / 0.606 / 0.939 | 0.001 / 0.007 / 0.011 |
| 100 | 22 KiB | 1.41 / 2.07 / 2.13 | 4.00 / 4.83 / 4.94 | 2.59 | 4.61 / 7.40 / 9.68 | 3.02 / 4.14 / 4.50 | 0.001 / 0.001 / 0.002 |
| 500 | 108 KiB | 7.04 / 8.45 / 8.45 | 19.60 / 22.49 / 22.49 | 12.56 | 18.89 / 25.97 / 25.97 | 15.53 / 17.40 / 17.40 | 0.001 / 0.002 / 0.002 |

## 2. Patch by id on a 500-card document

| operation | apply + re-render (median / p95 / p99 ms) |
|---|---|
| @patch(b0, text=…) on 500 cards | 11.67 / 13.17 / 13.25 |

## 3. Interactive prototype (examples/service-orders.mdx2)

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 1.02 / 1.44 / 3.00 | 0.889 / 1.56 / 2.22 | 0.030 / 0.059 / 0.070 | 0.231 / 0.310 / 0.361 | 0.013 / 0.034 / 0.040 |
| 100 | 0.918 / 1.25 / 1.73 | 8.16 / 13.14 / 15.60 | 0.057 / 0.075 / 0.078 | 0.494 / 0.953 / 0.968 | 0.010 / 0.031 / 0.054 |
| 500 | 0.958 / 1.18 / 1.18 | 38.13 / 48.05 / 48.05 | 0.242 / 0.301 / 0.301 | 1.24 / 3.00 / 3.00 | 0.014 / 0.027 / 0.027 |

## 4. Memory

- 200 live calculator instances (compiled + rendered once): **62.2 KiB each** (V8 heapUsed after forced GC; no DOM)
- after destroying all: heap 8 KiB above the baseline (0.1 % of what they held)
- 2000 further create/render/destroy cycles: heap grew -1002 KiB (-512.9 B per cycle)

