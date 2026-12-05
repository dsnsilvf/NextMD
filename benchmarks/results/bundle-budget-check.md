| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 240.7 | 241 | ok | brotli 204.2 |
| isolated entrypoint | 14.8 | 15 | ok | brotli 12.9 |
| guest (JS+CSS) | 177.8 | 180 | ok | brotli 152.5 |
| worker | 91.0 | 92 | ok | brotli 77.9 |
| aggregate untrusted (isolated+guest+worker) | 283.6 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 248.9 | 249 | ok |  |
| playground JS | 680.2 | 690 | ok | brotli 575.6 |
| playground CSS | 8.9 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 524.3 | — | not budgeted | a page using both modes loads all four |
