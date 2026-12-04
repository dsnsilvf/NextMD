| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 234.3 | 240 | ok | brotli 199.1 |
| isolated entrypoint | 13.6 | 15 | ok | brotli 12.0 |
| guest (JS+CSS) | 172.5 | 180 | ok | brotli 147.7 |
| worker | 90.2 | 92 | ok | brotli 77.2 |
| aggregate untrusted (isolated+guest+worker) | 276.4 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 243.1 | 248 | ok |  |
| playground JS | 654.8 | 690 | ok | brotli 554.9 |
| playground CSS | 8.3 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 510.7 | — | not budgeted | a page using both modes loads all four |
