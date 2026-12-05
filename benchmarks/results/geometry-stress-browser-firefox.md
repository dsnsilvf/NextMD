# Geometry stress in firefox (headless, one machine; no real-time claim)

In-sandbox frame interval (rAF, 2.5 s window after load): mean / p95 / max ms. Host gap = worst rAF gap of the HOST page before / during / after (ms). Mutations = DOM mutations in the sandbox in the window.

| scenario | shapes in DOM | frame interval mean / p95 / max | frames | DOM mutations | host gap before / during / after |
|---|---:|---|---:|---:|---|
| simple 5000 | 5000 | 16.4 / 18 / 21 | 152 | 0 | 278 / 305 / 18 |
| complex 5000 | 5000 | 16.5 / 18 / 26 | 152 | 0 | 18 / 236 / 24 |
| transformed 500 groups×9 | 5000 | 16.4 / 18 / 20 | 152 | 0 | 26 / 101 / 18 |
| clips (30) 5000 | 5180 | 16.4 / 18 / 18 | 152 | 0 | 18 / 78 / 18 |
| animated requests 5000 (100 allowed) | 5000 | 16.5 / 18 / 18 | 152 | 0 | 18 / 85 / 19 |
| reactive 5000 @ 30 Hz timer | 5000 | 97.7 / 121 / 122 | 26 | 230000 | 18 / 134 / 18 |
| over the limit: 6000 | 0 | 16.4 / 18 / 19 | 153 | 0 | 18 / 43 / 41 |
