# NextMD runtime stage benchmark — v2.2-run1

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB RAM, linux
- 2026-12-03T20:41:26.699Z; 5 warm-up calls, then N timed calls (N = 40, or 15 for the 500-item cases). Cells are **median / p95 / p99 in ms** (p99 = max when N < 100).
- Runtime only: no React, no DOM, no network. Single process; other load on the machine is not controlled.

## 1. Stages vs document size (cards)

| cards | size | parse | compile (parse+link+validate) | link+validate (median diff) | first resolve | update, all nodes depend | update, nothing depends |
|---|---|---|---|---|---|---|---|
| 10 | 2 KiB | 0.347 / 0.794 / 1.18 | 0.752 / 1.17 / 1.17 | 0.405 | 0.655 / 1.71 / 2.03 | 0.344 / 0.514 / 1.14 | 0.001 / 0.005 / 0.007 |
| 100 | 22 KiB | 1.47 / 2.53 / 4.46 | 3.99 / 6.41 / 6.66 | 2.52 | 5.28 / 10.30 / 11.06 | 4.40 / 9.72 / 10.53 | 0.003 / 0.004 / 0.007 |
| 500 | 108 KiB | 9.42 / 15.11 / 15.11 | 20.39 / 26.90 / 26.90 | 10.97 | 24.86 / 30.35 / 30.35 | 23.97 / 46.61 / 46.61 | 0.003 / 0.004 / 0.004 |

## 2. Patch by id on a 500-card document

| operation | apply + re-render (median / p95 / p99 ms) |
|---|---|
| @patch(b0, text=…) on 500 cards | 13.85 / 23.31 / 26.46 |

## 3. Interactive prototype (examples/service-orders.mdx2)

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 2.12 / 5.26 / 5.75 | 1.89 / 3.00 / 3.94 | 0.064 / 0.096 / 0.114 | 0.807 / 1.56 / 2.00 | 0.017 / 0.041 / 0.052 |
| 100 | 2.13 / 5.46 / 10.36 | 12.02 / 33.58 / 43.59 | 0.121 / 0.709 / 0.750 | 0.542 / 1.40 / 1.47 | 0.024 / 0.032 / 0.032 |
| 500 | 1.55 / 3.70 / 3.70 | 54.34 / 81.33 / 81.33 | 0.252 / 0.419 / 0.419 | 2.70 / 7.41 / 7.41 | 0.025 / 0.052 / 0.052 |

## 4. Memory

- 200 live calculator instances (compiled + rendered once): **57.5 KiB each** (V8 heapUsed after forced GC; no DOM)
- after destroying all: heap -105 KiB above the baseline (-0.9 % of what they held)
- 2000 further create/render/destroy cycles: heap grew 69485 KiB (35576.2 B per cycle)

