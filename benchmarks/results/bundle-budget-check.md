| unit | measured KiB gz | limit KiB | 2.7.3 ref limit | result | note |
|---|---:|---:|---:|---|---|
| host | 241.3 | 260 | 241 (over) | ok | brotli 204.6 |
| isolated entrypoint | 14.8 | 17 |  | ok | brotli 12.9 |
| guest (JS+CSS) | 177.8 | 195 | 180 | ok | brotli 152.5 |
| worker | 91.5 | 100 | 92 | ok | brotli 78.2 |
| aggregate untrusted (isolated+guest+worker) | 284.1 | 312 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 249.5 | 270 | 249 (over) | ok |  |
| playground JS | 681.2 | 750 | 690 | ok | brotli 576.4 |
| playground CSS | 8.9 | 12 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 525.3 | — | | not budgeted | a page using both modes loads all four |
