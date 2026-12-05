# Geometry stress in chromium (headless, one machine; no real-time claim)

In-sandbox frame interval (rAF, 2.5 s window after load): mean / p95 / max ms. Host gap = worst rAF gap of the HOST page before / during / after (ms). Mutations = DOM mutations in the sandbox in the window.

| scenario | shapes in DOM | frame interval mean / p95 / max | frames | DOM mutations | host gap before / during / after |
|---|---:|---|---:|---:|---|
| simple 5000 | 5000 | 16.5 / 17 / 17 | 152 | 0 | 25 / 49 / 18 |
| complex 5000 | 5000 | 16.5 / 17 / 23 | 152 | 0 | 17 / 68 / 18 |
| transformed 500 groups×9 | 5000 | 16.6 / 17 / 25 | 151 | 0 | 18 / 67 / 18 |
| clips (30) 5000 | 5180 | 16.5 / 17 / 20 | 152 | 0 | 17 / 52 / 21 |
| animated requests 5000 (100 allowed) | 5000 | 16.5 / 17 / 17 | 152 | 0 | 17 / 67 / 17 |
| reactive 5000 @ 30 Hz timer | 5000 | 28.8 / 47 / 62 | 87 | 235000 | 17 / 48 / 17 |
| over the limit: 6000 | 0 | 16.5 / 17 / 17 | 152 | 0 | 17 / 45 / 17 |
