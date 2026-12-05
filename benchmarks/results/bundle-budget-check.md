| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 239.2 | 240 | ok | brotli 203.1 |
| isolated entrypoint | 14.6 | 15 | ok | brotli 12.8 |
| guest (JS+CSS) | 176.2 | 180 | ok | brotli 151.2 |
| worker | 91.0 | 92 | ok | brotli 77.9 |
| aggregate untrusted (isolated+guest+worker) | 281.8 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 247.4 | 248 | ok |  |
| playground JS | 673.6 | 690 | ok | brotli 570.3 |
| playground CSS | 8.9 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 521.0 | — | not budgeted | a page using both modes loads all four |
