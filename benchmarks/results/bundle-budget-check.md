| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 231.1 | 240 | ok | brotli 197.0 |
| isolated entrypoint | 13.6 | 15 | ok | brotli 12.0 |
| guest (JS+CSS) | 171.6 | 180 | ok | brotli 146.8 |
| worker | 87.9 | 92 | ok | brotli 75.4 |
| aggregate untrusted (isolated+guest+worker) | 273.1 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 239.7 | 248 | ok |  |
| playground JS | 648.2 | 690 | ok | brotli 549.6 |
| playground CSS | 8.1 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 504.2 | — | not budgeted | a page using both modes loads all four |
