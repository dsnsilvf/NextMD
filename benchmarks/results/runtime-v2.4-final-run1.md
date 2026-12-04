# NextMD runtime stage benchmark — v2.4-final-run1

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB RAM, linux
- 2026-12-04T00:20:47.883Z; 5 warm-up calls, then N timed calls (N = 40, or 15 for the 500-item cases). Cells are **median / p95 / p99 in ms** (p99 = max when N < 100).
- Runtime only: no React, no DOM, no network. Single process; other load on the machine is not controlled.

## 1. Stages vs document size (cards)

| cards | size | parse | compile (parse+link+validate) | link+validate (median diff) | first resolve | update, all nodes depend | update, nothing depends |
|---|---|---|---|---|---|---|---|
| 10 | 2 KiB | 0.285 / 0.462 / 0.596 | 0.479 / 0.644 / 0.692 | 0.194 | 0.580 / 1.43 / 1.86 | 0.330 / 0.933 / 1.30 | 0.001 / 0.004 / 0.006 |
| 100 | 22 KiB | 1.60 / 2.30 / 2.57 | 4.00 / 5.27 / 6.02 | 2.40 | 4.29 / 7.59 / 9.17 | 2.90 / 5.39 / 5.49 | 0.001 / 0.002 / 0.002 |
| 500 | 108 KiB | 7.38 / 9.96 / 9.96 | 19.25 / 21.23 / 21.23 | 11.87 | 19.01 / 23.28 / 23.28 | 14.59 / 22.32 / 22.32 | 0.001 / 0.002 / 0.002 |

## 2. Patch by id on a 500-card document

| operation | apply + re-render (median / p95 / p99 ms) |
|---|---|
| @patch(b0, text=…) on 500 cards | 11.38 / 12.60 / 14.19 |

## 3. Interactive prototype (examples/service-orders.mdx2)

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 1.13 / 1.57 / 1.75 | 0.792 / 1.44 / 2.25 | 0.027 / 0.038 / 0.038 | 0.233 / 0.281 / 0.309 | 0.009 / 0.025 / 0.032 |
| 100 | 0.946 / 1.19 / 1.53 | 8.29 / 12.54 / 12.80 | 0.059 / 0.069 / 0.076 | 0.471 / 0.746 / 2.74 | 0.010 / 0.014 / 0.022 |
| 500 | 1.32 / 2.95 / 2.95 | 40.35 / 50.25 / 50.25 | 0.243 / 0.518 / 0.518 | 1.38 / 2.96 / 2.96 | 0.014 / 0.030 / 0.030 |

## 4. Memory

- 200 live calculator instances (compiled + rendered once): **62.2 KiB each** (V8 heapUsed after forced GC; no DOM)
- after destroying all: heap 3 KiB above the baseline (0.0 % of what they held)
- 2000 further create/render/destroy cycles: heap grew 198 KiB (101.3 B per cycle)

