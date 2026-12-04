# NextMD — Expressiveness, token efficiency and AI-generation benchmark

Branch `benchmark/expressiveness`, baseline commit `1e0d649` (phase-2.6-isolation, tree verified clean before starting). No NextMD source, grammar, budget or security mechanism was modified; everything here is additive (`benchmarks/expressiveness/`, `docs/ai/`).

Final report (Portuguese): `docs/relatorio-expressividade.md`. Raw tables: `reports/relatorio-tabelas.md`. Structured results: `results/*.json|csv`.

## Layout
`scenarios/<Bxx>/manifest.json` (requirements, design reference, required text) · `scenarios/icons.svg|json` (shared 31-icon set = NextMD built-ins) · `implementations/<tech>/<Bxx>/` (sources; `dist/` is generated) · `screenshots/` · `results/` · `scripts/` · `reports/` · `dogfood/`.

## Commands (run from the repository root unless stated)
| Goal | Command |
|---|---|
| Install baseline toolchain (Tailwind 4.3.5 CLI, Bootstrap 5.3.8, pixelmatch, pngjs) | `cd benchmarks/expressiveness && npm install` |
| Build baselines | `node benchmarks/expressiveness/scripts/build.mjs [B01\|all]` |
| Render + screenshots + structural probe (3 viewports, real Chromium) | `npx tsx benchmarks/expressiveness/scripts/shoot.ts <tech\|all> <Bxx\|all>` (`nextmd` = real isolated runtime) |
| Equivalence report + montage | `cd benchmarks/expressiveness && node scripts/compare.mjs B03` |
| Count tokens (o200k, cl100k, legacy Claude) | `cd benchmarks/expressiveness && node scripts/tokens.mjs` |
| Editing benchmark (E1–E3 on B03) | `node scripts/edits.mjs` and `npx tsx scripts/edits-validate-nextmd.ts` (from root) |
| Performance (9 rounds) | `npx tsx benchmarks/expressiveness/scripts/perf.ts` |
| Generate + validate the AI reference | `npx tsx benchmarks/expressiveness/scripts/gen-catalog.ts && npx tsx benchmarks/expressiveness/scripts/ai-docs.ts` |
| Build the independent AI package ZIP | `npx tsx benchmarks/expressiveness/scripts/package-ai.ts` |
| Tables / charts | `cd benchmarks/expressiveness && node scripts/report.mjs` |
| Dogfood site | `npx tsx benchmarks/expressiveness/dogfood/build.ts && npx tsx benchmarks/expressiveness/dogfood/shoot.ts` |
| Debug a NextMD document (CSS + DOM) | `npx tsx benchmarks/expressiveness/scripts/inspect.ts file.mdx2` |

## Scope actually executed
B01, B02, B03 in all six technologies; B07, B08, B09 NextMD only (feasibility, no baselines); B04, B05, B06, B10 NOT attempted. See the report for everything not executed.
