# NextMD runtime stage benchmark — v2.3-run2

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB RAM, linux
- 2026-12-04T00:17:23.302Z; 5 warm-up calls, then N timed calls (N = 40, or 15 for the 500-item cases). Cells are **median / p95 / p99 in ms** (p99 = max when N < 100).
- Runtime only: no React, no DOM, no network. Single process; other load on the machine is not controlled.

## 1. Stages vs document size (cards)

| cards | size | parse | compile (parse+link+validate) | link+validate (median diff) | first resolve | update, all nodes depend | update, nothing depends |
|---|---|---|---|---|---|---|---|
| 10 | 2 KiB | 0.250 / 0.774 / 1.05 | 0.451 / 0.660 / 0.696 | 0.201 | 0.551 / 1.36 / 1.79 | 0.336 / 0.916 / 1.63 | 0.001 / 0.003 / 0.005 |
| 100 | 22 KiB | 1.66 / 4.35 / 4.63 | 4.20 / 6.04 / 6.44 | 2.55 | 4.75 / 8.14 / 9.48 | 3.37 / 7.53 / 7.72 | 0.001 / 0.001 / 0.002 |
| 500 | 108 KiB | 7.74 / 11.18 / 11.18 | 19.95 / 26.50 / 26.50 | 12.21 | 22.36 / 28.40 / 28.40 | 15.25 / 17.97 / 17.97 | 0.001 / 0.002 / 0.002 |

## 2. Patch by id on a 500-card document

| operation | apply + re-render (median / p95 / p99 ms) |
|---|---|
| @patch(b0, text=…) on 500 cards | 10.67 / 19.09 / 20.37 |

## 3. Interactive prototype (examples/service-orders.mdx2)

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 1.04 / 1.73 / 2.04 | 1.08 / 2.29 / 2.35 | 0.028 / 0.045 / 0.054 | 0.261 / 0.639 / 2.88 | 0.009 / 0.015 / 0.026 |
| 100 | 1.03 / 1.72 / 2.14 | 9.08 / 14.57 / 17.60 | 0.059 / 0.069 / 0.074 | 0.444 / 2.96 / 3.27 | 0.010 / 0.013 / 0.019 |
| 500 | 1.10 / 2.38 / 2.38 | 46.42 / 53.69 / 53.69 | 0.262 / 2.59 / 2.59 | 1.34 / 3.33 / 3.33 | 0.014 / 0.015 / 0.015 |

## 4. Memory

- 200 live calculator instances (compiled + rendered once): **58.3 KiB each** (V8 heapUsed after forced GC; no DOM)
- after destroying all: heap -88 KiB above the baseline (-0.8 % of what they held)
- 2000 further create/render/destroy cycles: heap grew 188 KiB (96.3 B per cycle)

