# Isolated mode (Worker architecture) — chromium — v2.6-final

13th Gen Intel(R) Core(TM) i5-13420H ×12; 2026-12-04T10:52:47.716Z; 5 rounds (1 warm-up discarded); cells = median / p95.

| metric | value |
|---|---|
| init → ready, 1 doc (ms) | 90.3 / 96.5 |
| 20 concurrent inits, total (ms) | 1087.3 / 1105.0 |
| suspend call (ms, host side) | 0.00 / 0.10 |
| resume call (ms, host side) | 0.00 / 0.00 |
| destroy call (ms, host side) | 0.10 / 0.20 |
| host frame gap, 0 live docs: mean / max (ms) | 16.2 / 16.3 / 16.9 / 16.9 |
| host frame gap, 1 live doc | 16.3 / 16.6 / 16.9 / 17.0 |
| host frame gap, 10 live docs | 16.5 / 16.6 / 16.9 / 19.7 |
| host frame gap, 30 live docs | 16.5 / 16.6 / 16.9 / 17.0 |
| host JS heap per live doc (Chromium only; iframe heaps are NOT included) | -46.2 KiB |
| messaging scenario (60 messages, live budget 6): add 2 ms; live 6; iframes 6; frame gap mean 16.5 / max 17 ms; destroy 1 ms; iframes left 0 | |

Not measured: memory of the sandbox processes (no cross-engine API; Chromium `measureUserAgentSpecificMemory` needs cross-origin isolation). Frame gaps are rAF intervals on a headless, possibly throttled page: relative comparisons across rows only.
