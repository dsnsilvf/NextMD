| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 231.6 | 240 | ok | brotli 197.3 |
| isolated entrypoint | 13.6 | 15 | ok | brotli 12.0 |
| guest (JS+CSS) | 172.0 | 180 | ok | brotli 147.2 |
| worker | 88.1 | 92 | ok | brotli 75.6 |
| aggregate untrusted (isolated+guest+worker) | 273.7 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 240.3 | 248 | ok |  |
| playground JS | 649.4 | 690 | ok | brotli 550.5 |
| playground CSS | 8.3 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 505.3 | — | not budgeted | a page using both modes loads all four |
