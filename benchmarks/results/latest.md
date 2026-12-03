# NextMD benchmark run

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12
- 2026-12-03T20:01:10.943Z
- Token counts are estimates (chars/4). Timings are medians of repeated runs after warm-up, single process, no isolation from other load.

## 1. Size of equivalent documents

### calculator

| language | chars | bytes | gzip bytes | ≈ tokens | vs nextmd |
|---|---|---|---|---|---|
| json-tree | 1783 | 1791 | 678 | 446 | 2.14× |
| mdx | 1532 | 1540 | 753 | 383 | 1.84× |
| nextmd | 832 | 840 | 483 | 208 | 1.00× |

> Non-NextMD samples are hand-written approximations (see benchmarks/samples/README.md); they exclude the component library they rely on.

## 2. NextMD pipeline time per example (ms, median)

| example | chars | parse | parse+link+validate | re-render, nothing changed | source → HTML (cold runtime, SSR) |
|---|---|---|---|---|---|
| button-states.mdx2 | 1048 | 0.192 | 0.291 | 0.000 | 1.70 |
| calculator.mdx2 | 832 | 0.118 | 0.207 | 0.000 | 1.21 |
| carousel.mdx2 | 670 | 0.040 | 0.118 | 0.000 | 1.60 |
| collections.mdx2 | 1096 | 0.100 | 0.200 | 0.000 | 1.66 |
| components.mdx2 | 514 | 0.073 | 0.181 | 0.000 | 2.78 |
| controlled-modals.mdx2 | 717 | 0.095 | 0.234 | 0.000 | 0.866 |
| custom-params.mdx2 | 822 | 0.071 | 0.180 | 0.000 | 0.784 |
| dashboard.mdx2 | 602 | 0.038 | 0.093 | 0.000 | 1.49 |
| diagram.mdx2 | 1054 | 0.087 | 0.266 | 0.000 | 1.49 |
| errors.mdx2 | 404 | 0.038 | 0.245 | 0.000 | 0.534 |
| external-states.mdx2 | 1158 | 0.165 | 0.162 | 0.000 | 0.466 |
| form-events.mdx2 | 569 | 0.039 | 0.096 | 0.000 | 0.299 |
| forms-advanced.mdx2 | 1109 | 0.080 | 0.216 | 0.000 | 1.10 |
| markdown-mix.mdx2 | 677 | 0.053 | 0.129 | 0.000 | 0.501 |
| modules.mdx2 | 359 | 0.035 | 0.093 | 0.000 | 0.448 |
| multiselect.mdx2 | 1056 | 0.228 | 0.328 | 0.000 | 0.994 |
| service-orders.mdx2 | 5721 | 0.369 | 0.930 | 0.000 | 4.75 |
| simulator.mdx2 | 760 | 0.060 | 0.213 | 0.000 | 1.09 |
| streaming.mdx2 | 202 | 0.022 | 0.030 | 0.000 | 0.337 |
| strict-tolerant.mdx2 | 315 | 0.019 | 0.172 | 0.000 | 0.378 |
| themed.mdx2 | 811 | 0.119 | 0.148 | 0.000 | 1.61 |
| todo.mdx2 | 487 | 0.038 | 0.089 | 0.000 | 0.694 |

## 3. Scaling with document size

| cards | size | compile | first resolve | update (all nodes depend on it) | update (nothing depends on it) |
|---|---|---|---|---|---|
| 10 | 2 KiB | 0.394 | 0.469 | 0.339 | 0.001 |
| 100 | 22 KiB | 4.06 | 4.63 | 3.23 | 0.001 |
| 500 | 108 KiB | 19.51 | 24.32 | 15.63 | 0.001 |

## 3b. Interactive prototype (examples/service-orders.mdx2) — runtime cost per interaction

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 1.04 | 0.805 | 0.028 | 0.223 | 0.009 |
| 100 | 1.01 | 11.00 | 0.073 | 0.548 | 0.011 |
| 500 | 1.02 | 54.39 | 0.366 | 1.84 | 0.017 |

> Runtime only (no React/DOM). Rows come from host data (documents have a 4000-char line limit). The search keystroke uses random 2-letter queries, which match few rows, so it understates the cost of a broad query; "first render" is the full cost with every order visible.

## 4. Streaming: incremental parser vs re-parsing the whole prefix on every chunk

> The incremental parser commits a top-level item once the next top-level directive starts. A document that is one huge top-level item gets no benefit (known limit, see docs/decisions.md).

| document | chunks (16 chars) | incremental (ms) | naive re-parse (ms) | naive / incremental | final AST identical to full parse |
|---|---|---|---|---|---|
| calculator | 52 | 1.43 | 1.84 | 1.3× | yes |
| 100 cards, flat (100 top-level items) | 1278 | 16.32 | 1098.34 | 67.3× | yes |
| 100 cards inside ONE @grid (single top-level item) | 1391 | 1065.43 | 1068.87 | 1.0× | yes |

## 5. Patch vs regenerating the document

| approach | text to produce (chars) | ≈ tokens | apply time (ms) |
|---|---|---|---|
| regenerate full document | 602 | 151 | 0.103 |
| patch by id | 86 | 22 | 0.095 |

> Output size matters for an AI that must *write* the change; apply time is the host cost. The patch keeps untouched nodes' identity (see tests/phase2.test.tsx).

## 6. Memory (instances alive at once)

- 200 live calculator instances (compiled + rendered once): ≈ 54.5 KiB each
- after destroy: heap 6231 KiB above baseline

## 7. Size of the capability catalog an AI needs (teaching prompt)

| profile | chars | ≈ tokens |
|---|---|---|
| basic | 3120 | 780 |
| interactive | 6233 | 1559 |
| full | 6402 | 1601 |

> This is the whole compact catalog the host can hand to a model for that profile; it is generated from the registry, so it never drifts from the implementation.
