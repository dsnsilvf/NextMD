# Isolated rendering cost — v2.6

- Chromium (Playwright cache), 13th Gen Intel(R) Core(TM) i5-13420H ×12; 2026-12-04T04:04:09.040Z; guest bundle 691 KiB js + 35 KiB css (uncompressed, injected per iframe).
- Cells: median / p95 / min–max over 7 sequential runs (2 warm-ups discarded).

| metric | ms |
|---|---|
| create → ready (1 document, sequential) | 79.0 / 82.0 / 76.8–82.0 |
| 20 documents created concurrently, all ready | 1268.4 / 1302.3 / 1242.6–1302.3 |
| host long tasks (>50 ms) observed during the whole run | 4 (max 75 ms) |
| host JS heap after run | 3.7 MiB |
