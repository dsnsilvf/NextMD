# NextMD security-layer benchmark — v2.4

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, linux; 2026-12-04T00:18:54.856Z
- Cells are **ns per operation (median / p95 / max over 15 samples)** unless stated. Runtime only. Other load on the machine is not controlled.

## 1. Authorization (`gate.check`, per call)

| case | ns / check |
|---|---|
| no security option (legacy: allow all) | 46.51 / 49.59 / 49.59 |
| trusted, state.write (allow) | 55.01 / 59.98 / 59.98 |
| trusted, events.external, event in allowlist | 71.17 / 80.05 / 80.05 |
| 5 scoped grants, matching the last one | 249.86 / 280.33 / 280.33 |
| untrusted, timer (ask → denied, no gesture) | 322.25 / 340.93 / 340.93 |
| locked, state.write (denied by lock) | 141.12 / 146.40 / 146.40 |

## 2. Events and interaction

| case | ns / op |
|---|---|
| makeSafeEvent (click, 4 fields) | 141.31 / 151.97 / 151.97 |

| case (8 clicks on each of 400 fresh instances) | ns / click (median / p95 / max of 5) | state changes applied / host events |
|---|---|---|
| no security option: `n++` | 4449.95 / 5915.76 / 5915.76 | 16000 / – |
| trusted, unlocked: `n++` | 3815.91 / 4547.62 / 4547.62 | 16000 / – |
| trusted, LOCKED: `n++` (denied, violation recorded) | 4118.18 / 4936.00 / 4936.00 | 0 / – |
| trusted, unlocked: `emit("chat.send")` | 4305.37 / 7425.04 / 7425.04 | – / 2000 |

## 3. Static capability analysis (`analyze`)

| document | ms (median / p95 / max) |
|---|---|
| 10 cards (2 KiB) | 0.0271 / 0.0498 / 0.0498 |
| 100 cards (23 KiB) | 0.2435 / 0.2479 / 0.2479 |
| 500 cards (114 KiB) | 1.38 / 1.53 / 1.53 |

## 4. Shared scheduler (virtual time: no real waiting)

| documents | timers admitted (cap 100) | ticks in 10 s virtual | CPU for 10 s virtual | per tick |
|---|---|---|---|---|
| 10 | 20 | 1000 | 6.9 ms | 6.92 µs |
| 100 | 100 | 5000 | 28.0 ms | 5.61 µs |
| 300 | 100 | 5000 | 27.4 ms | 5.48 µs |

## 5. Memory and lifecycle

| configuration | heap / instance (rendered) | heap after destroying all | create+render+destroy ×1000 |
|---|---|---|---|
| no security option | 36.0 KiB | 8850 KiB | 281 ms |
| profile trusted | 36.1 KiB | 8893 KiB | 272 ms |
| profile untrusted (locked) | 36.0 KiB | 8860 KiB | 266 ms |

