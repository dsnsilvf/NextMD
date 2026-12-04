| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 236.6 | 240 | ok | brotli 201.2 |
| isolated entrypoint | 14.4 | 15 | ok | brotli 12.6 |
| guest (JS+CSS) | 174.1 | 180 | ok | brotli 149.4 |
| worker | 91.4 | 92 | ok | brotli 78.0 |
| aggregate untrusted (isolated+guest+worker) | 279.9 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 245.6 | 248 | ok |  |
| playground JS | 660.0 | 690 | ok | brotli 558.6 |
| playground CSS | 8.3 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 516.5 | — | not budgeted | a page using both modes loads all four |
