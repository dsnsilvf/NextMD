# NextMD runtime stage benchmark — v2.4-final-run3

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB RAM, linux
- 2026-12-04T00:21:12.181Z; 5 warm-up calls, then N timed calls (N = 40, or 15 for the 500-item cases). Cells are **median / p95 / p99 in ms** (p99 = max when N < 100).
- Runtime only: no React, no DOM, no network. Single process; other load on the machine is not controlled.

## 1. Stages vs document size (cards)

| cards | size | parse | compile (parse+link+validate) | link+validate (median diff) | first resolve | update, all nodes depend | update, nothing depends |
|---|---|---|---|---|---|---|---|
| 10 | 2 KiB | 0.250 / 0.619 / 1.06 | 0.465 / 0.692 / 0.799 | 0.215 | 0.500 / 1.24 / 1.80 | 0.290 / 1.01 / 1.01 | 0.001 / 0.005 / 0.011 |
| 100 | 22 KiB | 1.47 / 2.30 / 2.33 | 3.88 / 5.43 / 5.49 | 2.41 | 4.40 / 9.37 / 10.57 | 2.97 / 5.10 / 5.62 | 0.001 / 0.002 / 0.002 |
| 500 | 108 KiB | 7.08 / 8.47 / 8.47 | 19.59 / 21.85 / 21.85 | 12.51 | 20.06 / 28.42 / 28.42 | 14.78 / 19.04 / 19.04 | 0.001 / 0.002 / 0.002 |

## 2. Patch by id on a 500-card document

| operation | apply + re-render (median / p95 / p99 ms) |
|---|---|
| @patch(b0, text=…) on 500 cards | 11.36 / 14.43 / 23.18 |

## 3. Interactive prototype (examples/service-orders.mdx2)

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 1.08 / 1.42 / 2.76 | 0.784 / 1.10 / 2.10 | 0.032 / 0.049 / 0.055 | 0.233 / 0.367 / 0.395 | 0.013 / 0.020 / 0.030 |
| 100 | 0.976 / 1.38 / 2.44 | 7.73 / 10.81 / 12.03 | 0.061 / 0.105 / 0.115 | 0.400 / 0.651 / 2.78 | 0.009 / 0.016 / 0.020 |
| 500 | 0.987 / 2.20 / 2.20 | 37.84 / 45.08 / 45.08 | 0.288 / 2.43 / 2.43 | 1.41 / 3.17 / 3.17 | 0.015 / 0.031 / 0.031 |

## 4. Memory

- 200 live calculator instances (compiled + rendered once): **62.1 KiB each** (V8 heapUsed after forced GC; no DOM)
- after destroying all: heap 47 KiB above the baseline (0.4 % of what they held)
- 2000 further create/render/destroy cycles: heap grew -1019 KiB (-521.6 B per cycle)

