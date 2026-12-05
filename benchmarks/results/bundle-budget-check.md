| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 237.3 | 240 | ok | brotli 201.7 |
| isolated entrypoint | 14.6 | 15 | ok | brotli 12.8 |
| guest (JS+CSS) | 174.7 | 180 | ok | brotli 149.8 |
| worker | 90.8 | 92 | ok | brotli 77.8 |
| aggregate untrusted (isolated+guest+worker) | 280.2 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 245.5 | 248 | ok |  |
| playground JS | 670.3 | 690 | ok | brotli 567.4 |
| playground CSS | 9.0 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 517.5 | — | not budgeted | a page using both modes loads all four |
