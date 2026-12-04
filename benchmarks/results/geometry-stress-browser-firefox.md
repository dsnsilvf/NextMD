# Geometry stress in firefox (headless, one machine; no real-time claim)

In-sandbox frame interval (rAF, 2.5 s window after load): mean / p95 / max ms. Host gap = worst rAF gap of the HOST page before / during / after (ms). Mutations = DOM mutations in the sandbox in the window.

| scenario | shapes in DOM | frame interval mean / p95 / max | frames | DOM mutations | host gap before / during / after |
|---|---:|---|---:|---:|---|
| simple 5000 | 5000 | 16.5 / 18 / 18 | 152 | 0 | 225 / 171 / 18 |
| complex 5000 | 5000 | 16.4 / 18 / 18 | 152 | 0 | 18 / 121 / 18 |
| transformed 500 groups×9 | 5000 | 16.4 / 18 / 18 | 152 | 0 | 18 / 92 / 18 |
| clips (30) 5000 | 5180 | 16.4 / 18 / 18 | 152 | 0 | 18 / 68 / 23 |
| animated requests 5000 (100 allowed) | 5000 | 16.4 / 18 / 18 | 152 | 0 | 18 / 65 / 18 |
| reactive 5000 @ 30 Hz timer | 5000 | 104.5 / 119 / 123 | 24 | 230000 | 18 / 121 / 18 |
| over the limit: 6000 | 0 | 16.4 / 18 / 18 | 152 | 0 | 18 / 45 / 49 |
