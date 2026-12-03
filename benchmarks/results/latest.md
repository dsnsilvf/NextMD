# NextMD benchmark run

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12
- 2026-12-03T19:50:30.011Z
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
| button-states.mdx2 | 1048 | 0.197 | 0.285 | 0.000 | 1.55 |
| calculator.mdx2 | 832 | 0.102 | 0.191 | 0.000 | 1.22 |
| carousel.mdx2 | 670 | 0.037 | 0.111 | 0.000 | 1.57 |
| collections.mdx2 | 1096 | 0.090 | 0.196 | 0.000 | 1.66 |
| components.mdx2 | 514 | 0.075 | 0.182 | 0.000 | 0.881 |
| controlled-modals.mdx2 | 717 | 0.051 | 0.144 | 0.000 | 0.676 |
| custom-params.mdx2 | 822 | 0.071 | 0.168 | 0.000 | 0.788 |
| dashboard.mdx2 | 602 | 0.037 | 0.092 | 0.000 | 1.30 |
| diagram.mdx2 | 1054 | 0.084 | 0.255 | 0.000 | 1.40 |
| errors.mdx2 | 404 | 0.037 | 0.232 | 0.000 | 0.507 |
| external-states.mdx2 | 1158 | 0.103 | 0.158 | 0.000 | 0.427 |
| form-events.mdx2 | 569 | 0.038 | 0.092 | 0.000 | 0.284 |
| forms-advanced.mdx2 | 1109 | 0.084 | 0.334 | 0.000 | 0.763 |
| markdown-mix.mdx2 | 677 | 0.061 | 0.061 | 0.000 | 0.603 |
| modules.mdx2 | 359 | 0.050 | 0.139 | 0.000 | 0.408 |
| multiselect.mdx2 | 1056 | 0.124 | 0.269 | 0.000 | 0.964 |
| service-orders.mdx2 | 5721 | 0.350 | 0.847 | 0.000 | 4.01 |
| simulator.mdx2 | 760 | 0.058 | 0.192 | 0.000 | 0.629 |
| streaming.mdx2 | 202 | 0.022 | 0.030 | 0.000 | 0.116 |
| strict-tolerant.mdx2 | 315 | 0.019 | 0.110 | 0.000 | 0.251 |
| themed.mdx2 | 811 | 0.063 | 0.143 | 0.000 | 1.03 |
| todo.mdx2 | 487 | 0.034 | 0.086 | 0.000 | 0.405 |

## 3. Scaling with document size

| cards | size | compile | first resolve | update (all nodes depend on it) | update (nothing depends on it) |
|---|---|---|---|---|---|
| 10 | 2 KiB | 0.385 | 0.480 | 0.362 | 0.002 |
| 100 | 22 KiB | 3.59 | 4.46 | 3.01 | 0.001 |
| 500 | 108 KiB | 18.72 | 22.93 | 15.25 | 0.001 |

## 3b. Interactive prototype (examples/service-orders.mdx2) — runtime cost per interaction

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 0.852 | 0.805 | 0.030 | 0.260 | 0.014 |
| 100 | 1.03 | 9.05 | 0.068 | 0.499 | 0.014 |
| 500 | 1.02 | 46.69 | 0.247 | 1.32 | 0.015 |

> Runtime only (no React/DOM). Includes list.search/where/sortBy over all orders, metrics, both charts and one card per visible order.

## 4. Streaming: incremental parser vs re-parsing the whole prefix on every chunk

> The incremental parser commits a top-level item once the next top-level directive starts. A document that is one huge top-level item gets no benefit (known limit, see docs/decisions.md).

| document | chunks (16 chars) | incremental (ms) | naive re-parse (ms) | naive / incremental | final AST identical to full parse |
|---|---|---|---|---|---|
| calculator | 52 | 1.34 | 1.80 | 1.3× | yes |
| 100 cards, flat (100 top-level items) | 1278 | 15.61 | 823.77 | 52.8× | yes |
| 100 cards inside ONE @grid (single top-level item) | 1391 | 924.47 | 912.59 | 1.0× | yes |

## 5. Patch vs regenerating the document

| approach | text to produce (chars) | ≈ tokens | apply time (ms) |
|---|---|---|---|
| regenerate full document | 602 | 151 | 0.100 |
| patch by id | 86 | 22 | 0.098 |

> Output size matters for an AI that must *write* the change; apply time is the host cost. The patch keeps untouched nodes' identity (see tests/phase2.test.tsx).

## 6. Memory (instances alive at once)

- 200 live calculator instances (compiled + rendered once): ≈ 54.5 KiB each
- after destroy: heap 6219 KiB above baseline

## 7. Size of the capability catalog an AI needs (teaching prompt)

| profile | chars | ≈ tokens |
|---|---|---|
| basic | 2957 | 740 |
| interactive | 5945 | 1487 |
| full | 6018 | 1505 |

> This is the whole compact catalog the host can hand to a model for that profile; it is generated from the registry, so it never drifts from the implementation.
