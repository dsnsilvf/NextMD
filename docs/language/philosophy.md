# NextMD language philosophy

**Human-first. AI-optimized. Design without unnecessary limits.**

* **Human-first** — a person can learn, read, write and change a document without an assistant. Structure is explicit (`{ }`), diagnostics name the problem and the fix, the formatter gives one canonical layout, and Markdown stays Markdown.
* **AI-optimized** — high semantic density, little boilerplate: positional arguments in schema order, leaf components without blocks, a generated compact catalog. Expressiveness *per token*, not fewest characters: names stay readable and consistent. Measured cost of explicit blocks over the indentation syntax: +4.5 % tokens (docs/phase-2.7/token-impact.md), accepted for robustness.
* **Expressiveness per token** — compare the same interface across technologies, and also the same language across revisions; report unfavourable numbers too.
* **Design freedom** — primitives plus composition, not a closed list of looks. (Status: syntax done in Phase 2.7 stage 1; box model, primitives, responsive layout and themes are tracked in docs/phase-2.7/traceability.md.)
* **Secure execution** — every freedom is granted inside the Phase 2.6 boundaries: isolated worker + sandboxed renderer, capability and resource brokers, deny-by-default. No claim of absolute security is made.
* **Progressive disclosure of complexity** — `@badge("Paid", color=green)` is one line; a custom, themed, responsive component is a composition of the same few ideas.
