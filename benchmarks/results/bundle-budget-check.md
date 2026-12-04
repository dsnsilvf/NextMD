| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 237.0 | 240 | ok | brotli 201.1 |
| isolated entrypoint | 14.4 | 15 | ok | brotli 12.6 |
| guest (JS+CSS) | 174.1 | 180 | ok | brotli 149.4 |
| worker | 91.7 | 92 | ok | brotli 78.4 |
| aggregate untrusted (isolated+guest+worker) | 280.2 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 246.0 | 248 | ok |  |
| playground JS | 663.2 | 690 | ok | brotli 561.2 |
| playground CSS | 8.3 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 517.2 | — | not budgeted | a page using both modes loads all four |
