| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 237.1 | 240 | ok | brotli 201.4 |
| isolated entrypoint | 14.4 | 15 | ok | brotli 12.6 |
| guest (JS+CSS) | 174.2 | 180 | ok | brotli 149.3 |
| worker | 91.7 | 92 | ok | brotli 78.3 |
| aggregate untrusted (isolated+guest+worker) | 280.4 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 246.1 | 248 | ok |  |
| playground JS | 663.4 | 690 | ok | brotli 561.5 |
| playground CSS | 8.3 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 517.4 | — | not budgeted | a page using both modes loads all four |
