# Geometry stress in firefox (headless, one machine; no real-time claim)

In-sandbox frame interval (rAF, 2.5 s window after load): mean / p95 / max ms. Host gap = worst rAF gap of the HOST page before / during / after (ms). Mutations = DOM mutations in the sandbox in the window.

| scenario | shapes in DOM | frame interval mean / p95 / max | frames | DOM mutations | host gap before / during / after |
|---|---:|---|---:|---:|---|
| simple 5000 | 5000 | 16.5 / 18 / 23 | 153 | 0 | 166 / 151 / 18 |
| complex 5000 | 5000 | 16.4 / 18 / 18 | 152 | 0 | 18 / 179 / 18 |
| transformed 500 groups×9 | 5000 | 16.4 / 18 / 18 | 152 | 0 | 18 / 119 / 18 |
| clips (30) 5000 | 5180 | 16.4 / 18 / 26 | 153 | 0 | 18 / 83 / 19 |
| animated requests 5000 (100 allowed) | 5000 | 16.4 / 18 / 18 | 152 | 0 | 18 / 73 / 18 |
| reactive 5000 @ 30 Hz timer | 5000 | 82.8 / 115 / 129 | 31 | 230000 | 18 / 121 / 18 |
| over the limit: 6000 | 0 | 16.5 / 18 / 18 | 152 | 0 | 18 / 45 / 53 |
