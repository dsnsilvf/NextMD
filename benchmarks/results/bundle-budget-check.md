| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 239.0 | 240 | ok | brotli 202.8 |
| isolated entrypoint | 14.6 | 15 | ok | brotli 12.8 |
| guest (JS+CSS) | 176.1 | 180 | ok | brotli 151.0 |
| worker | 90.8 | 92 | ok | brotli 77.8 |
| aggregate untrusted (isolated+guest+worker) | 281.6 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 247.2 | 248 | ok |  |
| playground JS | 673.2 | 690 | ok | brotli 569.8 |
| playground CSS | 8.9 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 520.6 | — | not budgeted | a page using both modes loads all four |
