# NextMD — A reactive, AI-native document language

**Write less. Render more.** — `.mdx2` files turn structured text into documents, dashboards, vector diagrams and interactive UIs, with no HTML/CSS/JS.

```
@state quantity = 5
@computed total = quantity * 49.90

@slider("Quantidade", bind=quantity, min=1, max=100)
@metric("Total", format.currency(total, "BRL"))
@if total > 500 {
  @alert.info("Frete grátis!")
}
```

## Packages

| Package | Role | Depends on DOM/React? |
|---|---|---|
| `@nextmd/core` | AST, diagnostics, component registry/schemas, security helpers | no |
| `@nextmd/parser` | explicit-block (`{ }`) parser, expression lexer + Pratt parser, formatter, streaming mode | no |
| `@nextmd/runtime` | semantic validation, reactive store, safe interpreter, resolver | no |
| `@nextmd/components` | native component specs (schema, defaults, docs, examples) | no |
| `@nextmd/canvas` | vector scene engine (layout, connectors, gradients, SVG) | no |
| `@nextmd/renderer-react` | React renderer + Tailwind v4 styling, `markdown-it` | React |
| `@nextmd/host` | embedding API: isolated instances, events, `respond`, patches/undo, streams, persistence, capability catalog | no |
| `@nextmd/cli` | `check`, `ast`, `tree`, `svg`, `bundle`, `unpack` | no |
| `apps/playground` | Vite + React + CodeMirror 6 playground | React |

Pipeline: `source → parser → typed AST → validate → runtime (store) → RNode tree → renderer`.

## Run

```bash
npm install
npm run dev          # playground (Vite)
npm test             # parser, runtime, canvas, SSR + real-DOM interaction (happy-dom), security
npm run typecheck    # TS strict
npm run bench        # reproducible benchmarks → benchmarks/results/latest.md (npm run bench:gc for memory)
npm run docs         # regenerate docs/components.md and docs/functions.md
npm run nextmd -- check examples/dashboard.mdx2 --strict
npm run nextmd -- bundle examples/project -o out.mdx2
```

## Docs

* [`docs/spec.md`](docs/spec.md) — grammar, semantics, security model, versioning
* [`docs/components.md`](docs/components.md) — generated component reference · [`docs/functions.md`](docs/functions.md)
* [`docs/decisions.md`](docs/decisions.md) — architecture decisions and known limits
* [`benchmarks/`](benchmarks) — reproducible benchmarks and how to add samples from other languages
* [`examples/`](examples) — dashboard, calculator, diagram, components, themed, carousel, simulator, form/events, modules, multi-file project, errors, streaming

## What's new in Phase 2.2 (universal interactivity)

Reactive, fully-featured `@button` (icon, color, size, disabled, loading, pressed…), universal props (`visible tooltip bg border rounded pad w h opacity`), external-action **concurrency** (`drop/replace/queue/parallel`, ids, timeouts, cancel), component parameters of kind `binding` and `action`, controllable `tabs/modal/drawer/popover/accordion`, 12 new interactive components (`buttongroup segmented toggle iconbutton dropdown split combobox multiselect checkboxgroup rangeslider rating counter`) + selectable/removable `@chip`, advanced forms (`required error helperText readonly …`, typed bindings), declarative collection functions (`list.where/search/sortBy/groupBy/sumBy/update…`), `@for key=`, reactive data bodies, **strict vs tolerant** validation, and a full CRUD prototype (`examples/service-orders.mdx2`). See `docs/spec.md` §17–§27 and `docs/decisions.md`.

## Embedding (host API)

```ts
import { createNextMD } from '@nextmd/host';

const nm = createNextMD({ capabilities: 'interactive', theme: { lock: true } });
nm.registerResolver('attachment', (id) => myFiles.urlFor(id));
const doc = nm.create({
  source, initialData: { quantity: 3 }, mode: 'tolerant' /* or 'strict' */, actionTimeoutMs: 15000,
  onCancel: (requestId, why) => abortWork(requestId),
  onEvent: (e) => api.send(e).then((data) => doc.respond(e.requestId, { data }), (error) => doc.respond(e.requestId, { error: String(error) })),
});
doc.applyPatch('@patch("revenue", title="Nova")');    // atomic, versioned, undoable
const stream = doc.createStream(); stream.write(chunk); stream.finish();   // LLM output; never fires events
nm.catalog('interactive');                              // compact prompt describing what this client renders
```

Every document is an isolated instance (own state, theme, permissions). Documents cannot grant themselves capabilities, and any value they compute must be revalidated by your backend.

## Extending

```ts
registry.register({ name: 'rating', category: 'Custom', doc: '…', props: [{ name: 'value', type: 'number', doc: '0..5' }] });
<NextMDView runtime={rt} renderers={{ rating: ({ node }) => <Stars n={Number(node.props.value)} /> }} />
```

License: MIT.
