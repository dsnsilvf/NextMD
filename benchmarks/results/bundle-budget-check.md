| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 236.3 | 240 | ok | brotli 200.7 |
| isolated entrypoint | 14.6 | 15 | ok | brotli 12.8 |
| guest (JS+CSS) | 174.8 | 180 | ok | brotli 149.7 |
| worker | 90.7 | 92 | ok | brotli 77.7 |
| aggregate untrusted (isolated+guest+worker) | 280.1 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 245.4 | 248 | ok |  |
| playground JS | 666.2 | 690 | ok | brotli 563.7 |
| playground CSS | 8.4 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 516.4 | — | not budgeted | a page using both modes loads all four |
