<div align="center">

# NextMD

### The simplicity of Markdown. The power of a framework.

A declarative interface language designed for humans and optimized for AI.

**Write less. Render more.**

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)
![Status](https://img.shields.io/badge/Status-Experimental-orange?style=flat-square)
![AI Native](https://img.shields.io/badge/AI-Native-6366f1?style=flat-square)

[Documentation](docs/spec.md) · [Playground](apps/playground) · [Examples](examples) · [Benchmarks](benchmarks)

<br>

<img src="docs/assets/dashboard.png" alt="A NextMD analytics card rendered in dark mode" width="31%"> <img src="docs/assets/login.png" alt="A NextMD sign-in form" width="31%"> <img src="docs/assets/architecture.png" alt="A NextMD architecture diagram" width="31%">

<sub>Dashboards · Applications · Vector diagrams — real output of the NextMD runtime, rendered in Chromium (`scripts/readme-shots.ts`).</sub>

</div>

---

## What is NextMD?

NextMD is a declarative interface language that extends the simplicity of Markdown into a rich, reactive and customizable interface system.

Write documents, dashboards, forms, diagrams and interactive applications using a single, human-readable language.

No application-level HTML, CSS or JavaScript required for supported declarative interfaces.

NextMD is built around four principles:

- **Human-first** — simple enough to write by hand.
- **AI-optimized** — designed for efficient code generation.
- **Expressive** — build interfaces without unnecessary boilerplate.
- **Secure by design** — controlled execution with explicit trust boundaries.

## Markdown, but with possibilities.

Markdown is excellent for writing documents.

NextMD takes that simplicity further by introducing components, layouts, state, expressions, events, themes and vector graphics. Structure is explicit: children live inside `{ … }` blocks, and indentation is only cosmetic.

```text
# Sales Dashboard

@grid(3) {
  @metric("Revenue", "$24,580", trend="+12%")
  @metric("Customers", 148)
  @metric("Orders", 32, trend="-3%")
}

@card("Revenue overview") {
  @chart.bar {
    Jan: 12000
    Feb: 18000
    Mar: 24580
  }
}

@table {
  Product | Sales | Stock
  Mouse | 120 | 12
  Keyboard | 80 | 5
  Mousepad | 45 | 0
}
```

Readable source. Structured interfaces. Real rendering.

## Reactive by nature

NextMD provides a native reactive runtime.

Declare state, compute values and bind components directly to data.

```text
@state quantity = 5
@computed total = quantity * 49.90

# Order calculator

@slider("Quantity", bind=quantity, min=1, max=100)

@metric("Total", format.currency(total, "USD"))

@if total > 500 {
  @alert.info("Free shipping!")
}
```

When the quantity changes, dependent values update automatically.

No event listeners, manual DOM updates or application-level JavaScript required for this interaction.

## Written in NextMD

Real documents from `benchmarks/stress/` (832–1182 characters each), rendered in the isolated mode of Chromium. Nothing here is a mock-up: run `npx tsx benchmarks/stress/run.ts` to regenerate them.

| Financial dashboard | Messaging (independent scroll regions) |
|---|---|
| ![Financial dashboard](docs/assets/phase271/A-financial-desktop.png) | ![Messaging app](docs/assets/phase271/B-messaging-desktop.png) |
| **E-commerce** | **Developer tools (dark theme)** |
| ![Store page](docs/assets/phase271/E-ecommerce-desktop.png) | ![Dev tools](docs/assets/phase271/D-devtools-desktop.png) |

## Features

| Capability | Description |
|---|---|
| Declarative syntax | Express interfaces through concise, readable documents. |
| Native Markdown | Combine natural language with structured components. |
| Reactive runtime | State, computed values, bindings and declarative events. |
| Token efficiency | Reduce repetitive syntax when generating interfaces with AI. |
| Component composition | Build reusable interface structures and design patterns. |
| Theming | Customize visual identities using tokens, styles, variants and theme-defined breakpoints. |
| Application layouts | Fixed regions with independent scrolling (`@scrollarea(grow=1)`), states as props (`hover.bg=`), native gradients and layered shadows. |
| Advanced geometry | Create diagrams and vector graphics using native primitives. |
| Isolated execution | Worker-based computation and sandboxed rendering (Phase 2.6). |
| Host integration | Embed documents into existing applications through host APIs. |
| Streaming | Process incrementally generated documents. |
| CLI tooling | Validate, format, inspect, bundle and work with NextMD documents. |

## Built for humans. Optimized for AI.

Most interface technologies were not originally designed with language-model token consumption in mind.

NextMD treats generation efficiency as an explicit design objective without sacrificing human readability.

The goal is not to produce the shortest possible code.

It is to maximize **expressiveness per token**.

### Preliminary benchmark results

In the Phase 2.6 expressiveness benchmark, NextMD was compared against five conventional interface implementations.

The following results represent source-code tokens for a dashboard using the `o200k_base` tokenizer.

<div align="center">
<img src="docs/assets/benchmark-tokens.svg" alt="Dashboard source tokens: Tailwind 2335, Bootstrap 2166, HTML+CSS 2033, React+CSS 2014, React+Tailwind 1712, NextMD 670" width="640">
</div>

| Technology | Tokens |
|---|---:|
| HTML + Tailwind | 2,335 |
| HTML + Bootstrap | 2,166 |
| HTML + CSS | 2,033 |
| React + CSS | 2,014 |
| React + Tailwind | 1,712 |
| **NextMD** | **670** |

In this particular scenario, NextMD used:

- 71.3% fewer source tokens than HTML + Tailwind.
- 69.1% fewer source tokens than HTML + Bootstrap.
- 67.0% fewer source tokens than HTML + CSS.
- 60.9% fewer source tokens than React + Tailwind.

Phase 2.7 replaced indentation with explicit blocks. Over 34 documents that costs **+4.5% tokens** ([measurement](docs/phase-2.7/token-impact.md)); the same dashboard is now 720 tokens, still 69.2% below HTML + Tailwind.

These results are preliminary, not a claim of universal superiority.

Only three of ten planned scenarios were fully compared. The dashboard also exhibited an average visual difference of 8.6% against the HTML + CSS reference. The benchmark was authored by the same model across implementations, and independent AI generation costs have not yet been comprehensively measured.

Source token savings do not necessarily translate directly into equivalent API cost or runtime performance savings.

[Read the complete benchmark report](docs/relatorio-expressividade.md).

## One language. Multiple use cases.

NextMD is designed to support:

- Interactive documentation.
- Dashboards and reports.
- Forms and calculators.
- AI-generated interfaces.
- Embedded applications.
- Data visualization.
- Vector diagrams.
- Custom design systems.
- Interactive messages.

Use it to express an individual component or compose a larger application interface.

## Getting started

NextMD is currently under active development.

To experiment with the explicit-block syntax from the Phase 2.7 development branch:

```bash
git clone https://github.com/dsnsilvf/NextMD.git
cd NextMD
git switch phase-2.7-design-language

npm install
npm run dev
```

Open the local playground URL displayed in your terminal.

Explore the existing examples, edit documents and inspect the rendered output.

### Validate and format a document

```bash
npm run nextmd -- check examples/dashboard.mdx2 --strict
npm run nextmd -- fmt examples/dashboard.mdx2 --check
```

### Run tests

```bash
npm test
npm run typecheck
```

### Run benchmarks

```bash
npm run bench
```

## Architecture

NextMD separates document representation, execution and rendering.

```mermaid
flowchart TD
    A[NextMD Source] --> B[Parser]
    B --> C[Typed AST]
    C --> D[Validation]
    D --> E[Reactive Runtime]
    E --> F[Render Tree]
    F --> G[Renderer]
```

The language and runtime are designed independently of the rendering layer.

The current repository includes a React-based renderer, an embedding API, a vector graphics engine and development tooling.

| Package | Responsibility |
|---|---|
| `@nextmd/core` | AST, schemas and shared contracts |
| `@nextmd/parser` | Syntax, parsing and formatting |
| `@nextmd/runtime` | State, expressions and execution |
| `@nextmd/components` | Native component definitions |
| `@nextmd/canvas` | Vector graphics and geometry |
| `@nextmd/renderer-react` | React-based rendering |
| `@nextmd/host` | Application embedding and host integration |
| `@nextmd/isolated` | Worker and sandboxed-iframe isolation |
| `@nextmd/cli` | Command-line tooling |

## Security and isolation

NextMD is designed with untrusted and AI-generated documents in mind.

The Phase 2.6 development branch introduces:

- Dedicated Worker execution.
- Sandboxed iframe rendering.
- Validated communication protocols.
- Capability and resource brokers.
- Explicit host-controlled permissions.
- Execution and rendering limits.
- Backpressure.
- Document lifecycle management.

Documents must not be able to grant themselves privileged access to the host.

However, isolation is not a guarantee of absolute security. Browser limitations, resource exhaustion risks and external integration requirements remain relevant.

NextMD is currently suitable for controlled experimentation. Production use with hostile third-party content remains subject to additional verification and independent security review.

[Security documentation](docs/security/isolation.md).

## Documentation

| Resource | Description |
|---|---|
| [Language specification](docs/spec.md) | Syntax, semantics and language behavior |
| [Structural grammar](docs/language/grammar.md) | The explicit-block grammar (Phase 2.7) |
| [Language philosophy](docs/language/philosophy.md) | Human-first, AI-optimized, design without unnecessary limits |
| [Component reference](docs/components.md) | Available components and properties |
| [Function reference](docs/functions.md) | Built-in functions |
| [Examples](examples) | Practical NextMD documents |
| [Architecture decisions](docs/decisions.md) | Technical decisions and known limitations |
| [Benchmarks](benchmarks) | Performance and expressiveness measurements |
| [AI reference](docs/ai/README.md) | Compact language references for AI generation: `docs/ai/v2/core.txt` (+ modules) is the maintained prompt; `docs/ai/llms.txt` is the single-file variant. Both derive their component signatures from the registry |
| [Phase 2.7 status](docs/phase-2.7/traceability.md) | What is done and what is not yet |

## Project direction

NextMD is evolving from a document language into a general-purpose declarative interface system.

| Milestone | Status |
|---|---|
| Core language and renderer | Implemented |
| Native reactive runtime | Implemented |
| Advanced styling and geometry | Implemented in development branches |
| Runtime isolation and security | Engineering milestone completed with release gates pending |
| Expressiveness benchmarks | Preliminary results available |
| Explicit-block syntax and design freedom | In development (syntax, box model, shell done; responsive layout, links, rich tables pending) |
| Collaborative runtime | Planned |
| Distributed state and events | Planned |
| JavaScript and TypeScript controller integration | Under consideration |
| MCP integration | Under consideration |
| Backend framework adapters | Under consideration |
| Visual development studio | Planned direction |

Experimental features and development branches may introduce breaking changes.

## Contributing

NextMD is an early-stage project.

Feedback, experiments, reproducible benchmarks, bug reports and contributions are welcome.

If you encounter a limitation, open an issue with:

- A minimal NextMD document.
- Expected behavior.
- Actual behavior.
- Relevant diagnostics or screenshots.

## License

MIT.

---

<div align="center">

**NextMD**

Human-readable. AI-optimized. Declarative by design.

**Write less. Render more.**

</div>
