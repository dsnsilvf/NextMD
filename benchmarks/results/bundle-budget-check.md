| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 237.3 | 240 | ok | brotli 201.4 |
| isolated entrypoint | 14.4 | 15 | ok | brotli 12.6 |
| guest (JS+CSS) | 174.2 | 180 | ok | brotli 149.3 |
| worker | 92.0 | 92 | ok | brotli 78.7 |
| aggregate untrusted (isolated+guest+worker) | 280.6 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 246.3 | 248 | ok |  |
| playground JS | 664.1 | 690 | ok | brotli 561.8 |
| playground CSS | 8.3 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 517.9 | — | not budgeted | a page using both modes loads all four |
