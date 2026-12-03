# NextMD runtime stage benchmark — v2.3-run1

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB RAM, linux
- 2026-12-03T20:39:47.395Z; 5 warm-up calls, then N timed calls (N = 40, or 15 for the 500-item cases). Cells are **median / p95 / p99 in ms** (p99 = max when N < 100).
- Runtime only: no React, no DOM, no network. Single process; other load on the machine is not controlled.

## 1. Stages vs document size (cards)

| cards | size | parse | compile (parse+link+validate) | link+validate (median diff) | first resolve | update, all nodes depend | update, nothing depends |
|---|---|---|---|---|---|---|---|
| 10 | 2 KiB | 0.231 / 0.377 / 0.677 | 0.570 / 0.909 / 0.966 | 0.339 | 0.586 / 1.84 / 2.00 | 0.365 / 1.43 / 2.67 | 0.001 / 0.004 / 0.005 |
| 100 | 22 KiB | 1.80 / 4.08 / 4.45 | 4.60 / 7.09 / 7.39 | 2.81 | 5.13 / 9.29 / 9.77 | 3.31 / 7.71 / 8.41 | 0.001 / 0.001 / 0.002 |
| 500 | 108 KiB | 7.46 / 9.36 / 9.36 | 22.02 / 25.02 / 25.02 | 14.55 | 22.85 / 27.80 / 27.80 | 16.17 / 23.94 / 23.94 | 0.001 / 0.002 / 0.002 |

## 2. Patch by id on a 500-card document

| operation | apply + re-render (median / p95 / p99 ms) |
|---|---|
| @patch(b0, text=…) on 500 cards | 0.001 / 13.91 / 13.91 |

## 3. Interactive prototype (examples/service-orders.mdx2)

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 1.13 / 2.09 / 2.17 | 0.959 / 1.27 / 2.38 | 0.036 / 0.072 / 0.111 | 0.293 / 0.539 / 0.560 | 0.015 / 0.024 / 0.026 |
| 100 | 1.03 / 1.57 / 3.13 | 9.08 / 13.06 / 14.44 | 0.062 / 0.088 / 3.32 | 0.524 / 1.20 / 3.39 | 0.011 / 0.019 / 0.067 |
| 500 | 1.36 / 2.63 / 2.63 | 45.28 / 55.48 / 55.48 | 0.243 / 0.294 / 0.294 | 1.40 / 2.25 / 2.25 | 0.014 / 0.023 / 0.023 |

## 4. Memory

- 200 live calculator instances (compiled + rendered once): **58.2 KiB each** (V8 heapUsed after forced GC; no DOM)
- after destroying all: heap -33 KiB above the baseline (-0.3 % of what they held)
- 2000 further create/render/destroy cycles: heap grew 71262 KiB (36486.1 B per cycle)

