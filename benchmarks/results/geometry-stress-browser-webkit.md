# Geometry stress in webkit (headless, one machine; no real-time claim)

In-sandbox frame interval (rAF, 2.5 s window after load): mean / p95 / max ms. Host gap = worst rAF gap of the HOST page before / during / after (ms). Mutations = DOM mutations in the sandbox in the window.

| scenario | shapes in DOM | frame interval mean / p95 / max | frames | DOM mutations | host gap before / during / after |
|---|---:|---|---:|---:|---|
| simple 5000 | 5000 | 16.1 / 17 / 17 | 156 | 0 | 17 / 118 / 17 |
| complex 5000 | 5000 | 16.1 / 17 / 17 | 156 | 0 | 17 / 134 / 17 |
| transformed 500 groups×9 | 5000 | 16.1 / 17 / 17 | 156 | 0 | 17 / 116 / 17 |
| clips (30) 5000 | 5180 | 16.1 / 17 / 17 | 156 | 0 | 17 / 122 / 45 |
| animated requests 5000 (100 allowed) | 5000 | 16.1 / 17 / 17 | 156 | 0 | 17 / 128 / 32 |
| reactive 5000 @ 30 Hz timer | 5000 | 27.3 / 54 / 63 | 92 | 230000 | 17 / 123 / 18 |
| over the limit: 6000 | 0 | 16.1 / 17 / 17 | 156 | 0 | 17 / 36 / 46 |
