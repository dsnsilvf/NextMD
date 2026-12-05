# Geometry stress in chromium (headless, one machine; no real-time claim)

In-sandbox frame interval (rAF, 2.5 s window after load): mean / p95 / max ms. Host gap = worst rAF gap of the HOST page before / during / after (ms). Mutations = DOM mutations in the sandbox in the window.

| scenario | shapes in DOM | frame interval mean / p95 / max | frames | DOM mutations | host gap before / during / after |
|---|---:|---|---:|---:|---|
| simple 5000 | 5000 | 16.9 / 22 / 59 | 149 | 0 | 97 / 328 / 19 |
| complex 5000 | 5000 | 16.6 / 25 / 64 | 151 | 0 | 45 / 66 / 38 |
| transformed 500 groups×9 | 5000 | 16.6 / 22 / 33 | 151 | 0 | 49 / 117 / 30 |
| clips (30) 5000 | 5180 | 17.8 / 35 / 85 | 141 | 0 | 31 / 69 / 68 |
| animated requests 5000 (100 allowed) | 5000 | 22.6 / 40 / 444 | 111 | 1 | 22 / 93 / 43 |
| reactive 5000 @ 30 Hz timer | 5000 | 79.0 / 186 / 213 | 32 | 65000 | 25 / 66 / 32 |
| over the limit: 6000 | 0 | 16.6 / 22 / 38 | 151 | 0 | 93 / 62 / 34 |
