# NextMD runtime stage benchmark — v2.4-run2

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, 15.3 GiB RAM, linux
- 2026-12-04T00:17:29.247Z; 5 warm-up calls, then N timed calls (N = 40, or 15 for the 500-item cases). Cells are **median / p95 / p99 in ms** (p99 = max when N < 100).
- Runtime only: no React, no DOM, no network. Single process; other load on the machine is not controlled.

## 1. Stages vs document size (cards)

| cards | size | parse | compile (parse+link+validate) | link+validate (median diff) | first resolve | update, all nodes depend | update, nothing depends |
|---|---|---|---|---|---|---|---|
| 10 | 2 KiB | 0.250 / 0.509 / 0.644 | 0.509 / 0.784 / 0.818 | 0.259 | 0.620 / 1.90 / 1.91 | 0.370 / 0.803 / 1.55 | 0.001 / 0.006 / 0.027 |
| 100 | 22 KiB | 1.58 / 2.40 / 2.61 | 4.34 / 5.43 / 5.68 | 2.77 | 5.79 / 9.99 / 12.90 | 3.53 / 6.63 / 7.95 | 0.001 / 0.001 / 0.002 |
| 500 | 108 KiB | 7.35 / 9.28 / 9.28 | 19.15 / 21.89 / 21.89 | 11.80 | 28.91 / 31.13 / 31.13 | 18.47 / 21.20 / 21.20 | 0.001 / 0.002 / 0.002 |

## 2. Patch by id on a 500-card document

| operation | apply + re-render (median / p95 / p99 ms) |
|---|---|
| @patch(b0, text=…) on 500 cards | 12.32 / 15.35 / 19.88 |

## 3. Interactive prototype (examples/service-orders.mdx2)

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 1.12 / 1.93 / 1.93 | 1.31 / 2.69 / 2.74 | 0.042 / 0.062 / 0.103 | 0.346 / 0.836 / 2.28 | 0.017 / 0.036 / 0.044 |
| 100 | 0.943 / 1.37 / 2.01 | 14.33 / 42.47 / 45.00 | 0.074 / 0.110 / 0.148 | 0.571 / 0.946 / 1.86 | 0.015 / 0.050 / 0.855 |
| 500 | 1.35 / 2.10 / 2.10 | 63.70 / 70.26 / 70.26 | 0.246 / 0.328 / 0.328 | 1.48 / 2.48 / 2.48 | 0.018 / 0.028 / 0.028 |

## 4. Memory

- 200 live calculator instances (compiled + rendered once): **70.6 KiB each** (V8 heapUsed after forced GC; no DOM)
- after destroying all: heap 6 KiB above the baseline (0.0 % of what they held)
- 2000 further create/render/destroy cycles: heap grew 175 KiB (89.8 B per cycle)

