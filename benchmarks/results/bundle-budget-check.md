| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 230.4 | 240 | ok | brotli 196.4 |
| isolated entrypoint | 13.6 | 15 | ok | brotli 12.0 |
| guest (JS+CSS) | 170.9 | 180 | ok | brotli 146.3 |
| worker | 87.2 | 92 | ok | brotli 74.8 |
| aggregate untrusted (isolated+guest+worker) | 271.8 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 238.4 | 248 | ok |  |
| playground JS | 645.8 | 690 | ok | brotli 547.8 |
| playground CSS | 8.1 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 502.1 | — | not budgeted | a page using both modes loads all four |
