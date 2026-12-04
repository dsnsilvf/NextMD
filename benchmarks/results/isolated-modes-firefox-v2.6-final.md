# Isolated mode (Worker architecture) — firefox — v2.6-final

13th Gen Intel(R) Core(TM) i5-13420H ×12; 2026-12-04T10:53:47.549Z; 5 rounds (1 warm-up discarded); cells = median / p95.

| metric | value |
|---|---|
| init → ready, 1 doc (ms) | 89.0 / 96.0 |
| 20 concurrent inits, total (ms) | 1028.0 / 1090.0 |
| suspend call (ms, host side) | 0.00 / 1.00 |
| resume call (ms, host side) | 0.00 / 0.00 |
| destroy call (ms, host side) | 2.00 / 2.00 |
| host frame gap, 0 live docs: mean / max (ms) | 16.6 / 17.2 / 18.0 / 38.0 |
| host frame gap, 1 live doc | 16.6 / 16.9 / 18.0 / 42.0 |
| host frame gap, 10 live docs | 16.6 / 16.6 / 18.0 / 28.0 |
| host frame gap, 30 live docs | 16.6 / 16.6 / 18.0 / 21.0 |
| host JS heap per live doc (Chromium only; iframe heaps are NOT included) | n/a in this engine |
| messaging scenario (60 messages, live budget 6): add 2 ms; live 6; iframes 6; frame gap mean 16.4 / max 18 ms; destroy 38 ms; iframes left 0 | |

Not measured: memory of the sandbox processes (no cross-engine API; Chromium `measureUserAgentSpecificMemory` needs cross-origin isolation). Frame gaps are rAF intervals on a headless, possibly throttled page: relative comparisons across rows only.
