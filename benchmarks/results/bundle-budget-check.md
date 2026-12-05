| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 238.6 | 240 | ok | brotli 202.4 |
| isolated entrypoint | 14.6 | 15 | ok | brotli 12.8 |
| guest (JS+CSS) | 174.5 | 180 | ok | brotli 149.5 |
| worker | 90.4 | 92 | ok | brotli 77.4 |
| aggregate untrusted (isolated+guest+worker) | 279.5 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 247.6 | 248 | ok |  |
| playground JS | 663.7 | 690 | ok | brotli 561.7 |
| playground CSS | 8.3 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 518.1 | — | not budgeted | a page using both modes loads all four |
