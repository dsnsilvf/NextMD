# Geometry stress in webkit (headless, one machine; no real-time claim)

In-sandbox frame interval (rAF, 2.5 s window after load): mean / p95 / max ms. Host gap = worst rAF gap of the HOST page before / during / after (ms). Mutations = DOM mutations in the sandbox in the window.

| scenario | shapes in DOM | frame interval mean / p95 / max | frames | DOM mutations | host gap before / during / after |
|---|---:|---|---:|---:|---|
| simple 5000 | 5000 | 16.1 / 17 / 17 | 156 | 0 | 22 / 161 / 17 |
| complex 5000 | 5000 | 16.1 / 17 / 17 | 156 | 0 | 17 / 136 / 21 |
| transformed 500 groups×9 | 5000 | 16.1 / 17 / 18 | 156 | 0 | 17 / 124 / 20 |
| clips (30) 5000 | 5180 | 16.1 / 17 / 19 | 156 | 0 | 17 / 153 / 79 |
| animated requests 5000 (100 allowed) | 5000 | 16.1 / 17 / 17 | 156 | 0 | 17 / 139 / 18 |
| reactive 5000 @ 30 Hz timer | 5000 | 26.8 / 55 / 63 | 94 | 225000 | 17 / 99 / 17 |
| over the limit: 6000 | 0 | 16.1 / 17 / 17 | 156 | 0 | 17 / 39 / 49 |
