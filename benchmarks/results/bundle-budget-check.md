| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 235.2 | 240 | ok | brotli 199.9 |
| isolated entrypoint | 14.4 | 15 | ok | brotli 12.6 |
| guest (JS+CSS) | 173.4 | 180 | ok | brotli 148.5 |
| worker | 91.0 | 92 | ok | brotli 77.8 |
| aggregate untrusted (isolated+guest+worker) | 278.9 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 244.3 | 248 | ok |  |
| playground JS | 657.5 | 690 | ok | brotli 556.5 |
| playground CSS | 8.3 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 514.1 | — | not budgeted | a page using both modes loads all four |
