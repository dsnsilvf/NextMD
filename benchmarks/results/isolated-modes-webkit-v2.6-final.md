# Isolated mode (Worker architecture) — webkit — v2.6-final

13th Gen Intel(R) Core(TM) i5-13420H ×12; 2026-12-04T10:54:34.444Z; 5 rounds (1 warm-up discarded); cells = median / p95.

| metric | value |
|---|---|
| init → ready, 1 doc (ms) | 36.0 / 38.0 |
| 20 concurrent inits, total (ms) | 420.0 / 494.0 |
| suspend call (ms, host side) | 0.00 / 0.00 |
| resume call (ms, host side) | 0.00 / 0.00 |
| destroy call (ms, host side) | 0.00 / 1.00 |
| host frame gap, 0 live docs: mean / max (ms) | 16.1 / 17.7 / 17.0 / 111.0 |
| host frame gap, 1 live doc | 16.9 / 17.4 / 68.0 / 105.0 |
| host frame gap, 10 live docs | 16.1 / 16.2 / 17.0 / 35.0 |
| host frame gap, 30 live docs | 16.8 / 17.1 / 89.0 / 113.0 |
| host JS heap per live doc (Chromium only; iframe heaps are NOT included) | n/a in this engine |
| messaging scenario (60 messages, live budget 6): add 5 ms; live 6; iframes 6; frame gap mean 17.0 / max 112 ms; destroy 3 ms; iframes left 0 | |

Not measured: memory of the sandbox processes (no cross-engine API; Chromium `measureUserAgentSpecificMemory` needs cross-origin isolation). Frame gaps are rAF intervals on a headless, possibly throttled page: relative comparisons across rows only.
