| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 240.8 | 240 | OVER BUDGET | brotli 204.2 |
| isolated entrypoint | 14.8 | 15 | ok | brotli 12.9 |
| guest (JS+CSS) | 177.9 | 180 | ok | brotli 152.6 |
| worker | 91.0 | 92 | ok | brotli 77.9 |
| aggregate untrusted (isolated+guest+worker) | 283.6 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 249.0 | 248 | OVER BUDGET |  |
| playground JS | 680.3 | 690 | ok | brotli 575.8 |
| playground CSS | 9.0 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 524.4 | — | not budgeted | a page using both modes loads all four |
