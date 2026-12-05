| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 238.4 | 240 | ok | brotli 202.1 |
| isolated entrypoint | 14.6 | 15 | ok | brotli 12.8 |
| guest (JS+CSS) | 174.5 | 180 | ok | brotli 149.5 |
| worker | 90.2 | 92 | ok | brotli 77.2 |
| aggregate untrusted (isolated+guest+worker) | 279.3 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 247.4 | 248 | ok |  |
| playground JS | 663.4 | 690 | ok | brotli 561.3 |
| playground CSS | 8.3 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 517.7 | — | not budgeted | a page using both modes loads all four |
