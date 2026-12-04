# NextMD runtime stage benchmark — v2.3-run1

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB RAM, linux
- 2026-12-04T00:17:09.757Z; 5 warm-up calls, then N timed calls (N = 40, or 15 for the 500-item cases). Cells are **median / p95 / p99 in ms** (p99 = max when N < 100).
- Runtime only: no React, no DOM, no network. Single process; other load on the machine is not controlled.

## 1. Stages vs document size (cards)

| cards | size | parse | compile (parse+link+validate) | link+validate (median diff) | first resolve | update, all nodes depend | update, nothing depends |
|---|---|---|---|---|---|---|---|
| 10 | 2 KiB | 0.509 / 1.24 / 1.48 | 0.495 / 1.10 / 1.22 | 0.000 | 0.578 / 1.43 / 1.48 | 0.336 / 0.467 / 1.18 | 0.001 / 0.004 / 0.006 |
| 100 | 22 KiB | 1.55 / 2.56 / 3.34 | 4.27 / 5.83 / 5.85 | 2.72 | 4.64 / 7.71 / 8.94 | 3.16 / 5.74 / 6.79 | 0.001 / 0.002 / 0.010 |
| 500 | 108 KiB | 7.36 / 11.33 / 11.33 | 21.93 / 31.02 / 31.02 | 14.57 | 23.67 / 39.51 / 39.51 | 16.63 / 19.15 / 19.15 | 0.001 / 0.002 / 0.002 |

## 2. Patch by id on a 500-card document

| operation | apply + re-render (median / p95 / p99 ms) |
|---|---|
| @patch(b0, text=…) on 500 cards | 10.82 / 13.48 / 13.58 |

## 3. Interactive prototype (examples/service-orders.mdx2)

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 1.03 / 1.54 / 1.73 | 0.883 / 1.13 / 1.60 | 0.030 / 0.106 / 1.67 | 0.250 / 0.411 / 0.428 | 0.010 / 0.015 / 0.016 |
| 100 | 0.954 / 3.42 / 4.43 | 8.96 / 13.42 / 15.14 | 0.059 / 0.069 / 0.071 | 0.431 / 0.554 / 2.69 | 0.010 / 0.013 / 0.019 |
| 500 | 1.15 / 2.26 / 2.26 | 47.05 / 58.69 / 58.69 | 0.234 / 0.312 / 0.312 | 1.37 / 2.27 / 2.27 | 0.014 / 0.015 / 0.015 |

## 4. Memory

- 200 live calculator instances (compiled + rendered once): **58.3 KiB each** (V8 heapUsed after forced GC; no DOM)
- after destroying all: heap -89 KiB above the baseline (-0.8 % of what they held)
- 2000 further create/render/destroy cycles: heap grew 169 KiB (86.7 B per cycle)

