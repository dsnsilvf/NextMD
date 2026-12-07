# Evaluation and repair protocol (versioned)

| | **bench-protocol-1** (default, frozen) | **bench-protocol-2** (`--protocol=2`) |
|---|---|---|
| Task statement | `Title. Theme: <design.theme>. Layout: <design.layout>.` (for B01–B06 this reads `undefined`: the design was never shown) | `briefFor(id, 2)`: every `design` entry, responsive behaviour, interactive count, icon count, feature list from the manifest |
| A round ends when | the document is **clean**: no error, no warning, required text present | the document is a **success**: clean AND every verifiable requirement and functional check met |
| Repair prompt | validator diagnostics + missing text | the same, plus `Requirements of the task that the document does not meet yet:` (their task wording; never a reference solution) |
| Metrics | First-Pass Clean (`firstTryPass`), `pass`, `cleanPass`, `warnings` | all of v1 (unchanged definitions) + **First-Pass Success** (`firstPassSuccess`), final `success`, `successRound` |
| Unverifiable requirements | not tracked | listed in every cell (`requirements.unverifiable`), never counted as met, never auto-approved |

Rules shared by both: only mechanical checks count; raw outputs, model id, temperature and the protocol name are written to the result file; historical result files carry no `protocol` field and mean v1.

**First-Pass Success is a statement about the verifiable part only.** Each scenario declares what it cannot verify (`UNVERIFIABLE` in `requirements.ts`: exact colours/sizes, subjective identity, layout that needs a browser…). A success never says those hold; the coverage per scenario (verifiable / verifiable + unverifiable) must be reported next to it.

Requirement kinds: *structural* (feature present in the source or rendered output) and *functional* (a scripted interaction on a fresh instance: type into a control, toggle, press a button/navigation item, then check the state or the visible text).
