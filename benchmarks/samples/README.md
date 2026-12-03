# Samples for the size comparison

`benchmarks/run.ts` compares every file that shares a *stem* across the sub-directories here
(`nextmd/calculator.mdx2`, `mdx/calculator.mdx`, `json-tree/calculator.json`, …).

**Important — read before quoting numbers.**

- `nextmd/*` are real NextMD documents (copied from `examples/`).
- `mdx/*` and `json-tree/*` are **hand-written approximations made by the NextMD author** of "the same UI" in
  a React-component-in-MDX style and a generic JSON component-tree style. They are *not* output of any official
  tool, and they depend on a component library (`./ui`) that is not counted. Different authors/styles would give
  different sizes. Treat the result as an order of magnitude, not a verdict.
- The JSON tree is a generic shape, **not** A2UI's, OpenUI Lang's, mdocUI's or Rho MD's actual syntax.
  To compare with those languages, add a directory named after the language (e.g. `a2ui/calculator.json`) with a
  sample written *by someone who knows that language*; the runner picks it up automatically. Nothing is assumed.
- Token counts are an **estimate** (`chars / 4`); real tokenizers differ per model and per language.
