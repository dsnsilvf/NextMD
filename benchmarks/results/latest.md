# NextMD benchmark run

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12
- 2026-12-04T01:05:37.058Z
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
| button-states.mdx2 | 1048 | 0.149 | 0.237 | 0.000 | 1.78 |
| calculator.mdx2 | 832 | 0.115 | 0.261 | 0.000 | 1.65 |
| carousel.mdx2 | 670 | 0.044 | 0.211 | 0.000 | 1.69 |
| collections.mdx2 | 1096 | 0.122 | 0.255 | 0.000 | 1.99 |
| components.mdx2 | 514 | 0.060 | 0.237 | 0.000 | 1.16 |
| controlled-modals.mdx2 | 717 | 0.059 | 0.252 | 0.000 | 0.805 |
| custom-params.mdx2 | 822 | 0.077 | 0.211 | 0.000 | 0.951 |
| dashboard.mdx2 | 602 | 0.044 | 0.246 | 0.000 | 1.96 |
| diagram.mdx2 | 1054 | 0.137 | 0.409 | 0.000 | 2.28 |
| errors.mdx2 | 404 | 0.112 | 0.660 | 0.000 | 1.83 |
| external-states.mdx2 | 1158 | 0.168 | 0.373 | 0.000 | 0.769 |
| form-events.mdx2 | 569 | 0.096 | 0.252 | 0.000 | 0.963 |
| forms-advanced.mdx2 | 1109 | 0.094 | 0.328 | 0.000 | 0.904 |
| markdown-mix.mdx2 | 677 | 0.071 | 0.081 | 0.000 | 0.793 |
| modules.mdx2 | 359 | 0.041 | 0.107 | 0.000 | 0.521 |
| multiselect.mdx2 | 1056 | 0.136 | 0.308 | 0.000 | 1.53 |
| seg-01-calculadora-bloqueada.mdx2 | 1219 | 0.066 | 0.142 | 0.000 | 1.14 |
| seg-02-formulario-eventos-externos.mdx2 | 684 | 0.039 | 0.106 | 0.000 | 0.513 |
| seg-03-dashboard-transicoes.mdx2 | 630 | 0.040 | 0.126 | 0.000 | 1.09 |
| seg-04-desenho-animado.mdx2 | 665 | 0.062 | 0.162 | 0.000 | 0.908 |
| seg-05-simulador-movimento.mdx2 | 642 | 0.045 | 0.132 | 0.000 | 0.811 |
| seg-06-jogo-da-velha.mdx2 | 1186 | 0.102 | 0.194 | 0.000 | 0.611 |
| seg-07-carrossel-eventos.mdx2 | 944 | 0.069 | 0.186 | 0.000 | 0.622 |
| seg-08-permissoes-revogadas.mdx2 | 699 | 0.036 | 0.098 | 0.000 | 0.420 |
| seg-09-patch-capacidade-extra.mdx2 | 448 | 0.012 | 0.039 | 0.000 | 0.209 |
| service-orders.mdx2 | 5721 | 0.414 | 1.05 | 0.000 | 4.23 |
| simulator.mdx2 | 760 | 0.067 | 0.231 | 0.000 | 0.753 |
| streaming.mdx2 | 202 | 0.025 | 0.035 | 0.000 | 0.151 |
| strict-tolerant.mdx2 | 315 | 0.022 | 0.349 | 0.000 | 0.552 |
| themed.mdx2 | 811 | 0.073 | 0.197 | 0.000 | 1.18 |
| todo.mdx2 | 487 | 0.040 | 0.120 | 0.000 | 0.457 |

## 3. Scaling with document size

| cards | size | compile | first resolve | update (all nodes depend on it) | update (nothing depends on it) |
|---|---|---|---|---|---|
| 10 | 2 KiB | 0.466 | 0.446 | 0.346 | 0.002 |
| 100 | 22 KiB | 5.00 | 5.30 | 3.64 | 0.002 |
| 500 | 108 KiB | 24.76 | 24.60 | 16.51 | 0.002 |

## 3b. Interactive prototype (examples/service-orders.mdx2) — runtime cost per interaction

| orders | compile | first render | search keystroke | change one order | toggle a modal flag |
|---|---|---|---|---|---|
| 5 | 1.28 | 0.869 | 0.026 | 0.253 | 0.010 |
| 100 | 1.26 | 11.51 | 0.063 | 0.488 | 0.025 |
| 500 | 1.13 | 42.94 | 0.220 | 1.70 | 0.016 |

> Runtime only (no React/DOM). Rows come from host data (documents have a 4000-char line limit). The search keystroke uses random 2-letter queries, which match few rows, so it understates the cost of a broad query; "first render" is the full cost with every order visible.

## 4. Streaming: incremental parser vs re-parsing the whole prefix on every chunk

> The incremental parser commits a top-level item once the next top-level directive starts. A document that is one huge top-level item gets no benefit (known limit, see docs/decisions.md).

| document | chunks (16 chars) | incremental (ms) | naive re-parse (ms) | naive / incremental | final AST identical to full parse |
|---|---|---|---|---|---|
| calculator | 52 | 0.907 | 2.47 | 2.7× | yes |
| 100 cards, flat (100 top-level items) | 1278 | 12.56 | 1032.90 | 82.2× | yes |
| 100 cards inside ONE @grid (single top-level item) | 1391 | 211.38 | 1164.27 | 5.5× | yes |

## 5. Patch vs regenerating the document

| approach | text to produce (chars) | ≈ tokens | apply time (ms) |
|---|---|---|---|
| regenerate full document | 602 | 151 | 0.172 |
| patch by id | 86 | 22 | 0.005 |

> Output size matters for an AI that must *write* the change; apply time is the host cost. The patch keeps untouched nodes' identity (see tests/phase2.test.tsx).

## 6. Memory (instances alive at once)

- 200 live calculator instances (compiled + rendered once): ≈ 35.6 KiB each (run with `node --expose-gc` via `npm run bench:gc` for a stable figure; without it this includes uncollected garbage)
- after destroy: heap 7738 KiB above baseline

## 7. Size of the capability catalog an AI needs (teaching prompt)

| profile | chars | ≈ tokens |
|---|---|---|
| basic | 4061 | 1016 |
| interactive | 7663 | 1916 |
| full | 7974 | 1994 |

> This is the whole compact catalog the host can hand to a model for that profile; it is generated from the registry, so it never drifts from the implementation.
