| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 237.1 | 240 | ok | brotli 201.4 |
| isolated entrypoint | 14.6 | 15 | ok | brotli 12.8 |
| guest (JS+CSS) | 176.3 | 180 | ok | brotli 151.1 |
| worker | 90.7 | 92 | ok | brotli 77.7 |
| aggregate untrusted (isolated+guest+worker) | 281.6 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 247.0 | 248 | ok |  |
| playground JS | 671.5 | 690 | ok | brotli 568.1 |
| playground CSS | 9.0 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 518.7 | — | not budgeted | a page using both modes loads all four |
