# NextMD runtime stage benchmark — v2.3-run1

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB RAM, linux
- 2026-12-03T20:41:35.253Z; 5 warm-up calls, then N timed calls (N = 40, or 15 for the 500-item cases). Cells are **median / p95 / p99 in ms** (p99 = max when N < 100).
- Runtime only: no React, no DOM, no network. Single process; other load on the machine is not controlled.

## 1. Stages vs document size (cards)

| cards | size | parse | compile (parse+link+validate) | link+validate (median diff) | first resolve | update, all nodes depend | update, nothing depends |
|---|---|---|---|---|---|---|---|
| 10 | 2 KiB | 0.246 / 0.696 / 0.858 | 0.486 / 0.736 / 0.824 | 0.241 | 0.703 / 1.83 / 2.71 | 0.379 / 0.512 / 0.983 | 0.001 / 0.006 / 0.008 |
| 100 | 22 KiB | 1.51 / 2.88 / 3.51 | 4.46 / 7.32 / 8.44 | 2.95 | 5.54 / 10.39 / 10.40 | 3.06 / 6.05 / 6.87 | 0.001 / 0.001 / 0.002 |
| 500 | 108 KiB | 7.85 / 11.81 / 11.81 | 21.09 / 26.64 / 26.64 | 13.25 | 24.30 / 32.23 / 32.23 | 15.61 / 18.94 / 18.94 | 0.002 / 0.004 / 0.004 |

## 2. Patch by id on a 500-card document

| operation | apply + re-render (median / p95 / p99 ms) |
|---|---|
| @patch(b0, text=…) on 500 cards | 10.73 / 13.48 / 13.83 |

## 3. Interactive prototype (examples/service-orders.mdx2)

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 1.23 / 1.84 / 1.93 | 0.969 / 1.99 / 2.90 | 0.031 / 0.061 / 0.067 | 0.306 / 1.05 / 2.26 | 0.011 / 0.027 / 0.032 |
| 100 | 0.966 / 1.88 / 2.20 | 11.81 / 27.54 / 30.18 | 0.069 / 0.097 / 0.107 | 0.641 / 1.47 / 3.04 | 0.012 / 0.024 / 0.030 |
| 500 | 1.61 / 2.97 / 2.97 | 79.27 / 107.82 / 107.82 | 0.439 / 0.651 / 0.651 | 3.67 / 5.64 / 5.64 | 0.015 / 0.016 / 0.016 |

## 4. Memory

- 200 live calculator instances (compiled + rendered once): **58.3 KiB each** (V8 heapUsed after forced GC; no DOM)
- after destroying all: heap -89 KiB above the baseline (-0.8 % of what they held)
- 2000 further create/render/destroy cycles: heap grew 185 KiB (94.8 B per cycle)

