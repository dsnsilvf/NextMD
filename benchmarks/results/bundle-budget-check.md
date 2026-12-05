| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 239.6 | 240 | ok | brotli 203.3 |
| isolated entrypoint | 14.8 | 15 | ok | brotli 12.9 |
| guest (JS+CSS) | 176.8 | 180 | ok | brotli 151.6 |
| worker | 91.0 | 92 | ok | brotli 77.9 |
| aggregate untrusted (isolated+guest+worker) | 282.5 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 247.8 | 248 | ok |  |
| playground JS | 678.1 | 690 | ok | brotli 574.1 |
| playground CSS | 8.9 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 522.2 | — | not budgeted | a page using both modes loads all four |
