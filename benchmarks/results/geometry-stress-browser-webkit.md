# Geometry stress in webkit (headless, one machine; no real-time claim)

In-sandbox frame interval (rAF, 2.5 s window after load): mean / p95 / max ms. Host gap = worst rAF gap of the HOST page before / during / after (ms). Mutations = DOM mutations in the sandbox in the window.

| scenario | shapes in DOM | frame interval mean / p95 / max | frames | DOM mutations | host gap before / during / after |
|---|---:|---|---:|---:|---|
| simple 5000 | 5000 | 16.1 / 17 / 17 | 156 | 0 | 20 / 136 / 17 |
| complex 5000 | 5000 | 16.1 / 17 / 18 | 156 | 0 | 17 / 198 / 18 |
| transformed 500 groups×9 | 5000 | 16.2 / 17 / 33 | 155 | 0 | 17 / 147 / 18 |
| clips (30) 5000 | 5180 | 16.1 / 17 / 21 | 156 | 0 | 17 / 123 / 48 |
| animated requests 5000 (100 allowed) | 5000 | 16.1 / 17 / 17 | 156 | 0 | 18 / 158 / 40 |
| reactive 5000 @ 30 Hz timer | 5000 | 29.3 / 63 / 69 | 87 | 210000 | 17 / 94 / 54 |
| over the limit: 6000 | 0 | 16.1 / 17 / 17 | 156 | 0 | 17 / 40 / 17 |
