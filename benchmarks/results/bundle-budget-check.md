| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 236.9 | 240 | ok | brotli 201.2 |
| isolated entrypoint | 14.6 | 15 | ok | brotli 12.8 |
| guest (JS+CSS) | 176.2 | 180 | ok | brotli 151.0 |
| worker | 90.7 | 92 | ok | brotli 77.6 |
| aggregate untrusted (isolated+guest+worker) | 281.5 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 246.8 | 248 | ok |  |
| playground JS | 669.0 | 690 | ok | brotli 566.3 |
| playground CSS | 9.0 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 518.4 | — | not budgeted | a page using both modes loads all four |
