# Phase 2.7.4 — AI generation matrix (harness ready; **NOT executed: no authorization to call models in this phase**)

All results of the matrix below are **PENDING**. Running them calls a model (cost). Baseline already on record: `results/run-1796474812829.json` (2.7.3, `docs/ai/llms.txt`, claude-cli:sonnet, 5 samples × 10 scenarios, 1 repair): first-try clean 22/50, final pass 49/50, final clean 42/50 (re-diagnosed in `docs/phase-2.7.4/first-round-diagnostics.json`).

| # | configuration | command (after authorization) |
|---|---|---|
| 1 | 2.7.3 docs | already measured (above); re-run only against this branch's validator to compare like with like: `--reference=docs/ai/llms.txt --label=273-docs` |
| 2 | 2.7.4 core only | `npx tsx benchmarks/ai-harness/run.ts --run --provider=cli --model=sonnet --samples=5 --scenarios=B01,…,B10 --reference=docs/ai/v2/core.txt --label=274-core` |
| 3 | core + task modules | same, plus `--modules=auto` and `--label=274-core-modules` |
| 4 | complete reference | `--reference=docs/ai/v2/complete.txt --label=274-complete` |
| 5 | reusable design system | needs a design-system document supplied as context (see `docs/phase-2.7.4/reuse-modes.md`); `--reference=docs/ai/v2/core.txt,<design-system file> --label=274-ds` |

Cold vs warm context: the harness sends the whole reference on every call (cold). Warm/cached cost is a provider feature (prompt caching) and is not simulated. Reported per cell: input/output tokens (provider-reported), rounds, first-try clean, first-round diagnostics (`firstErrors`), final pass/clean, ms. Model id, temperature, reference files and character count are written to the result file.
