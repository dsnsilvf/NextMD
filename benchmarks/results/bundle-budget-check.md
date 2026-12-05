| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 239.5 | 240 | ok | brotli 203.3 |
| isolated entrypoint | 14.6 | 15 | ok | brotli 12.8 |
| guest (JS+CSS) | 176.5 | 180 | ok | brotli 151.5 |
| worker | 91.0 | 92 | ok | brotli 77.9 |
| aggregate untrusted (isolated+guest+worker) | 282.1 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 247.7 | 248 | ok |  |
| playground JS | 677.4 | 690 | ok | brotli 573.8 |
| playground CSS | 8.9 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 521.7 | — | not budgeted | a page using both modes loads all four |
