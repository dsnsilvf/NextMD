# AI-generation efficiency harness (Phase 2.7.1) — protocol and runner

**Status: runner implemented and tested offline; NO model was called and NO results exist.** Calling a model costs money and needs the user's authorization and API key; none was given. Nothing in this repository reports generation success rates.

## What it measures (when run)
For each task `T` (the scenario briefs in `benchmarks/expressiveness/scenarios/*/manifest.json`) and each technology `X`:
1. the model receives the brief + the compact reference for `X` (NextMD: `docs/ai/llms.txt`) and writes a complete solution;
2. the solution is validated mechanically: NextMD → parser/validator/runtime diagnostics (0 errors), required texts present in the rendered output; others → required texts in the built page;
3. up to `N` repair rounds are given the diagnostics (NextMD) or the build/console errors (others);
4. recorded: pass/fail per round, input/output tokens as reported by the provider (not estimated), wall time.

## Rules
* The agent that built this repository is **not** an independent evaluator and must not judge outputs; only the mechanical checks above count.
* Fixed prompt template, temperature and model id are written into the result file; every run keeps raw outputs.
* Report per-task results and variance (≥ 5 samples per cell); never aggregate into a single "success rate" claim; preliminary ≠ universal.

## Runner
`npx tsx benchmarks/ai-harness/run.ts --dry-run` validates the harness itself with fixtures (the reference NextMD solutions must pass; a deliberately broken document must fail). `--provider <module>` plugs in a provider implementing `complete(prompt): Promise<{text, inputTokens, outputTokens}>`; running it requires the owner's explicit go-ahead.

## Dry-run findings (2026-12-04, harness validated offline)
The harness validated the 10 NextMD references: 8 pass; B06 and B10 fail for known reasons recorded in `run.ts` (default UI strings are Portuguese; interaction-only text inside a closed modal).
