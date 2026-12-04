# NextMD runtime stage benchmark — v2.5-run1

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB RAM, linux
- 2026-12-04T01:10:00.004Z; 5 warm-up calls, then N timed calls (N = 40, or 15 for the 500-item cases). Cells are **median / p95 / p99 in ms** (p99 = max when N < 100).
- Runtime only: no React, no DOM, no network. Single process; other load on the machine is not controlled.

## 1. Stages vs document size (cards)

| cards | size | parse | compile (parse+link+validate) | link+validate (median diff) | first resolve | update, all nodes depend | update, nothing depends |
|---|---|---|---|---|---|---|---|
| 10 | 2 KiB | 0.257 / 0.605 / 0.693 | 0.501 / 0.817 / 0.906 | 0.243 | 0.463 / 1.19 / 1.23 | 0.315 / 0.678 / 0.947 | 0.002 / 0.006 / 0.007 |
| 100 | 22 KiB | 1.56 / 2.92 / 3.82 | 4.09 / 5.00 / 5.29 | 2.53 | 4.27 / 6.66 / 7.29 | 2.98 / 4.69 / 5.02 | 0.002 / 0.002 / 0.002 |
| 500 | 108 KiB | 7.07 / 8.20 / 8.20 | 20.07 / 23.56 / 23.56 | 13.00 | 20.43 / 25.32 / 25.32 | 14.91 / 16.77 / 16.77 | 0.002 / 0.002 / 0.002 |

## 2. Patch by id on a 500-card document

| operation | apply + re-render (median / p95 / p99 ms) |
|---|---|
| @patch(b0, text=…) on 500 cards | 11.88 / 16.50 / 21.92 |

## 3. Interactive prototype (examples/service-orders.mdx2)

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 1.10 / 1.43 / 2.26 | 0.900 / 1.42 / 1.74 | 0.033 / 0.050 / 0.063 | 0.266 / 0.741 / 2.33 | 0.013 / 0.033 / 0.036 |
| 100 | 0.961 / 1.67 / 2.13 | 8.46 / 11.80 / 13.73 | 0.057 / 0.066 / 0.066 | 0.434 / 0.702 / 0.746 | 0.019 / 0.026 / 0.133 |
| 500 | 0.963 / 1.67 / 1.67 | 43.97 / 48.31 / 48.31 | 0.238 / 0.304 / 0.304 | 1.58 / 2.89 / 2.89 | 0.014 / 0.019 / 0.019 |

## 4. Memory

- 200 live calculator instances (compiled + rendered once): **68.3 KiB each** (V8 heapUsed after forced GC; no DOM)
- after destroying all: heap 75 KiB above the baseline (0.6 % of what they held)
- 2000 further create/render/destroy cycles: heap grew -950 KiB (-486.4 B per cycle)

