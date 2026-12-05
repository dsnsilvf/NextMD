# Phase 2.7.1 — Bundle composition audit

Reproduce: `npx tsx scripts/bundle-analysis.ts` (analysis only; never edits budgets) and `npm run check:bundle`.

| artefact | raw KiB | gzip KiB | main contributors (minified bytes) |
|---|---:|---:|---|
| host-inrealm | 708.1 | 237.1 | react-dom 205K, runtime 122K, renderer-react 90K, core 52K, markdown-it 51K |
| guest | 491.0 | 166.4 (+CSS = 174.2) | react-dom 205K, renderer-react 90K, markdown-it 51K, core 33K, entities 23K |
| worker | 278.9 | 91.7 | runtime 121K, components 50K, core 47K, host 32K, parser 24K |
| isolated parent | 39.9 | 14.4 | core 28K, isolated 12K |

## Findings
1. `react-dom` (~205K raw, ~40% of host and guest) is fixed cost; it cannot be removed without replacing React.
2. runtime/core/parser appear in worker **and** host by design: the untrusted path must not share code with the host realm. This duplication is a security property, not waste.
3. `markdown-it`+`entities` (~74K raw) are the largest removable-in-principle dependency, but Markdown prose is core language semantics.
4. The worker sits at 91.7/92 KiB and the host at 237.1/240: there is no headroom for new features without a real saving.

## Modularization decision
A trusted-catalog lazy runtime (components loaded on demand) would only help documents that use few components, adds a network/loader surface to the sandbox, and the measurable benefit is unproven. **Not adopted in 2.7.1**; revisit only with a measured prototype (same compression, budgets unchanged, no document-defined imports). Budgets were not changed.
