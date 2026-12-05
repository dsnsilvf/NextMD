| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 235.7 | 240 | ok | brotli 200.3 |
| isolated entrypoint | 14.6 | 15 | ok | brotli 12.8 |
| guest (JS+CSS) | 174.6 | 180 | ok | brotli 149.7 |
| worker | 90.4 | 92 | ok | brotli 77.5 |
| aggregate untrusted (isolated+guest+worker) | 279.6 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 244.8 | 248 | ok |  |
| playground JS | 665.2 | 690 | ok | brotli 562.9 |
| playground CSS | 8.4 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 515.4 | — | not budgeted | a page using both modes loads all four |
