| unit | measured KiB gz | limit KiB | 2.7.3 ref limit | result | note |
|---|---:|---:|---:|---|---|
| host | 240.7 | 260 | 241 | ok | brotli 204.2 |
| isolated entrypoint | 14.8 | 17 |  | ok | brotli 12.9 |
| guest (JS+CSS) | 177.8 | 195 | 180 | ok | brotli 152.5 |
| worker | 91.0 | 100 | 92 | ok | brotli 77.9 |
| aggregate untrusted (isolated+guest+worker) | 283.6 | 312 | 285 | ok |  |
| aggregate trusted/static (host+renderer CSS) | 248.9 | 270 | 249 | ok |  |
| playground JS | 680.2 | 750 | 690 | ok | brotli 575.6 |
| playground CSS | 8.9 | 12 | 9 | ok |  |
| (info) mixed page: host + isolated + guest + worker | 524.3 | — | | not budgeted | a page using both modes loads all four |
