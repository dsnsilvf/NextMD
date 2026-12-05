| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 236.3 | 240 | ok | brotli 200.7 |
| isolated entrypoint | 14.6 | 15 | ok | brotli 12.8 |
| guest (JS+CSS) | 175.0 | 180 | ok | brotli 149.9 |
| worker | 90.7 | 92 | ok | brotli 77.7 |
| aggregate untrusted (isolated+guest+worker) | 280.3 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 245.6 | 248 | ok |  |
| playground JS | 667.3 | 690 | ok | brotli 564.9 |
| playground CSS | 8.4 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 516.6 | — | not budgeted | a page using both modes loads all four |
