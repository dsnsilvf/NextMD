# Geometry stress in webkit (headless, one machine; no real-time claim)

In-sandbox frame interval (rAF, 2.5 s window after load): mean / p95 / max ms. Host gap = worst rAF gap of the HOST page before / during / after (ms). Mutations = DOM mutations in the sandbox in the window.

| scenario | shapes in DOM | frame interval mean / p95 / max | frames | DOM mutations | host gap before / during / after |
|---|---:|---|---:|---:|---|
| simple 5000 | 5000 | 16.1 / 17 / 17 | 156 | 0 | 17 / 137 / 17 |
| complex 5000 | 5000 | 16.1 / 17 / 17 | 156 | 0 | 17 / 137 / 17 |
| transformed 500 groups×9 | 5000 | 16.0 / 17 / 17 | 156 | 0 | 17 / 108 / 17 |
| clips (30) 5000 | 5180 | 16.1 / 17 / 17 | 156 | 0 | 17 / 127 / 20 |
| animated requests 5000 (100 allowed) | 5000 | 16.2 / 17 / 37 | 155 | 0 | 17 / 118 / 17 |
| reactive 5000 @ 30 Hz timer | 5000 | 28.2 / 55 / 62 | 90 | 230000 | 17 / 87 / 17 |
| over the limit: 6000 | 0 | 16.1 / 17 / 17 | 156 | 0 | 17 / 37 / 51 |
