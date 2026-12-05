| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 236.4 | 240 | ok | brotli 200.9 |
| isolated entrypoint | 14.6 | 15 | ok | brotli 12.8 |
| guest (JS+CSS) | 175.8 | 180 | ok | brotli 150.6 |
| worker | 90.7 | 92 | ok | brotli 77.7 |
| aggregate untrusted (isolated+guest+worker) | 281.2 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 246.3 | 248 | ok |  |
| playground JS | 668.3 | 690 | ok | brotli 565.6 |
| playground CSS | 9.0 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 517.6 | — | not budgeted | a page using both modes loads all four |
