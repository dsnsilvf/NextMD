# Memory benchmarks (Phase 2.6)

Reproduce: `NMD_BROWSER=<engine> npx tsx benchmarks/memory.ts <label>` → `benchmarks/results/memory-<engine>-<label>.md` (full tables). No browser exposes a per-iframe heap API, so three kinds of evidence are kept apart:

| Kind | What | Valid for |
|---|---|---|
| **Direct, whole browser** | PSS summed over every process in the engine's process tree (`/proc/<pid>/smaps_rollup`) | total cost of N documents; residual after destroy; growth trend |
| **Direct, per target (Chromium only)** | CDP `Runtime.getHeapUsage` per page/iframe/worker target; worker target count | JS heap of the sandbox and Worker (reported 0.0 MiB because the shell/Worker heaps are not attributable to the host page target in headless Chromium; the number is **not** used) |
| **Indirect** | Δ PSS / N (per-document estimate), counts of iframes (DOM) and processes | order of magnitude only; includes shared and allocator effects |
Noise floor = spread of three baseline samples; smaller deltas are not interpreted. Controls with the same cycle shape but no NextMD logic separate "ours" from "engine behaviour".

## Results (this machine, headless, single run each; see result files)
| | Chromium | Firefox | WebKit (stubbed libs) |
|---|---:|---:|---:|
| 1 live document, Δ PSS | +33 MiB | +46 MiB | +39 MiB |
| per additional live doc (1→30), indirect | ≈11.6 MiB | ≈22 MiB | ≈17 MiB |
| 30 suspended / resumed vs live | ±0 (iframes stay; suspend frees no memory) | ≈ same | ≈ same |
| iframes / workers while 30 live | 30 / 30 (CDP) | 30 / n/a | 30 / n/a |
| after destroying 30 (Δ vs baseline) | −32 MiB (released) | +498 MiB | +264 MiB |
| repeated create+destroy (6 × 20 docs), slope cycles 2–6 | ≈ −1 MiB/cycle (no retention) | +137 MiB/cycle | +64 MiB/cycle |
| same after 25 s idle | −65 MiB vs baseline | +1229 MiB (from +1477) | +705 MiB (from +800) |
| control A (inert iframes, 700 KB srcdoc), slope | −10 | **+104** | +19 |
| control B (iframes + idle blob Worker), slope | −7 | +5 | +18 |

## Interpretation (what is and is not established)
* **Chromium:** destroyed documents release their memory (negative slope, 0 iframes, 0 workers). No leak demonstrated.
* **Suspend does not reduce memory**: `suspend()` pauses work; the iframe and its heap remain. To reclaim memory the host must destroy (the `LiveBudget` evicts to a static preview for this reason).
* **Firefox and WebKit retain memory of destroyed iframes lazily**: total PSS keeps rising across 6 cycles and only partly falls after 25 s idle. In Firefox the inert control A (no NextMD code at all) grows by a similar amount (+104 vs +137 MiB/cycle), so most of it is engine behaviour. In WebKit our cycles grow ≈ +64 vs ≈ +18 for controls: a NextMD-attributable part (~2 MiB per document) is **not explained**. An attempted mitigation (navigate to `about:blank` before removal) did not change the slope and was reverted.
* **Not established:** that memory is *bounded* under unbounded churn on Firefox/WebKit; per-document heap in any engine; WebKit numbers come from a stubbed environment. This is why R23 memory stays PARTIALLY_IMPLEMENTED for those engines.
* **Operational consequence (documented for hosts):** cap churn and live documents (`LiveBudget`, `createLazyIsolatedView`), prefer keeping a few iframes alive over rapid create/destroy loops on Firefox/WebKit, and monitor process memory in production.
* **Conditions to close:** a native (non-stubbed) WebKit environment, `about:memory` / WebKit memory-pressure hooks or a headful long-run soak (hours) to see whether retention plateaus; Firefox `memory-pressure` notification via Marionette.

## Tokenizers (R23, second half)
Token benchmarks use only verifiable tokenizers: OpenAI `o200k`/`cl100k` (via `gpt-tokenizer`) and the legacy `@anthropic-ai/tokenizer`. **No public offline tokenizer exists for current Claude models**, so counts for them are *unknown*, not "approximately" the legacy ones. The only verifiable source is Anthropic's `messages/count_tokens` endpoint: `benchmarks/tokens-official.ts` runs it, but it needs network, an API key, a model id and sends the example documents to the API — it was **not run** (no authorization to use an external service/credential). Condition to close: run it once with an authorized key and commit the output.
