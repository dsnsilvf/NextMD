| unit | measured KiB gz | limit KiB | result | note |
|---|---:|---:|---|---|
| host | 235.9 | 240 | ok | brotli 200.6 |
| isolated entrypoint | 14.6 | 15 | ok | brotli 12.8 |
| guest (JS+CSS) | 174.8 | 180 | ok | brotli 149.8 |
| worker | 90.4 | 92 | ok | brotli 77.5 |
| aggregate untrusted (isolated+guest+worker) | 279.8 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 245.0 | 248 | ok |  |
| playground JS | 665.6 | 690 | ok | brotli 563.3 |
| playground CSS | 8.4 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 515.8 | — | not budgeted | a page using both modes loads all four |
