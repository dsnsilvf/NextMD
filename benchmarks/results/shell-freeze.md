# Renderer main-thread spin vs host responsiveness

A guest shell whose main thread busy-loops for 2.5 s (4 s observation, host rAF loop).

| engine | host frames | worst frame gap | result |
|---|---|---|---|
| chromium | 242 | 17 ms | host kept rendering |
| firefox | 94 | 2507 ms | host FROZEN while the guest main thread spun |
| webkit | 97 | 2501 ms | host FROZEN while the guest main thread spun |
