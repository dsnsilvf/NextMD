# Token impact of explicit blocks (Phase 2.7)

Same documents, indentation syntax (commit fd261cc) vs explicit `{ }` blocks (this branch). Tokenizers: gpt-tokenizer o200k_base and cl100k_base. No model was run; these are counts of the source text.

| document | o200k old → new | cl100k old → new | bytes old → new | lines old → new |
|---|---|---|---|---|
| benchmark B01 | 241 → 255 (5.8%) | 242 → 256 (5.8%) | 631 → 667 | 12 → 17 |
| benchmark B02 | 346 → 360 (4.0%) | 349 → 363 (4.0%) | 1055 → 1091 | 21 → 26 |
| benchmark B03 | 670 → 720 (7.5%) | 671 → 721 (7.5%) | 1961 → 2109 | 63 → 81 |
| benchmark B07 | 362 → 380 (5.0%) | 363 → 381 (5.0%) | 1326 → 1374 | 30 → 37 |
| benchmark B08 | 313 → 318 (1.6%) | 312 → 317 (1.6%) | 689 → 699 | 12 → 14 |
| benchmark B09 | 424 → 457 (7.8%) | 420 → 453 (7.9%) | 1161 → 1241 | 54 → 67 |
| example button-states.mdx2 | 312 → 320 (2.6%) | 327 → 335 (2.4%) | 1053 → 1071 | 26 → 30 |
| example calculator.mdx2 | 251 → 264 (5.2%) | 255 → 268 (5.1%) | 840 → 876 | 28 → 33 |
| example carousel.mdx2 | 233 → 250 (7.3%) | 239 → 256 (7.1%) | 676 → 720 | 26 → 33 |
| example collections.mdx2 | 368 → 374 (1.6%) | 374 → 380 (1.6%) | 1105 → 1123 | 32 → 36 |
| example components.mdx2 | 176 → 191 (8.5%) | 179 → 194 (8.4%) | 517 → 557 | 24 → 31 |
| example controlled-modals.mdx2 | 228 → 251 (10.1%) | 234 → 257 (9.8%) | 726 → 780 | 36 → 47 |
| example custom-params.mdx2 | 245 → 261 (6.5%) | 245 → 261 (6.5%) | 824 → 864 | 30 → 38 |
| example dashboard.mdx2 | 242 → 262 (8.3%) | 248 → 268 (8.1%) | 604 → 654 | 36 → 45 |
| example diagram.mdx2 | 407 → 410 (0.7%) | 411 → 414 (0.7%) | 1056 → 1064 | 27 → 29 |
| example external-states.mdx2 | 345 → 350 (1.4%) | 362 → 367 (1.4%) | 1185 → 1197 | 21 → 24 |
| example form-events.mdx2 | 156 → 170 (9.0%) | 164 → 178 (8.5%) | 574 → 608 | 20 → 26 |
| example forms-advanced.mdx2 | 322 → 328 (1.9%) | 327 → 333 (1.8%) | 1114 → 1126 | 27 → 30 |
| example markdown-mix.mdx2 | 202 → 220 (8.9%) | 217 → 235 (8.3%) | 689 → 739 | 41 → 49 |
| example modules.mdx2 | 116 → 130 (12.1%) | 120 → 134 (11.7%) | 360 → 402 | 24 → 32 |
| example multiselect.mdx2 | 323 → 344 (6.5%) | 333 → 354 (6.3%) | 1067 → 1119 | 28 → 36 |
| example seg-01-calculadora-bloqueada.mdx2 | 403 → 411 (2.0%) | 410 → 418 (2.0%) | 1235 → 1257 | 27 → 31 |
| example seg-02-formulario-eventos-externos.mdx2 | 169 → 178 (5.3%) | 180 → 189 (5.0%) | 689 → 709 | 24 → 29 |
| example seg-03-dashboard-transicoes.mdx2 | 221 → 230 (4.1%) | 225 → 234 (4.0%) | 633 → 663 | 23 → 29 |
| example seg-04-desenho-animado.mdx2 | 239 → 257 (7.5%) | 244 → 262 (7.4%) | 665 → 709 | 22 → 30 |
| example seg-05-simulador-movimento.mdx2 | 227 → 234 (3.1%) | 232 → 239 (3.0%) | 644 → 662 | 22 → 26 |
| example seg-06-jogo-da-velha.mdx2 | 464 → 473 (1.9%) | 465 → 474 (1.9%) | 1187 → 1209 | 29 → 33 |
| example seg-07-carrossel-eventos.mdx2 | 352 → 374 (6.3%) | 358 → 380 (6.1%) | 956 → 1016 | 29 → 39 |
| example seg-08-permissoes-revogadas.mdx2 | 210 → 213 (1.4%) | 221 → 224 (1.4%) | 712 → 720 | 25 → 27 |
| example seg-09-patch-capacidade-extra.mdx2 | 119 → 122 (2.5%) | 128 → 131 (2.3%) | 454 → 462 | 13 → 15 |
| example service-orders.mdx2 | 1706 → 1756 (2.9%) | 1741 → 1792 (2.9%) | 5757 → 5893 | 111 → 135 |
| example simulator.mdx2 | 293 → 299 (2.0%) | 296 → 302 (2.0%) | 762 → 776 | 23 → 26 |
| example themed.mdx2 | 270 → 284 (5.2%) | 276 → 290 (5.1%) | 816 → 856 | 36 → 43 |
| example todo.mdx2 | 140 → 147 (5.0%) | 148 → 155 (4.7%) | 488 → 514 | 21 → 26 |
| **TOTAL (34 documents)** | 11095 → 11593 (4.5%) | 11316 → 11815 (4.4%) | 34211 → 35527 | 1023 → 1250 |

## Reading

* Explicit blocks cost **+4.5 % o200k tokens** over 34 documents (benchmarks B01–B03, B07–B09: +1.6 % … +7.8 %), +3.9 % bytes, and about 22 % more lines (closing braces).
* The cost is concentrated in documents with many small nested containers (B03 dashboard +7.5 %, B09 design system +7.8 %); flat documents barely change (B08 +1.6 %).
* For scale: at the Phase 2.6 baseline B03 needed 670 tokens for NextMD versus 1 712–2 335 for the other technologies; with blocks it is 720. The advantage over the closest competitor is reduced from 2.55× to 2.38× in this single scenario. The token comparison against the other technologies was **not re-run** for the new revisions of B04–B10; only B01–B03 and B07–B09 exist.
* Not yet measured: reduction of generation errors (no model was run), the effect of the compact form (`@row { … }`) on tokens, and any saving from the grammar's positional arguments.
