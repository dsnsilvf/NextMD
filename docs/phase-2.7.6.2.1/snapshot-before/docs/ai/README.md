# NextMD reference for AI authors
* `llms.txt` — compact reference = registry-generated catalog (`catalog.generated.txt`, from `host.catalog('full')`) + `guide.txt` (hand-written, verified gotchas and examples). Rebuild: `npx tsx benchmarks/expressiveness/scripts/gen-catalog.ts && npx tsx benchmarks/expressiveness/scripts/ai-docs.ts`.
* `modules/*.txt` — on-demand modules (canvas-geometry, components-slots, state-events, forms).
* Every ```mdx2 block is parsed, compiled (strict) and rendered with the real runtime by `ai-docs.ts`; the script fails if one is invalid.
