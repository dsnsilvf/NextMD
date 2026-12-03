# Streaming parser benchmark — after

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12; 2026-12-03T20:37:40.412Z
- Parser only (IncrementalParser.write/finish). 1 warm-up + 7 timed runs per cell; median total; p95/p99/max are per-write() latencies of the median run.
- Chunking: char = 1 character per write; variable = 1–24 chars (seeded PRNG, seed 42); interrupted = variable chunking cut at 60% of the document (no finish of the remaining text).
- "naive" re-parses the whole accumulated text after every chunk (what a host without an incremental parser does). It is only run for variable chunking (1-char naive on the large documents takes minutes).

| document | chars | chunking | writes | runs | incremental total (ms) | p95 write (ms) | p99 write (ms) | max write (ms) | naive total (ms) | final AST == full parse |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---|
| flat: 100 top-level cards | 10482 | char | 10482 | 7 | 81 | 0.01 | 0.02 | 0.65 | n/a | yes |
| flat: 100 top-level cards | 10482 | variable | 828 | 7 | 7 | 0.02 | 0.02 | 0.18 | 282 | yes |
| flat: 100 top-level cards | 10482 | interrupted | 505 | 7 | 4 | 0.01 | 0.02 | 0.02 | n/a | n/a (cut) |
| one grid, 300 children | 19606 | char | 19606 | 7 | 766 | 0.07 | 0.11 | 1.52 | n/a | yes |
| one grid, 300 children | 19606 | variable | 1558 | 7 | 71 | 0.07 | 0.13 | 1.02 | 1317 | yes |
| one grid, 300 children | 19606 | interrupted | 926 | 7 | 27 | 0.05 | 0.07 | 0.54 | n/a | n/a (cut) |
| one grid, 800 children | 39806 | char | 39806 | 1 | 3413 | 0.16 | 0.26 | 1.08 | n/a | yes |
| one grid, 800 children | 39806 | variable | 3179 | 7 | 269 | 0.15 | 0.22 | 0.59 | 4472 | yes |
| one grid, 800 children | 39806 | interrupted | 1905 | 7 | 103 | 0.09 | 0.11 | 0.58 | n/a | n/a (cut) |
| deep nesting (24 levels × 4 items) | 3560 | char | 3560 | 7 | 147 | 0.06 | 0.10 | 0.31 | n/a | yes |
| deep nesting (24 levels × 4 items) | 3560 | variable | 291 | 7 | 12 | 0.06 | 0.08 | 0.27 | 14 | yes |
| deep nesting (24 levels × 4 items) | 3560 | interrupted | 179 | 7 | 5 | 0.05 | 0.05 | 0.10 | n/a | n/a (cut) |
| markdown-heavy (200 paragraphs under @card) | 9295 | char | 9295 | 7 | 277 | 0.05 | 0.06 | 0.30 | n/a | yes |
| markdown-heavy (200 paragraphs under @card) | 9295 | variable | 731 | 7 | 22 | 0.05 | 0.07 | 0.43 | 34 | yes |
| markdown-heavy (200 paragraphs under @card) | 9295 | interrupted | 446 | 7 | 9 | 0.03 | 0.06 | 0.57 | n/a | n/a (cut) |
| example: dashboard | 602 | char | 602 | 7 | 4 | 0.01 | 0.02 | 0.03 | n/a | yes |
| example: dashboard | 602 | variable | 54 | 7 | 1 | 0.02 | 0.03 | 0.03 | 2 | yes |
| example: dashboard | 602 | interrupted | 32 | 7 | 0 | 0.01 | 0.01 | 0.01 | n/a | n/a (cut) |
| example: service-orders | 5721 | char | 5721 | 7 | 96 | 0.04 | 0.05 | 0.47 | n/a | yes |
| example: service-orders | 5721 | variable | 458 | 7 | 9 | 0.04 | 0.05 | 0.48 | 89 | yes |
| example: service-orders | 5721 | interrupted | 282 | 7 | 4 | 0.02 | 0.03 | 0.04 | n/a | n/a (cut) |
| example: modules | 359 | char | 359 | 7 | 3 | 0.01 | 0.02 | 0.05 | n/a | yes |
| example: modules | 359 | variable | 32 | 7 | 0 | 0.01 | 0.01 | 0.01 | 1 | yes |
| example: modules | 359 | interrupted | 17 | 7 | 0 | 0.01 | 0.01 | 0.01 | n/a | n/a (cut) |
