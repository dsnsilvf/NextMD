# Geometry stress in webkit (headless, one machine; no real-time claim)

In-sandbox frame interval (rAF, 2.5 s window after load): mean / p95 / max ms. Host gap = worst rAF gap of the HOST page before / during / after (ms). Mutations = DOM mutations in the sandbox in the window.

| scenario | shapes in DOM | frame interval mean / p95 / max | frames | DOM mutations | host gap before / during / after |
|---|---:|---|---:|---:|---|
| simple 5000 | 5000 | 16.1 / 17 / 18 | 156 | 0 | 25 / 247 / 17 |
| complex 5000 | 5000 | 16.1 / 17 / 17 | 156 | 0 | 17 / 132 / 17 |
| transformed 500 groups×9 | 5000 | 16.1 / 17 / 17 | 156 | 0 | 17 / 129 / 28 |
| clips (30) 5000 | 5180 | 16.1 / 17 / 17 | 156 | 0 | 17 / 120 / 20 |
| animated requests 5000 (100 allowed) | 5000 | 16.1 / 17 / 17 | 156 | 0 | 17 / 129 / 17 |
| reactive 5000 @ 30 Hz timer | 5000 | 28.4 / 54 / 59 | 88 | 235000 | 17 / 104 / 17 |
| over the limit: 6000 | 0 | 16.1 / 17 / 17 | 156 | 0 | 17 / 27 / 54 |
