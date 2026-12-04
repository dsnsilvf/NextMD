| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 229.9 | 240 | ok | brotli 195.9 |
| isolated entrypoint | 13.2 | 15 | ok | brotli 11.6 |
| guest (JS+CSS) | 169.7 | 180 | ok | brotli 145.4 |
| worker | 86.9 | 92 | ok | brotli 74.4 |
| aggregate untrusted (isolated+guest+worker) | 269.8 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 237.8 | 248 | ok |  |
| playground JS | 643.4 | 690 | ok | brotli 545.8 |
| playground CSS | 8.1 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 499.8 | — | not budgeted | a page using both modes loads all four |
