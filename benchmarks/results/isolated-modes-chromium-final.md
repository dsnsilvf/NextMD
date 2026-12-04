# Isolated mode (Worker architecture) — chromium — final

13th Gen Intel(R) Core(TM) i5-13420H ×12; 2026-12-04T13:23:11.160Z; 5 rounds (1 warm-up discarded); cells = median / p95.

| metric | value |
|---|---|
| init → ready, 1 doc (ms) | 148.4 / 156.7 |
| 20 concurrent inits, total (ms) | 1880.8 / 2003.1 |
| suspend call (ms, host side) | 0.00 / 0.10 |
| resume call (ms, host side) | 0.10 / 0.10 |
| destroy call (ms, host side) | 0.10 / 0.20 |
| host frame gap, 0 live docs: mean / max (ms) | 16.5 / 16.6 / 17.1 / 18.4 |
| host frame gap, 1 live doc | 16.3 / 16.6 / 17.2 / 17.7 |
| host frame gap, 10 live docs | 16.4 / 16.5 / 17.4 / 21.1 |
| host frame gap, 30 live docs | 16.5 / 16.5 / 17.4 / 17.7 |
| host JS heap per live doc (Chromium only; iframe heaps are NOT included) | -81.0 KiB |
| messaging scenario (60 messages, live budget 6): add 2 ms; live 6; iframes 6; frame gap mean 16.5 / max 20 ms; destroy 3 ms; iframes left 0 | |

Not measured: memory of the sandbox processes (no cross-engine API; Chromium `measureUserAgentSpecificMemory` needs cross-origin isolation). Frame gaps are rAF intervals on a headless, possibly throttled page: relative comparisons across rows only.
