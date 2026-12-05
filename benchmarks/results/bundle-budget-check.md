| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 238.0 | 240 | ok | brotli 202.0 |
| isolated entrypoint | 14.6 | 15 | ok | brotli 12.7 |
| guest (JS+CSS) | 174.4 | 180 | ok | brotli 149.4 |
| worker | 90.0 | 92 | ok | brotli 77.0 |
| aggregate untrusted (isolated+guest+worker) | 279.0 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 247.1 | 248 | ok |  |
| playground JS | 662.8 | 690 | ok | brotli 561.0 |
| playground CSS | 8.3 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 517.0 | — | not budgeted | a page using both modes loads all four |
