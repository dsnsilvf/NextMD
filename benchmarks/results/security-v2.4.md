# NextMD security-layer benchmark — v2.4

- Node v26.13.1, 13th Gen Intel(R) Core(TM) i5-13420H ×12, linux; 2026-12-04T00:22:37.681Z
- Cells are **ns per operation (median / p95 / max over 15 samples)** unless stated. Runtime only. Other load on the machine is not controlled.

## 1. Authorization (`gate.check`, per call)

| case | ns / check |
|---|---|
| no security option (legacy: allow all) | 48.28 / 51.43 / 51.43 |
| trusted, state.write (allow) | 55.96 / 62.35 / 62.35 |
| trusted, events.external, event in allowlist | 66.80 / 79.02 / 79.02 |
| 5 scoped grants, matching the last one | 233.50 / 270.07 / 270.07 |
| untrusted, timer (ask → denied, no gesture) | 322.83 / 385.09 / 385.09 |
| locked, state.write (denied by lock) | 144.88 / 154.38 / 154.38 |

## 2. Events and interaction

| case | ns / op |
|---|---|
| makeSafeEvent (click, 4 fields) | 143.66 / 147.99 / 147.99 |

| case (8 clicks on each of 400 fresh instances) | ns / click (median / p95 / max of 5) | state changes applied / host events |
|---|---|---|
| no security option: `n++` | 4254.83 / 5727.12 / 5727.12 | 16000 / – |
| trusted, unlocked: `n++` | 4196.94 / 5242.19 / 5242.19 | 16000 / – |
| trusted, LOCKED: `n++` (denied, violation recorded) | 4670.54 / 9123.72 / 9123.72 | 0 / – |
| trusted, unlocked: `emit("chat.send")` | 3928.82 / 6285.17 / 6285.17 | – / 2000 |

## 3. Static capability analysis (`analyze`)

| document | ms (median / p95 / max) |
|---|---|
| 10 cards (2 KiB) | 0.0217 / 0.0282 / 0.0282 |
| 100 cards (23 KiB) | 0.1816 / 0.2318 / 0.2318 |
| 500 cards (114 KiB) | 1.00 / 1.41 / 1.41 |

## 4. Shared scheduler (virtual time: no real waiting)

| documents | timers admitted (cap 100) | ticks in 10 s virtual | CPU for 10 s virtual | per tick |
|---|---|---|---|---|
| 10 | 20 | 1000 | 7.0 ms | 6.98 µs |
| 100 | 100 | 5000 | 27.7 ms | 5.55 µs |
| 300 | 100 | 5000 | 26.4 ms | 5.28 µs |

## 5. Memory and lifecycle

| configuration | heap / instance (rendered) | residual heap after destroying all (one-time caches/JIT; not per instance) | create+render+destroy ×1000 |
|---|---|---|---|
| no security option | 33.9 KiB | 8859 KiB | 256 ms |
| profile trusted | 34.0 KiB | 8902 KiB | 251 ms |
| profile untrusted (locked) | 33.9 KiB | 8869 KiB | 260 ms |

