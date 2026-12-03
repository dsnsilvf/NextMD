# Streaming parser benchmark — before

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12; 2026-12-03T20:33:08.614Z
- Parser only (IncrementalParser.write/finish). 1 warm-up + 7 timed runs per cell; median total; p95/p99/max are per-write() latencies of the median run.
- Chunking: char = 1 character per write; variable = 1–24 chars (seeded PRNG, seed 42); interrupted = variable chunking cut at 60% of the document (no finish of the remaining text).
- "naive" re-parses the whole accumulated text after every chunk (what a host without an incremental parser does). It is only run for variable chunking (1-char naive on the large documents takes minutes).

| document | chars | chunking | writes | runs | incremental total (ms) | p95 write (ms) | p99 write (ms) | max write (ms) | naive total (ms) | final AST == full parse |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---|
| flat: 100 top-level cards | 10482 | char | 10482 | 7 | 74 | 0.01 | 0.02 | 0.43 | n/a | yes |
| flat: 100 top-level cards | 10482 | variable | 828 | 7 | 6 | 0.01 | 0.02 | 0.33 | 248 | yes |
| flat: 100 top-level cards | 10482 | interrupted | 505 | 7 | 4 | 0.02 | 0.02 | 0.03 | n/a | n/a (cut) |
| one grid, 300 children | 19606 | char | 19606 | 1 | 14871 | 1.46 | 2.09 | 6.83 | n/a | yes |
| one grid, 300 children | 19606 | variable | 1558 | 7 | 1138 | 1.41 | 1.94 | 2.61 | 1127 | yes |
| one grid, 300 children | 19606 | interrupted | 926 | 7 | 393 | 0.81 | 1.16 | 1.86 | n/a | n/a (cut) |
| one grid, 800 children | 39806 | char | 39806 | 1 | 50287 | 2.45 | 3.22 | 7.75 | n/a | yes |
| one grid, 800 children | 39806 | variable | 3179 | 1 | 4060 | 2.45 | 3.30 | 4.81 | 4047 | yes |
| one grid, 800 children | 39806 | interrupted | 1905 | 1 | 1519 | 1.57 | 2.16 | 12.26 | n/a | n/a (cut) |
| deep nesting (24 levels × 4 items) | 3560 | char | 3560 | 7 | 172 | 0.10 | 0.17 | 0.49 | n/a | yes |
| deep nesting (24 levels × 4 items) | 3560 | variable | 291 | 7 | 13 | 0.07 | 0.11 | 0.30 | 13 | yes |
| deep nesting (24 levels × 4 items) | 3560 | interrupted | 179 | 7 | 6 | 0.06 | 0.08 | 0.10 | n/a | n/a (cut) |
| markdown-heavy (200 paragraphs under @card) | 9295 | char | 9295 | 7 | 521 | 0.10 | 0.19 | 0.45 | n/a | yes |
| markdown-heavy (200 paragraphs under @card) | 9295 | variable | 731 | 7 | 41 | 0.10 | 0.15 | 0.39 | 37 | yes |
| markdown-heavy (200 paragraphs under @card) | 9295 | interrupted | 446 | 7 | 18 | 0.07 | 0.15 | 0.93 | n/a | n/a (cut) |
| example: dashboard | 602 | char | 602 | 7 | 4 | 0.01 | 0.02 | 0.09 | n/a | yes |
| example: dashboard | 602 | variable | 54 | 7 | 1 | 0.02 | 0.02 | 0.02 | 1 | yes |
| example: dashboard | 602 | interrupted | 32 | 7 | 0 | 0.01 | 0.02 | 0.02 | n/a | n/a (cut) |
| example: service-orders | 5721 | char | 5721 | 7 | 130 | 0.07 | 0.09 | 0.64 | n/a | yes |
| example: service-orders | 5721 | variable | 458 | 7 | 11 | 0.07 | 0.09 | 0.11 | 79 | yes |
| example: service-orders | 5721 | interrupted | 282 | 7 | 3 | 0.02 | 0.03 | 0.05 | n/a | n/a (cut) |
| example: modules | 359 | char | 359 | 7 | 2 | 0.01 | 0.02 | 0.04 | n/a | yes |
| example: modules | 359 | variable | 32 | 7 | 0 | 0.02 | 0.02 | 0.02 | 1 | yes |
| example: modules | 359 | interrupted | 17 | 7 | 0 | 0.02 | 0.02 | 0.02 | n/a | n/a (cut) |
