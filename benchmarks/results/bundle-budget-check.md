| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 239.4 | 240 | ok | brotli 203.0 |
| isolated entrypoint | 14.6 | 15 | ok | brotli 12.8 |
| guest (JS+CSS) | 176.4 | 180 | ok | brotli 151.1 |
| worker | 90.8 | 92 | ok | brotli 77.8 |
| aggregate untrusted (isolated+guest+worker) | 281.9 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 247.6 | 248 | ok |  |
| playground JS | 674.0 | 690 | ok | brotli 570.3 |
| playground CSS | 9.0 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 521.3 | — | not budgeted | a page using both modes loads all four |
