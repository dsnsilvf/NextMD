# Geometry stress in firefox (headless, one machine; no real-time claim)

In-sandbox frame interval (rAF, 2.5 s window after load): mean / p95 / max ms. Host gap = worst rAF gap of the HOST page before / during / after (ms). Mutations = DOM mutations in the sandbox in the window.

| scenario | shapes in DOM | frame interval mean / p95 / max | frames | DOM mutations | host gap before / during / after |
|---|---:|---|---:|---:|---|
| simple 5000 | 5000 | 16.4 / 18 / 19 | 152 | 0 | 247 / 333 / 19 |
| complex 5000 | 5000 | 16.4 / 19 / 27 | 152 | 0 | 18 / 138 / 18 |
| transformed 500 groups×9 | 5000 | 16.4 / 18 / 24 | 152 | 0 | 23 / 113 / 19 |
| clips (30) 5000 | 5180 | 16.4 / 18 / 18 | 152 | 0 | 18 / 102 / 21 |
| animated requests 5000 (100 allowed) | 5000 | 16.4 / 18 / 18 | 152 | 0 | 18 / 94 / 18 |
| reactive 5000 @ 30 Hz timer | 5000 | 93.6 / 138 / 157 | 27 | 175000 | 18 / 169 / 39 |
| over the limit: 6000 | 0 | 16.4 / 18 / 18 | 152 | 0 | 18 / 46 / 49 |
