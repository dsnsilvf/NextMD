# NextMD runtime stage benchmark — v2.3-final-run1

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB RAM, linux
- 2026-12-04T00:20:41.998Z; 5 warm-up calls, then N timed calls (N = 40, or 15 for the 500-item cases). Cells are **median / p95 / p99 in ms** (p99 = max when N < 100).
- Runtime only: no React, no DOM, no network. Single process; other load on the machine is not controlled.

## 1. Stages vs document size (cards)

| cards | size | parse | compile (parse+link+validate) | link+validate (median diff) | first resolve | update, all nodes depend | update, nothing depends |
|---|---|---|---|---|---|---|---|
| 10 | 2 KiB | 0.232 / 0.487 / 0.788 | 0.471 / 0.703 / 0.746 | 0.239 | 0.604 / 1.70 / 2.10 | 0.324 / 0.906 / 1.56 | 0.001 / 0.003 / 0.005 |
| 100 | 22 KiB | 1.56 / 2.80 / 4.30 | 4.21 / 5.75 / 5.80 | 2.65 | 4.80 / 7.93 / 8.39 | 3.17 / 5.88 / 6.67 | 0.001 / 0.001 / 0.002 |
| 500 | 108 KiB | 7.58 / 9.41 / 9.41 | 19.39 / 24.88 / 24.88 | 11.81 | 22.23 / 26.23 / 26.23 | 16.68 / 19.55 / 19.55 | 0.001 / 0.002 / 0.002 |

## 2. Patch by id on a 500-card document

| operation | apply + re-render (median / p95 / p99 ms) |
|---|---|
| @patch(b0, text=…) on 500 cards | 10.67 / 13.57 / 17.07 |

## 3. Interactive prototype (examples/service-orders.mdx2)

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 1.22 / 2.04 / 2.24 | 0.918 / 1.34 / 2.42 | 0.031 / 0.051 / 0.064 | 0.277 / 0.538 / 0.646 | 0.010 / 0.023 / 0.023 |
| 100 | 0.935 / 1.72 / 1.80 | 9.17 / 11.96 / 12.35 | 0.071 / 0.103 / 0.123 | 0.469 / 0.595 / 1.32 | 0.010 / 0.021 / 0.024 |
| 500 | 1.24 / 1.78 / 1.78 | 44.23 / 51.94 / 51.94 | 0.255 / 2.39 / 2.39 | 1.52 / 2.44 / 2.44 | 0.014 / 0.015 / 0.015 |

## 4. Memory

- 200 live calculator instances (compiled + rendered once): **58.3 KiB each** (V8 heapUsed after forced GC; no DOM)
- after destroying all: heap -99 KiB above the baseline (-0.8 % of what they held)
- 2000 further create/render/destroy cycles: heap grew 181 KiB (92.7 B per cycle)

