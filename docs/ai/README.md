# NextMD reference for AI authors
* `llms.txt` — compact reference = registry-generated catalog (`catalog.generated.txt`, from `host.catalog('full')`) + `guide.txt` (hand-written, verified gotchas and examples). Rebuild: `npx tsx benchmarks/expressiveness/scripts/gen-catalog.ts && npx tsx benchmarks/expressiveness/scripts/ai-docs.ts`.
* `modules/*.txt` — on-demand modules (canvas-geometry, components-slots, state-events, forms).
* Every ```mdx2 block is parsed, compiled (strict) and rendered with the real runtime by `ai-docs.ts`; the script fails if one is invalid.

## Sources of truth (Phase 2.7.6.2.1)
Nothing here is edited by hand except the two hand-written inputs; everything else is generated and pinned by `tests/catalog-consistency.test.ts` (a stale file fails the suite).
* Registry-derived: `packages/host/src/catalog.ts` (`host.catalog('full')`) → `catalog.generated.txt` → `llms.txt` (+ `guide.txt`). Applicable props per component, Drawing shape signatures, breakpoints, `justify`/`items` values, methods and global functions come from the registry/core/runtime, not from prose.
* v2: `src/core-head.txt` + `src/modules/*.md` (hand-written) + registry signatures → `v2/core.txt`, `v2/complete.txt`, `v2/modules/*`. Rebuild: `npx tsx scripts/gen-ai-v2.ts`.
* Rebuild llms: `npx tsx benchmarks/expressiveness/scripts/gen-catalog.ts && npx tsx benchmarks/expressiveness/scripts/ai-docs.ts` (afterwards `git checkout benchmarks/expressiveness/results/ai-docs.json`; that file is a historical result).
* Frozen, never edited: `docs/phase-2.7.4.2/references/*` and the snapshot in `docs/phase-2.7.6.2.1/snapshot-before/` (A/B baseline).
