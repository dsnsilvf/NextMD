| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 239.6 | 240 | ok | brotli 203.4 |
| isolated entrypoint | 14.6 | 15 | ok | brotli 12.8 |
| guest (JS+CSS) | 176.7 | 180 | ok | brotli 151.6 |
| worker | 90.9 | 92 | ok | brotli 77.9 |
| aggregate untrusted (isolated+guest+worker) | 282.3 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 247.9 | 248 | ok |  |
| playground JS | 674.6 | 690 | ok | brotli 570.8 |
| playground CSS | 9.0 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 522.0 | — | not budgeted | a page using both modes loads all four |
