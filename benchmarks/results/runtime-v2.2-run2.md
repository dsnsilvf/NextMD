# NextMD runtime stage benchmark — v2.2-run2

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB RAM, linux
- 2026-12-03T20:41:43.235Z; 5 warm-up calls, then N timed calls (N = 40, or 15 for the 500-item cases). Cells are **median / p95 / p99 in ms** (p99 = max when N < 100).
- Runtime only: no React, no DOM, no network. Single process; other load on the machine is not controlled.

## 1. Stages vs document size (cards)

| cards | size | parse | compile (parse+link+validate) | link+validate (median diff) | first resolve | update, all nodes depend | update, nothing depends |
|---|---|---|---|---|---|---|---|
| 10 | 2 KiB | 0.238 / 0.458 / 0.718 | 0.407 / 0.637 / 0.643 | 0.169 | 0.575 / 1.33 / 1.48 | 0.334 / 0.979 / 1.25 | 0.001 / 0.003 / 0.005 |
| 100 | 22 KiB | 1.51 / 2.64 / 2.79 | 4.32 / 6.06 / 7.51 | 2.80 | 4.79 / 8.42 / 12.12 | 3.17 / 5.91 / 7.78 | 0.001 / 0.001 / 0.002 |
| 500 | 108 KiB | 7.60 / 10.52 / 10.52 | 24.05 / 36.61 / 36.61 | 16.45 | 24.08 / 32.92 / 32.92 | 18.96 / 32.77 / 32.77 | 0.001 / 0.003 / 0.003 |

## 2. Patch by id on a 500-card document

| operation | apply + re-render (median / p95 / p99 ms) |
|---|---|
| @patch(b0, text=…) on 500 cards | 10.07 / 12.92 / 16.07 |

## 3. Interactive prototype (examples/service-orders.mdx2)

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 1.16 / 2.04 / 2.31 | 1.13 / 3.26 / 5.93 | 0.033 / 0.136 / 0.167 | 0.321 / 0.724 / 0.730 | 0.011 / 0.023 / 0.040 |
| 100 | 0.932 / 1.35 / 1.57 | 13.49 / 40.00 / 72.38 | 0.062 / 0.268 / 0.283 | 0.448 / 0.547 / 0.563 | 0.011 / 0.033 / 0.035 |
| 500 | 1.21 / 2.40 / 2.40 | 56.08 / 101.26 / 101.26 | 0.318 / 0.573 / 0.573 | 2.21 / 3.75 / 3.75 | 0.018 / 0.046 / 0.046 |

## 4. Memory

- 200 live calculator instances (compiled + rendered once): **57.6 KiB each** (V8 heapUsed after forced GC; no DOM)
- after destroying all: heap -106 KiB above the baseline (-0.9 % of what they held)
- 2000 further create/render/destroy cycles: heap grew 69481 KiB (35574.4 B per cycle)

