# Geometry regression 2.5 → 2.6 (cell: buildScene + svg, 500 circles; median ms of 7 runs, interleaved)

Cause: the component specs gained optional geometry props (cap, join, miterLimit, shadow, clip, mask); the resolver wrote `props[name] = undefined` for every absent optional prop, enlarging every shape object (CPU-profile: `element` +14 %, GC +36 %). Fix: skip absent optional props without default. No validation was removed (all 701 tests pass). Slot logic was also moved out of the hot `element` method.

| run | 2.5 | 2.6 after fix |
|---|---:|---:|
| 1 |  1.152  |  1.158  |
| 2 |  1.127  |  1.173  |
| 3 |  1.143  |  1.174  |

Isolated profile (resolve / buildScene, ms): 2.5 = 2.64 / 0.37; 2.6 before = 2.85 / 0.41; 2.6 after = 2.34 / 0.33.

Residual: the combined cell is still ≈ +1–4 % vs 2.5 (was +6–9 %); the remainder is `sceneToSvg`/`buildScene` carrying the new validations (clip/mask lookup, dash/shadow checks, group-depth guard), which are intentionally kept. resolve and buildScene alone are now faster than in 2.5.
