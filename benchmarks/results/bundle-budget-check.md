| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 238.9 | 240 | ok | brotli 202.5 |
| isolated entrypoint | 14.6 | 15 | ok | brotli 12.8 |
| guest (JS+CSS) | 174.6 | 180 | ok | brotli 149.6 |
| worker | 90.5 | 92 | ok | brotli 77.4 |
| aggregate untrusted (isolated+guest+worker) | 279.7 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 247.9 | 248 | ok |  |
| playground JS | 664.3 | 690 | ok | brotli 562.3 |
| playground CSS | 8.3 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 518.6 | — | not budgeted | a page using both modes loads all four |
