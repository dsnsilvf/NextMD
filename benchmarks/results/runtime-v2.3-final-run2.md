# NextMD runtime stage benchmark — v2.3-final-run2

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB RAM, linux
- 2026-12-04T00:20:53.848Z; 5 warm-up calls, then N timed calls (N = 40, or 15 for the 500-item cases). Cells are **median / p95 / p99 in ms** (p99 = max when N < 100).
- Runtime only: no React, no DOM, no network. Single process; other load on the machine is not controlled.

## 1. Stages vs document size (cards)

| cards | size | parse | compile (parse+link+validate) | link+validate (median diff) | first resolve | update, all nodes depend | update, nothing depends |
|---|---|---|---|---|---|---|---|
| 10 | 2 KiB | 0.236 / 0.599 / 0.725 | 0.492 / 0.830 / 0.930 | 0.256 | 0.557 / 1.51 / 1.56 | 0.340 / 1.05 / 1.52 | 0.001 / 0.004 / 0.006 |
| 100 | 22 KiB | 1.60 / 3.29 / 5.02 | 4.16 / 5.91 / 6.40 | 2.56 | 4.70 / 8.06 / 8.33 | 3.23 / 5.93 / 6.18 | 0.001 / 0.001 / 0.002 |
| 500 | 108 KiB | 7.41 / 11.87 / 11.87 | 19.06 / 23.24 / 23.24 | 11.65 | 22.62 / 24.32 / 24.32 | 15.94 / 21.25 / 21.25 | 0.001 / 0.002 / 0.002 |

## 2. Patch by id on a 500-card document

| operation | apply + re-render (median / p95 / p99 ms) |
|---|---|
| @patch(b0, text=…) on 500 cards | 10.62 / 13.96 / 14.53 |

## 3. Interactive prototype (examples/service-orders.mdx2)

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 1.17 / 3.17 / 3.35 | 0.850 / 1.13 / 2.45 | 0.030 / 0.042 / 0.044 | 0.258 / 0.344 / 2.21 | 0.009 / 0.015 / 0.016 |
| 100 | 0.922 / 1.69 / 1.81 | 9.27 / 12.95 / 13.72 | 0.062 / 0.161 / 0.314 | 0.590 / 2.79 / 3.58 | 0.021 / 0.029 / 0.034 |
| 500 | 1.37 / 2.55 / 2.55 | 47.31 / 53.07 / 53.07 | 0.257 / 0.395 / 0.395 | 1.44 / 4.33 / 4.33 | 0.014 / 0.020 / 0.020 |

## 4. Memory

- 200 live calculator instances (compiled + rendered once): **58.3 KiB each** (V8 heapUsed after forced GC; no DOM)
- after destroying all: heap -86 KiB above the baseline (-0.7 % of what they held)
- 2000 further create/render/destroy cycles: heap grew 188 KiB (96.1 B per cycle)

