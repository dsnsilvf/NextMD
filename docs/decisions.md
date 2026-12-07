# Architecture decisions

**ADR-001 — Hand-written parser. (Hierarchy by indentation: SUPERSEDED by ADR-2.7-01; the rest stands.)** Hierarchy comes from indentation, directives from a leading `@`. The parser is a line
scanner + a hand-written lexer/Pratt expression parser (no regex-driven grammar; the only regexes are character-class checks and the editor tooling).
Gives exact line/column spans, error recovery per line, and a trivially streamable design.

**ADR-002 — Markdown is delegated.** The parser never interprets Markdown; it groups plain lines into `Markdown` nodes (keeping relative indentation and
code fences intact). The React renderer uses `markdown-it` (CommonMark + GFM tables) with `html:false`. The core/parser/runtime have no Markdown dependency, so other renderers can choose their own engine.

**ADR-003 — Typed AST → resolved tree → renderer.** `parser` produces `Document` (expressions included). `runtime` resolves it against state into `RNode[]`
(plain data: props already coerced/validated, actions as closures, bindings as `{value,set}`). Renderers only map `RNode` → output. `parser`, `runtime`, `canvas` and `core` do not touch DOM/React.

**ADR-004 — Safe expression interpreter.** No `eval`/`new Function`. Only `NativeFn` instances are callable (allow-list), property reads use `hasOwn` and block
`__proto__/constructor/prototype`, writes are copy-on-write and only reach `@state` roots. Limits: steps per evaluation, expression depth, list/string sizes, loop iterations, total nodes, component recursion.

**ADR-005 — Reactivity = versioned store + re-resolve.** State changes bump a version; computed values are memoized per version; the runtime re-resolves the whole tree
(React reconciles by stable keys). Benchmarked at ~15 ms for 4k-line documents; fine-grained dependency tracking is a future optimization behind the same API.

**ADR-006 — Components are data.** `ComponentSpec` (props, types, defaults, docs, example, body kind) drives validation, coercion, autocomplete, and the generated docs.
Registering a component = `registry.register(spec)` (+ a renderer in the renderer map); the parser never changes. Every shipped example is compiled in the test-suite.

**ADR-007 — Canvas is a renderer-independent scene graph.** `@nextmd/canvas` resolves layout (relative placement, flow, connectors, arrowheads, gradients) into a scene of
primitives, then to a tiny virtual element tree that React renders (escaped by construction) or that serializes to an SVG string (CLI). Rotation/scale on groups is not applied to connector anchoring.

**ADR-008 — Security defaults.** External media blocked unless `resources.allowExternal` / `allowedHosts`; `javascript:`/`data:` (except base64 raster images) rejected; colors are validated tokens (blocks CSS injection).

**Known limits (v0.1, phase 1 — superseded in part, see below).**

---

# Phase 2 decisions

**ADR-009 — Fine-grained reactivity by recorded dependencies (supersedes ADR-005).** The `Store` keeps a version per variable; `track()` records reads while a node resolves. The `Resolver` is persistent and caches `{node, sig(scope), deps, out}` per node key (`#id` for literal ids). A state change re-resolves only nodes whose deps changed; unchanged `RNode`s keep identity and the React `Item` is `memo`'d by identity. Caveat: user components that receive slot children are not cached (output depends on caller scope).

**ADR-010 — Theme isolation by CSS variables on the document root.** Tokens map to `--nmd-*` variables (Tailwind v4 `@theme inline`), set on the view root, never on `:root`. Scoped `@theme` uses a `display: contents` wrapper. `resolveScheme` makes the host's `lock` win over the document's `mode`, and `inherit` follows the host (detected from the `dark` class on `<html>` and `prefers-color-scheme`).

**ADR-011 — Capabilities belong to the host.** Features are a closed set; a profile expands to features; specs declare `requires`/`feature`. Validation reports `capability-denied` and the resolver renders a degraded element (children in a stack) so content survives. Documents cannot request capabilities. The AI-facing catalog is generated from the same registry (no drift).

**ADR-012 — External actions are requests, not effects.** `emit` produces a host event with a `requestId` and writes `{status}` to a state variable; the host answers through `respond`. The runtime suppresses emits while streaming; the host rate-limits and sanitizes payloads. All values remain untrusted by the backend.

**ADR-013 — Modules are linked, not interpreted.** `@module/@use/@export/@render/@main` are resolved by a linker pass that qualifies component names (`mod.Name`) and mangles state (`mod__x`), producing a normal single-scope document before validation/runtime. Cheap, and keeps the runtime unaware of modules. Multi-file projects are a bundling concern (`bundleProject`/`unpackBundle`) with a line map for diagnostics.

**ADR-014 — Patches target the pre-link AST by `id`, apply atomically.** Operating on the AST (not text) gives stable addressing and exact validation; a patch that would add diagnostics is rejected as a whole. Versioning/conflicts/undo live in the host `Instance`, not the language. Patches do *not* rewrite the editor's source text (the playground edits the AST-derived document only).

**ADR-015 — Incremental stream parser with committed prefix.** Top-level items are closed at the next top-level directive on a complete line; closed items are never re-parsed and keep identity. Equivalence with full `parse` is property-tested with random chunking over every example. Trade-off below.

**ADR-016 — Host package owns lifecycle.** `@nextmd/host` creates isolated `Instance`s (own Store/Resolver, cloned registry, capabilities, theme policy), events, `respond`, persistence (`getState/restore`), streams and the catalog. Nothing global is shared between documents (chat demo relies on this).

**ADR-017 — Benchmarks are measured, not claimed.** `npm run bench` prints what it measures on the local machine and writes `benchmarks/results/latest.md`. Comparisons with other languages only use sample files placed in `benchmarks/samples/<lang>/`; the shipped non-NextMD samples are labelled hand-written approximations, and tokens are `chars/4` estimates.

## Known limits (honest list)

* **Streaming:** a document that is one huge top-level item (e.g. everything inside one `@grid`) is re-parsed from the start of that item on each chunk — measured 1.0× vs naive in `benchmarks/run.ts` (flat documents: ~55× on the same content). Wrapping content in a single container defeats the optimization.
* **Patches** change the compiled document, not the author's source text; there is no text-level diff/merge.
* **Markdown images** (`![](attachment://…)`) resolve only with synchronous resolvers; async resolution is supported for `@image`/`@gallery`.
* **Canvas:** connectors ignore group rotation/scale for anchoring; transitions on groups use CSS transforms (no keyframe timeline).
* **Slot components** disable the node cache inside them (correctness over speed).
* **i18n:** `format.*` defaults to pt-BR unless a locale argument is passed.
* **Security:** the document-side interpreter is sandboxed with hard limits, but values it computes (totals, permissions) must be revalidated by any backend that acts on them.
* No comparison against A2UI / OpenUI Lang / mdocUI / Rho MD is shipped: no authoritative samples were available, so none are invented (drop samples in `benchmarks/samples/<lang>/`).


---

# Phase 2.2 decisions

**ADR-018 — Concurrency is a runtime concern.** `Runtime.emit` implements `drop | replace | queue | parallel` per state target (default `drop` with a target, `parallel` without), request ids, obsolete-answer discarding, timeouts and `cancel`. It is not in the button, because any component can emit. The host forwards `onCancel` so real work can be aborted. Rejected alternative: a per-button `loading` guard (bypassable by forms, chips, keyboard).

**ADR-019 — Interaction flags fail closed and are enforced where actions are created.** The resolver evaluates `disabled/loading/readonly/valid/visible` with truthiness; an expression error disables (or hides). Blocked actions are replaced by no-ops and bindings by write-ignoring copies, so DOM `disabled` is only a visual/accessibility mirror. Typos of safety flags are errors and also disable (even tolerant).

**ADR-020 — Universal props travel as `deco`, not `props`.** One shared prop group (not copy-pasted schemas) is appended by the registry, documented once, stripped from `props`, and rendered by a wrapper whose presence is static so `visible` toggles never remount. `display: contents` is used when only `visible/tooltip` are present.

**ADR-021 — By-reference parameters via scope `refs`.** `binding`/`action` parameters are stored as `{expr, scope}` references (not values). Reads evaluate in the caller scope (so dependency tracking, caching signatures and module mangling work unchanged); writes resolve through `assignPath` back to the state root; actions run with `execute` in the caller scope. No functions exist in the document language.

**ADR-022 — Controlled/uncontrolled via one hook.** `useControlled` reads a `bind` if present, otherwise local state, and always runs `change`. Overlays/tabs/accordion share it; state in the document is serializable (`getState`).

**ADR-023 — One button primitive.** `Btn` renders button, toggle, iconbutton, split/dropdown triggers and option buttons. New buttons are specs + thin renderers.

**ADR-024 — Typed bindings.** `PropSpec.bindsTo` (`scalar|boolean|list`) is validated statically from literal initializers and at runtime from the actual value. Rationale: a list silently bound to a checkbox rendered wrong in Phase 2.

**ADR-025 — Declarative collections instead of lambdas.** Field-name strings + operator strings keep the interpreter closed (no function values, no recursion, linear cost, size-capped). Ad-hoc computation remains possible with `@computed` and `@for`.

**ADR-026 — Strict is escalation + rejection, tolerant stays default.** Strict turns warnings into errors at compile time (and runtime warnings in `Runtime`), and the host refuses to render a document with errors. Not applied during streaming.

**ADR-027 — Data bodies are expanded text.** `dataLines` evaluates interpolation, `@if`, `@for` into lines that the existing `parseData` understands, so every data component gets reactive/generated bodies at once.

## Defects found by the Phase 2.2 work (all fixed, with regression tests)

* **Stale children after a partial re-render (Phase 2 regression, found while building the prototype).** A node served from the resolver cache did not report its dependencies to enclosing nodes. A parent re-resolved for an unrelated reason then cached *without* those dependencies, and later changes to the child's variables never invalidated it: an input inside a freshly opened modal kept showing its old text. Fix: `store.note(hit.deps)` on cache hits (`tests/runtime.test.ts`, `tests/prototype.test.tsx`). SSR/runtime-only tests had missed it; only real DOM interaction exposed it.
* Duplicate sends and out-of-order answers on external actions (audit finding) → ADR-018.
* `@for` inside data bodies silently dropped → ADR-027.
* Index-based identity in `@for` → `key=`.
* Unknown/typo'd props silently ignored → strict mode, fail-closed typo guard.
* Custom components could not receive actions/bindings → ADR-021.
* Lists bound to scalar controls rendered wrong → ADR-024.

## Difficulties building the prototype (what still takes too much code)

1. **No `map`/computed fields inside list items** (`list.update` needs a literal patch object): per-row derived values need `@for` + inline expressions.
2. **Multi-step actions are verbose** (`click=[a = …, b = …, c = …]` repeated for "open form with this row"). A reusable *action* component parameter helps, but there is no named action definition.
3. **Single-line documents have a 4000-char line limit**, so seed data larger than a few rows must be spread over lines or supplied by the host (`initialData`).
4. **Forms hold values in separate `@state` variables**; an object-valued draft (`@state draft = {…}`) with `bind=draft.title` works, but resetting/validating needs one expression per field.
5. **`emit`'s `into` must be a state name string**, not a binding parameter, so a reusable "save" component cannot choose its target.
6. **`@alert` takes no children**, so a dismissible alert is a `@row` of alert + button.
7. **No `@else if`/`switch`** — nested conditionals in expressions (`a ? x : b ? y : z`) are used for status colors.

## Known limits (Phase 2.2)

* `@form(disabled)` uses a native `<fieldset disabled>`: it disables the DOM controls, but bound fields inside are not runtime-guarded individually; put `disabled=` on controls that must be guarded at the runtime.
* `@tabs` bind by index or title only; tab *ids* are not supported. `@accordion` is one item (no group/exclusive mode).
* Combobox/multiselect are not virtualized: at most 500 options are rendered.
* Dropdown/popover menus do not flip when near the viewport edge.
* `replace`/`drop` apply per *state target*; two different targets are independent by design.
* The universal-props wrapper is a `div` when box props are used, which can alter layouts that rely on direct-child selectors (`@grid` children are still fine).
* Strict mode does not type-check expression results statically (only literals and bindings), so some mismatches are found at runtime.

## Phase 2.3 decisions

* **Authoritative representation after patches = the AST** (`Instance.compiled.ast`). `exportSource()` returns the original text byte-for-byte until the first patch/stream; afterwards it prints the AST canonically (`@nextmd/parser` `printDocument`). Comments, blank lines, spacing and quote style are not preserved after a patch — the parser drops them, and carrying trivia through patches was judged not worth the grammar/AST cost. `parse(print(parse(x)))` is structurally equal to `parse(x)` (round-trip tested on every example).
* **Overlays are contained by default**; the viewport is opt-in and requires a user gesture (threat model 3.4).
* **Static types are best-effort and certain-only**: a type is reported only when every involved type is known (`types.ts`); state initializers define a variable's type; mismatches are warnings, so a document is never rejected for a heuristic.
* **`@form disabled`** is inherited by every descendant (pure resolver state, part of the node-cache key), so a disabled form cannot be bypassed by nesting or overlays.
* **Tabs** select by `id`, then title, then index; **`@accordions`** groups items (single-open, or `multiple`).
* **Workers** (Phase 2.3): evaluated with measurements (docs/performance.md §4) and **not** adopted — functions cannot cross `postMessage`, controlled inputs would become asynchronous, and the saving applies only to rare very large documents; budgets bound the worst case instead. Not a security boundary.
* **Resources**: async by design — `ResourceManager` bounds concurrency/queue/cache/time, aborts on release, revokes `blob:` URLs, pauses when suspended; `allowExternal` never includes private/loopback hosts.
* **Streaming**: the incremental parser memoizes closed blocks at any depth (not only top-level items).
* **Conversation lists**: no virtualization library is bundled. `NextMDView` offers `autoSuspend` (IntersectionObserver → `runtime.setSuspended`) and `offscreen="skip"` (CSS `content-visibility`), both opt-in. Lifecycle: *active* → *suspended* (kept in memory; no external events, media/animations paused, no new resource loads; `Instance.suspend()/resume()`) → *unmounted* (no view: the instance keeps its state and may still receive answers to requests already sent) → *destroyed* (everything released; late answers ignored).

## Phase 2.4 — permissions, universal events, motion
* **One gate, held by value.** The runtime and renderer only hold a `Gate` (`check`/`can`/`locked`/`subscribe`); the `SecurityController` (policy, grants, audit, prompts) stays in the host. The document language has no syntax that can name it, and `OPEN_GATE` exists only for direct runtime use without a host.
* **Soft vs hard deny.** `defaultPolicy: 'deny'` and a profile's omitted entries are *soft*: `grant()` can lift them (otherwise the host could never allow what its default denies). Explicit per-permission or scoped `deny`, and `revoke(p, { deny: true })`, are *hard* and always win. `revoke(p)` leaves a marker so a policy-allowed permission needs a fresh grant.
* **Legacy default kept, documented unsafe.** No `security` option keeps the 2.3 behavior so existing hosts do not break; every explicit configuration is deny-by-default (absent events allowlist = block). Trusting the legacy default for user content is a host mistake documented in `docs/security/permissions.md` §11.
* **Origins, not heuristics, decide prompts and viewport overlays.** Only a trusted DOM event in the view is a `gesture` (100 ms window). `trustSyntheticEvents` is a test switch, off by default. Lock exempts only `resources.attachment`, which the host's resolver already controls.
* **Grants bound to requirements.** A grant records the analyzed requirement keys and revision; patches and stream chunks are re-analyzed and escalation drops the grant. This is why an approved "post to chat" cannot silently become "post to chat and load a tracking pixel".
* **Scheme-less references are network access.** The browser resolves them against the host origin, so they are `resources.external`, not inline (found by fuzzing).
* **One `@timeline` name.** The classic data-line `@timeline` and the Web Animations one share the name; a body of `@animate` / `@parallel` selects the motion form (`isMotionTimeline`), so valid 2.3 documents keep rendering.
* **Units.** Universal `transition` / `delay` are milliseconds; canvas `transition` keeps seconds (existing documents). Both clamped.
* **Keyframes `<style>`.** CSS animations need `@keyframes`. The renderer generates one `<style data-nmd-keyframes>` per view from typed numbers, keywords and palette colors, names prefixed per view; the render-invariant test allows exactly that shape and nothing else. Hosts with a strict CSP must nonce/allow it.
* **Keyboard.** `keyDown/keyUp` reach a document only when focus is already inside it, never from a typing field, so a document cannot become a key logger for the host app.
* **Shared scheduler, no catch-up.** One injectable scheduler per host, min 16 ms, delta capped at 0.25 s, work budget with round-robin, per-owner suspension. After a stall a timer runs once, not N times.
* **Not done on purpose.** No process isolation, no network or storage features, no new privileged permissions (`storage`, `state.shared`, `navigation`, `clipboard.write` stay reserved and unavailable).

## Phase 2.6 — isolation, brokers, specification completion
* **ADR-2.6-1 (SUPERSEDED by ADR-2.6-9) One sandboxed iframe holds runtime AND renderer (not a Worker + a second renderer iframe).** Functions (actions, bindings) cannot cross `postMessage` (docs/performance.md §4), so splitting runtime from renderer would force a serialized render tree and rewrite every control. Instead the whole guest (parser, runtime, renderer, styles) runs in `<iframe sandbox="allow-scripts">` with an opaque origin and CSP `default-src 'none'`. Consequence: a **separate Worker is not implemented** (requirement R03 is only PARTIALLY met: the host can kill the guest uncooperatively and, in Chromium, a guest infinite loop did not stall the host's animation frames in our measurement, but that is browser behaviour, not a guarantee).
* **ADR-2.6-2 Brokers own authority.** `CapabilityBroker` (deny-by-default, scoped, rate-limited, audited, cancellable) and `ResourceBroker` (https-only by default, absolute URLs only, no redirects, no credentials, size/type/count/time limits) live in the host. The guest's own gate is defence in depth, never the authority; the guest is assumed hostile after boot.
* **ADR-2.6-3 Protocol validated in both directions** (`@nextmd/isolated` `protocol.ts`): version, instance id, strictly increasing sequence, closed type sets, bounded size/depth/keys, no prototype keys, no functions. Violations are counted; flood or too many violations terminate the guest. The channel is a transferred `MessagePort` (identity of the channel, not `event.origin`).
* **ADR-2.6-4 Secure by default (breaking).** A host without `security` now gets profile `untrusted` (locked, events/resources denied). Pre-2.4 behaviour requires `legacyUnrestricted: true`. Tests that exercised non-security features set it explicitly; tests that asserted the old default were changed to assert the new default and the explicit opt-out.
* **ADR-2.6-5 Design modes.** `extend` keeps decoration; `replace` resets decoration (colors, borders, radius, shadow) but keeps default metrics; `unstyled` also resets padding and typography. Structure, focus indicators, invalid/locked/disabled indicators and host high contrast are invariants. Still implemented as a CSS reset over utility classes, not by extracting decoration into data (limitation).
* **ADR-2.6-6 Slots.** `@slot(name, required, accepts, max)` + `@fill(name)`; content is resolved in the CALLER's scope, so slot content gains neither the component's locals nor extra capabilities.
* **ADR-2.6-7 Phase 3.0 contracts only.** Ids, scopes (`local` available; `session/personal/shared` declared unavailable) and versioned envelopes with validation; nothing syncs or persists.
* **ADR-2.6-8 Bundle budget not raised.** The 2.5 unilateral raise was reverted to the 2.4 budget; the build exceeds it (see report). Not changed silently; needs an explicit decision.
* **ADR-2.6-9 Dedicated Worker for the interpreter (supersedes ADR-2.6-1).** Parser, compiler, runtime, state, style resolution, events, patches and limits run in a blob Dedicated Worker created *inside* the opaque-origin iframe (CSP `worker-src blob:`, `connect-src 'none'`: the Worker inherits the no-network policy; verified in 3 engines with a positive control). The iframe shell only renders a validated tree whose functions are stubs (`{$fn:id}`); calls travel back as `{id,args,trusted,origin,cseq}`. The host can terminate without cooperation (iframe removal); a shell heartbeat kills an unresponsive Worker and shows a "stopped" notice while the iframe and host stay alive. **Evidence (reproducible: `benchmarks/shell-freeze.ts`, `tests/browser`):** a busy-looping iframe main thread freezes the host for ≈2.5 s in Firefox and WebKit (worst frame gap 2507 / 2501 ms) but not in Chromium (17 ms, out-of-process iframe); a busy-looping Worker leaves the host rendering in all three engines (333 / 333 / 344 frames in 5.5 s). So a Chromium 60 fps result alone would have hidden the problem. No CSP/policy was relaxed and no network was granted. **Residual:** the renderer (shell main thread) still runs React on a validated tree; only deterministic tree/geometry limits bound it, so a compromised or pathological shell can still stall the host in Firefox/WebKit. Cost: one extra bundle (~87 KiB gz) and a serialization step per tree update (see isolated-modes benchmarks).
* **ADR-2.6-10 One Resource Broker policy for every mode.** `ResourceBroker`/`checkResourceUrl` live in `@nextmd/core`. Isolated mode uses it as before; in-realm hosts opt in with `HostOptions.resourceBroker` (http/https references then resolve to `blob:` URLs created by the broker after the same checks: absolute https, no credentials, no redirects, no private addresses, MIME/size/count/time limits). Trusted in-realm hosts that do not opt in keep the 2.4 ResourceManager.
* **ADR-2.6-11 Secure-by-default render path.** `Runtime.renderTrust` is set by the host only (`static` | `trusted` | `untrusted-in-realm` | `isolated-shell`). `NextMDView` refuses `untrusted-in-realm` unless the host passes `allowUnisolated`; a document, theme or component can never select or raise it. `renderMode: 'static' | 'trusted'` is an explicit host option. `legacyUnrestricted` is deprecated (warns once; to be removed in 3.0). Untrusted third-party content must use `@nextmd/isolated`; the recommended integration is `createMessagingSurface` (host chrome outside the iframe, lazy + budgeted views, locked until the host-drawn unlock, allowlisted events).
* **ADR-2.6-12 Bundle: no budget change without approval.** The build exceeds the 2.4/2.5 budget because the playground now ships both execution modes (guest + Worker = 249 KiB gz). Decomposition and proposed independent + aggregate budgets are in `docs/phase-2.6/bundle-analysis.md`; `benchmarks/bundle-budget.json` is untouched and `check:bundle` fails against it by design until the maintainer decides.
* **ADR-2.6-13 Resource limits taxonomy.** Deterministic interpreter limits (steps, iterations, nodes, depth, operations, style layers/defs/tokens) → watchdogs (Worker heartbeat, iframe ping/pong, message-rate and violation budgets, all uncooperative termination) → rendering limits (node count, geometry limits) → communication limits (size/depth/keys, rate) → per-document and per-host aggregate limits (`LiveBudget`, Resource Broker counts, governor). No real-time guarantee is claimed; measured behaviour is in `tests/browser/exhaustion.test.ts` output.
* **ADR-2.6-14 Per-module and aggregate bundle budgets (maintainer-approved).** The single playground-wide budget (361 411 B JS / 7 770 B CSS, +5 %) measured a version without isolation. Replaced by hard limits in KiB gzip: host 240, isolated entrypoint 15, guest (JS+CSS) 180, Worker 92, aggregate untrusted 285, aggregate trusted/static 248, playground JS 690 / CSS 9. Historical values preserved in `bundle-budget.json` → `history`. Aggregates and scenarios are defined in `docs/phase-2.6/bundle-analysis.md`. No capability, security mechanism or example was removed to fit. **Limits may not be raised again without maintainer authorization.**
* **ADR-2.6-15 Renderer resource limits and backpressure.** The Worker split removes the interpreter from the host's thread; the renderer still runs there. Added: shell admission control (`checkTree`: nodes, depth, declarations, canvas items; reject-and-keep-last-good, reported as `render-limit:*`), tree-rate limit + ack-based backpressure Worker⇄shell (≤ `maxInflight` unacknowledged trees, ≤ `maxTreesPerSecond`, intermediate states dropped), host-side `update()` coalescing and a bounded `patch()` queue, host-configurable geometry limits (`limits.maxCanvasItems`, `limits.maxAnimatedShapes`), clip/mask definition sharing. The watchdog is **not** claimed to interrupt a blocked thread. Details and residual risks: `docs/security/renderer-limits.md`. Chunked React rendering and OffscreenCanvas rendering were evaluated and not adopted (cannot interrupt a synchronous commit / changes the output model).
* **ADR-2.6-16 Default colors meet WCAG AA.** The automated accessibility audit found the named palette and default theme tokens below 4.5:1 (blue 3.7, green 3.3, red 3.8, orange, yellow, indigo 4.47, muted on tinted surfaces 4.16). Palette names now map to the 600/700-level values (≥ 4.5:1 as text on white and under white text); `--nmd-accent/info/ok/warn/muted` darkened in the light theme; dark theme unchanged. Visual change, no capability removed; authors can still use any hex color. Examples with failing author colors were corrected.
* **ADR-2.6-17 Browser verification environments.** Results on a machine with substituted system libraries (WebKit) are development evidence only. Supported-condition evidence comes from the official Playwright image (`scripts/browsers-docker.sh`) and the `browsers` GitHub workflow. See `docs/phase-2.6/browser-verification.md`.
* **ADR-2.6-18 Memory evidence without per-iframe heap APIs.** Process-tree PSS (direct for the browser, indirect per document), Chromium CDP per-target JS heap and target counts, DOM counts, controls with the same churn shape and a noise floor; Firefox/WebKit retain memory of destroyed iframes lazily (partly reproduced by inert controls); boundedness there is **not** established. `docs/phase-2.6/memory.md`.

**ADR-2.7-01 — Explicit blocks replace structural indentation (Phase 2.7).** Hierarchy is `{ … }` and nothing else. Why: (1) indentation made
generation by language models fragile (one wrong space re-parents a subtree) and made documents impossible to paste, template or embed without re-indenting;
(2) indentation was entangled with Markdown, where indentation is itself meaningful (nested lists, indented code); (3) streaming needed line-level look-ahead
heuristics (continuation lines, fence ownership by indent). Alternatives rejected: keeping both syntaxes (two parsers, contradictory documentation — forbidden by the
phase brief), closing tags (more tokens, HTML-like), `end` keywords (ambiguous with Markdown prose). Consequences: one parser, one printer; a `}` that starts a Markdown
line must be escaped (`\}`); `@else` joins the closing brace (`} @else {`); `@if/@for/@component` require a block, leaf components forbid nothing but need none; compact one-line
blocks reuse the same grammar and contain components only. Cost measured in tokens: see docs/phase-2.7/token-impact.md. Single-pass migration of the repository was verified AST-by-AST
(old parser vs new parser on every `.mdx2` file and every embedded source), then the old parser was removed from the product.

**ADR-2.7-02 — Literals and references (Phase 2.7).** The existence of a variable must never change the meaning of a literal. Decision: resolution is driven by the component schema.
In an `enum` property a bare identifier that is one of the declared values is that literal, always (`@input("E", bind=email, type=email)` is `type: "email"` even when `@state email` exists);
any other bare identifier in an enum property is a reference to state. In `string`/`color`/`url` properties the existing rule stays (a bare identifier that is not a variable is its own name;
quote the value for an unconditional literal). Numbers, booleans, arrays, objects and expressions are unambiguous by syntax. No sigils were added to ordinary arguments: the regression found by the
independent AI experiment is closed by the schema rule alone, with tests (tests/syntax-identifiers.test.tsx). Remaining ambiguity (a `string`-typed prop named like a variable) is documented in the grammar and flagged as a pending design item.

**ADR-2.7-03 — One visible box per component (Phase 2.7).** Size, margin, `grow`, placement (`sx.box`) go on a wrapper; appearance (`sx.self`: background, border, radius, padding, gap…) on the visible element. The wrapper enters *fill mode* (`data-nmd-fill`, set when the author declares a size **or** `grow>0`) so the visible element fills it: a 40×40 coloured circle with a centred icon is one `@box`. Rule that came out of the benchmark: a renderer must not emit an inline default for a property the author's style declares (inline styles beat class rules); applied to `gap`, `align`, card/container `padding`. Rejected: moving all appearance to the wrapper (breaks `:hover`/states and the security-owned invariants on the visible element). Evidence: `tests/browser/box-model.test.ts` ("grow fills", "card padding", box-model block).

**ADR-2.7-04 — Responsiveness by breakpoint-prefixed arguments (Phase 2.7).** `md.cols=2` is any argument with a breakpoint prefix; `sm ≤ 640`, `md ≤ 1024`, `lg ≤ 1280` px of the **surface** width (not the window), smaller wins, base = unprefixed. No duplicated trees, no media queries in documents, no per-document breakpoint definitions (theme-defined breakpoints remain open). `bind`/`action`/`id`/`name` cannot vary by breakpoint. Surface width is rounded to 8 px and rate-limited (`surface-rate`) so a document cannot use resizing as a side channel or a CPU lever.

**ADR-2.7-05 — Links are requests, not navigation (Phase 2.7).** `@link` renders a real `<a>`. `#id` scrolls inside the document; `https:`/`mailto:`/`tel:` emit the existing `link.open` external event and are denied unless the host allows them; relative references are rejected (they would resolve against the host origin); a link cannot contain interactive controls. The 2.6 sandbox (`allow-scripts` only) is unchanged. Test: `tests/syntax-links.test.tsx` and the browser suites.

**ADR-2.7-06 — Themes are data, and demonstration themes use only the public system (Phase 2.7).** The five themes in `/themes` are `.nmdtheme` files read by the same `parseThemeFile` as any user theme; no renderer, runtime or core code mentions them. Inline and external themes share one semantics (L8 was a built-in variant-name bug, not a split). Theme names are one word: a hyphen is read as subtraction and yields a confusing diagnostic (open DX item).

**ADR-2.7-07 — Editor tooling is a library function, not a host method (Phase 2.7).** `complete(registry, source, offset)` is exported but is not a method of the host class, because a class method cannot be tree-shaken and pushed the untrusted worker over its approved 92 KiB budget (92.9 KiB measured). Budgets were not raised. "Did you mean" is shared through one helper in the validator.

**ADR-2.7-08 — Benchmark harness captures the UNLOCKED state (Phase 2.7).** The isolated surface starts locked and dims every control (`opacity: .75 !important`); round-1 screenshots were taken in that state, which produced the false limitations L7 and L12. Captures now unlock first; 2.6 results are preserved untouched for historical comparison.

## ADR-2.7.1-01 — Escape / lost-input failure: root cause and fix

**Symptom (pre-existing since 2.6, Chromium Escape modal test failing 5/6; the same defect lost keystrokes in input bursts in all engines).**
**Investigation.** Instrumented the whole flow (keydown → guest→worker `call` → worker state → tree push → guest commit). Findings: no event was lost and there was no rate limiting; the worker applied `open=false` and pushed a correct tree. The defect was in the guest's `RemoteRuntime`:
1. `commit()` adopted the Worker's version number verbatim while optimistic local writes also incremented the same counter, so a commit could repeat the number React already held (`ver=5 → new=5`) and `useSyncExternalStore` skipped it.
2. `setLocal()` mutated binding objects in place, but the renderer memoizes subtrees by node identity, so the optimistic value never re-rendered (controlled inputs reverted to the stale value: `abcdefghij` became `j`).
**Fix.** `ver = max(ver+1, m.version)` (strictly increasing) and an immutable `setLocal` that clones only the path to the binding. Backpressure, rate limits and the call protocol are untouched.
**Regressions.** `tests/browser/escape.test.ts` (Chromium, Firefox, WebKit; no sleeps): Escape right after typing ×5, after a 10-character burst (value preserved), after a focus change, plus a negative control. Probe kept at `benchmarks/escape-probe.ts`.
Not yet covered: Escape during streaming, nested modals, near the rate limit (tracked in the Stage D streaming work).

## ADR-2.7.1-02 — `@text`: contextual schema resolution (not namespaces)

**Problem.** `@text` was the canvas drawing text (x, y, content); in flow it resolved to that spec and rendered garbage (`@text("Total")` produced nothing useful). Authors and models naturally expect `@text("…")` to be styled text.
**Options.** (a) namespaces (`@draw.text`) — extra syntax and a second spelling to learn, parser/formatter/completion changes; (b) rename one side — breaks existing canvas documents and the natural name; (c) contextual resolution by parent scope.
**Decision (c).** `ComponentSpec.scope?: 'canvas'`; `Registry.get(name, scope)` returns the scoped spec inside `@canvas` (at any depth, including groups) and the unscoped spec elsewhere. The resolver, validator and analyzer track `canvasDepth`. Flow `@text("…")` is a styled span (all universal style props apply); `@canvas { @text(x, y, "…") }` is unchanged. Schemas, diagnostics and the catalog list both entries under their own category (Interface / Drawing).
**Why not namespaces.** Context is already how canvas children are understood (`@rect`, `@circle` only exist there); a second spelling would add syntax for no new expressiveness. No other name collisions exist today; the mechanism is generic if one appears.
**Tests.** `tests/text-scope.test.tsx` (flow, canvas, nested group, coexistence). 793/793 Vitest pass; bundle budgets unchanged.

## ADR-2.7.1-03 — Worker bundle drops docs-only spec examples

Adding features (contextual `@text`, multiple/inner shadows, direct state props, `linear()`) pushed the worker to 92.6 KiB gz (budget 92, unchanged). Component `example` strings (≈3.3 KiB gz) are read only by tests and `gen-docs`; no runtime, host or schema code reads them. `scripts/build-guest.ts` now removes them from the **worker** bundle with a TypeScript-AST plugin (`mk(…, example, …)` 5th argument). Result: worker 90.0 KiB, budget not changed. Host/guest bundles are untouched; the examples remain in source and tests. This removes dead payload; no behavior moved elsewhere.

## ADR-2.7.1-04 — Visual property completeness (first slice)

* **Support matrix** (`tests/style/support-matrix.test.ts`, one row per registered style property): a documented sample compiles to CSS declarations with no diagnostics; an invalid value is reported. Adding a property without a row fails the suite. The matrix found one real gap (boolean props `truncate`/`wrap` silently ignored invalid values) — fixed.
* **Transforms** already exist as universal motion props (`scale rotate skew dx dy origin`, bounded). They are now also valid in states, `@style` and `@theme` (`hover.scale=1.05`), composed through the individual CSS transform properties.
* **State overrides as direct props:** `hover.bg=`, `focus.shadow=`, `pressed.scale=` etc. (before, the dotted name was dropped silently). Unknown property after a state → `unknown-state-prop`. Note: `active` keeps its existing meaning (current/selected item); the pressed state is `pressed`.
* **Gradients:** `linear(c1, c2, …, angle?)` (alias of `gradient`) and `radial(…)`: 2–8 stops, colors sanitized, no URLs.
* **Shadows:** a layer is `[x, y, blur, (spread,) color]`; a leading `"inset"` makes it inner; up to 4 layers.
Still open in Stage B: positioning/layering review, theme-defined breakpoints, flexible `@scrollarea`, browser-computed-style verification of the matrix.

## ADR-2.7.1-05 — Application layouts: flexible @scrollarea

Problem: `@scrollarea` forced `maxHeight: 200px` by default, the application-surface root grew with its content (`min-height:100%`) and flex items shrank below their declared size, so a messaging app (fixed header, scrolling list, fixed input bar) was impossible without arbitrary pixel heights.
Fix (all in the public model, no special component): `@scrollarea` has no default height (optional `height` caps it); on `application` surfaces `.nmd-root` is exactly the surface height (`height:100%`, scrolls if plain content is longer); an item with a declared size does not flex-shrink (unless `shrink` is set); an item with `grow>0` may shrink below its content (min-size 0, unless `minh`/`minw`).
Verified in Chromium, Firefox and WebKit at 900×600, 600×400, 420×320 and a live resize (`tests/browser/app-layout.test.ts`): header and input bar keep their size, only the list scrolls, the document never scrolls. Stress cases for dashboards, docs sidebars, long modals and nested layouts are part of Stage E (documents A–G).

## ADR-2.7.1-06 — Theme-defined breakpoints

`breakpoint.<name>: px` in a theme (host design system, surface theme or document theme; ≤ 8 custom names; sm/md/lg cannot be redefined) adds a breakpoint usable as `<name>.prop=` with the same semantics as sm/md/lg: it applies while the SURFACE (not the window) is at most that wide, the smallest matching breakpoint wins, and a resize re-resolves (rate-limited by `surface-rate`). A prefix that is neither a breakpoint nor a visual state is reported (`unknown-breakpoint`), never ignored. Tests: `tests/theme-breakpoints.test.tsx`. Positioning (relative/absolute/sticky, `z`) is verified inside the surface in three engines (`tests/browser/app-layout.test.ts`).
**Stage B status:** done except the dashboard/docs-sidebar/long-modal/nested-layout stress documents, which are produced in Stage E.

### Addendum to ADR-2.7.1-03 (Stage C)
The examples are now moved out of the specs for good: `packages/components/src/examples.ts` (`exampleOf(spec)`, subpath `@nextmd/components/examples`) holds the 123 hand-written examples; docs tooling, the playground tool panel and tests import it; the runtime bundles no longer carry them (host 239.1 → 235.7 KiB). The build-time plugin for the worker stays only for the ~30 generated specs (shapes, states).

## ADR-2.7.1-07 — Composition, slots, states
* Compact and composed forms share one implementation: `@badge`, `@chip`, `@navitem` take text **or** a block body (icon + text…); `@tab` / `@accordion` take a child `@label { … }` for a rich header (body = panel). `button` and `link` already did. `nested-interactive` now also covers `navitem` and interactive chips.
* Slots: named, `required`, `accepts`, `max`, fallback content and forwarding already existed; **scoped slots** added: `@slot(row, label=x)` passes data, `@fill(row, as=d)` receives it as `d` (evaluated in the caller's scope, bounded by the same node/iteration limits). Recursion is reported, not looped (`tests/slots-typed.test.tsx`).
* States: verified in 3 engines (hover/focus computed styles, truly disabled controls, transitions honoured only with the `animation` grant). **Fix:** built-in micro-transitions (`.nmd-btn` 150 ms) were not suppressed under `prefers-reduced-motion`; they are now (`tests/browser/states.test.ts`).

**Stage C status / not done (explicit):** composed forms exist for button, link, badge, chip, navitem, tab and accordion headers, card, box. NOT done: rich bodies for `@item` of dropdown/split menus (rendered by the parent from props), list items and table cells; chart axis titles and log scales (charts have `format`, `ymin/ymax`, `ticks`, legends, tooltips, gradients and now a hidden data table). Cascade formalized in `docs/phase-2.7.1/style-cascade.md`.

## ADR-2.7.4-1 — Diagnostics before syntax changes (no breaking change in 2.7.4)
**Decision:** no syntax change. **Why:** the raw 2.7.3 generation data (`docs/phase-2.7.4/failure-analysis.md`) shows recurring errors come from CSS/SVG/Tailwind habits (`bg` on shapes, `space-between`, SVG point strings, inline declaration blocks, `@use` for local components), and they were already diagnosed — but without the correct form. Allowing the habits (aliases, silent acceptance) would add surface and hide mistakes; shortening names has no measured benefit. **Consequence:** unknown properties stay diagnosed; hints now name the real alternative (table `FOREIGN` in `packages/runtime/src/validate.ts`, only suggested when the component has that property). **Revisit** when model runs measure whether hints change first-try pass rate.

## ADR-2.7.4-2 — AI references are generated from the registry and tested against the runtime
**Decision:** `scripts/gen-ai-reference.ts` produces `docs/ai/v2/{core,modules/*,complete}.txt`: hand-written rules/examples (`docs/ai/src/`) + signatures generated from the registry. `tests/ai-reference.test.ts` compiles every example with 0 errors/warnings, rejects `@names` that do not exist, checks generated properties against the registry and caps the core at 4,000 tokens (o200k). **Why:** the old `llms.txt` mixed generated and hand-written text with no check; the new test already caught two documentation errors (`sumBy` without `list.`, phantom names). **Limits:** hand-written prose claims outside code blocks are only partially machine-checked; `complete.txt` is a concatenation, not a replacement for `docs/components.md`.

## ADR-2.7.4-3 — Budgets raised by the owner as engineering margin
**Decision:** host 260, worker 100, guest 195, isolated 17, untrusted aggregate 312, trusted aggregate 270, playground JS 750 / CSS 12 KiB (owner authorization in the 2.7.4 spec). The 2.7.3 limits stay in `benchmarks/bundle-budget.json` (`referenceLimits`) and `check:bundle` prints them in a second column. Not used for dependencies; 2.7.4 added no runtime bytes except diagnostic hint strings.

## ADR-2.7.4-4 — No model was called in 2.7.4
**Decision:** the harness is updated (reference files, auto modules, first-round diagnostics) but **not run**; results are PENDING (`benchmarks/ai-harness/MATRIX-2.7.4.md`). **Why:** calling models costs money and the spec forbids paid calls without authorization. Experimental targets (≥85% first try, ≥95% no warnings) are therefore unverified.

## ADR-2.7-02 addendum (Phase 2.7.6.3.2.3) — enum collisions are diagnosed, not changed
**Decision:** precedence is unchanged (an unquoted identifier that is a declared enum value is the literal, even when a state/computed/other variable has the same name). The validator now reports the collision as the **info** diagnostic `enum-collision`, at the argument, with two fixes: quote the literal (`direction="row"`) or read the variable with an explicit expression (`direction=row + ""`; parentheses do not help, the parser drops them) or rename the variable. One rule for every registry enum; no per-property exception (`stateWins` was rejected: it would reopen the ambiguity this ADR closed). `variant` is the one enum resolved by its own path, whose precedence depends on the variable's VALUE (corrected in the 2.7.6.3.3.2 addendum below; the earlier wording "the variable wins" was inaccurate). **Compatibility / migration:** in 2.7.6.3.2/.2.1 twelve properties (`@navigation|@splitpane|@scrollarea direction`, `@sidebar side`, `format` of the 8 charts) changed from `string` (variable wins) to `enum` (literal wins). A document that has a variable named like one of their values and relied on it (`@state row = "column"` + `direction=row`) must write `direction=row + ""`. Documents without such a collision are unaffected; the widely used `@state email` + `type=email` now carries the info note and may add the quotes. Measured in `docs/phase-2.7.6.3.2.2/compat-diff.json`.

## ADR-2.7-02 addendum (Phase 2.7.6.3.3.2) — one collision diagnostic for every closed set; `variant` precedence corrected; A4 proposed
**Behavior is unchanged.** Measured precedence when a bare word is both a keyword of a closed set and a variable in scope:
| Where | Winner | Note |
|---|---|---|
| registry `enum` props (`type`, `format`, `direction`…) | the **literal** | ADR-2.7-02 |
| `variant` (own enum with built-in names) | **depends on the variable's value**: a built-in variant name (`primary`, `danger`…) → the built-in; any other string (a custom `@variant`) → the variable | corrects the 2.7.6.3.2.3 text |
| closed-set universal style props (`justify items ta tt place overflow bstyle flex pos decor textwrap`) | the **variable** | e.g. `@state between = "center"` + `justify=between` → `center` |
| open-valued props (`bg fg border color`, text, url) | the variable (an undeclared word is its own name) | no collision: there is no closed set |
The validator reports each of these as the info diagnostic `enum-collision` (same code, one deduplicated report per source occurrence); the MESSAGE states which side wins in that context and the hint gives the quoted keyword and the explicit-expression form (`name + ""`) or a rename. No resolved value, rendering or key changes.

**Proposed, NOT current behavior (model A4, from the 2.7.6.3.3.1 investigation).** One rule: *a bare word that is a member of a closed set is the keyword; otherwise it is the variable if one is in scope; otherwise its own name.* Today's runtime already follows it everywhere except the closed-set style props (variable wins) and the value-dependent `variant`. Measured on 514 documents, aligning them would change 0 documents, but it would be a behavior change for any external document with such a collision, so it needs its own versioned phase. Not implemented.

**Bare vs quoted `id` and node identity.** The renderer's node key uses the NAMED `id` argument only when it is a quoted string literal of 1-64 chars `[\w.-]` (`id="client"` → key `r.1#client`). A bare `id=client` is a valid string at resolution time but does not take part in the key: identity falls back to position (`r.1.0`), so reordering siblings does not preserve their DOM/state/focus. Quote `id` when identity matters. Not changed here (it would alter keys of existing documents).

## ADR-2.7-03 addendum (Phase 2.7.6.6) — `minw`/`minh` accept `"full"`
**Decision:** `minw` and `minh` now accept `"full"` (`100%`), matching `maxw`/`maxh` and `w`/`h`. They do **not** inherit `"fit"` (`fit-content`) or `"auto"`, and CSS units (`vh`, `vw`, `rem`) remain rejected with an explicit diagnostic across all six size props (`w`, `h`, `minw`, `maxw`, `minh`, `maxh`).
**Why:** cross-model evidence (3 generations across 2 models: Sonnet B10#1 and Gemini B02 wrote `minh="full"`, Sonnet B02#1 wrote `minh="100vh"`) plus symmetry with `maxw`/`maxh`.
**Compatibility:** strict superset — only accepts `"full"` on `minw`/`minh`, which previously emitted `bad-style-value` and produced no declaration; no existing valid document changes behavior.
**CSS nuance:** `minh="full"` compiles to `min-height: 100%` on the outer `data-nmd-deco` box (`data-nmd-fill`), which only resolves to a non-zero height when an ancestor has a definite height (e.g., an `application` surface where `html[data-nmd-surface-fill] .nmd-root { height: 100% }`, or a parent with explicit `h=`). For a full-height root container, `h="full"` remains the standard pattern.

## ADR-2.7-03 addendum (Phase 2.7.6.8) — `px`/`py` horizontal and vertical padding
**Decision:** `px` (`paddingLeft`, `paddingRight`) and `py` (`paddingTop`, `paddingBottom`) are added to `STYLE_PROP_LIST` (target `self`, spacing scale `0–24` × 4 px or explicit `"Npx"`, no `"auto"`), symmetric to `mx`/`my` and `pt`/`pr`/`pb`/`pl`.
**Why:** measured on Gemini 4 Neon (B06#0 and B06#1 both wrote `@box(..., px=6, py=4)` and received a misleading `Did you mean "pt"?` warning) and symmetry with `mx`/`my`.
**Precedence & compatibility:** strict superset; follows the existing `compileProps` order-based cascade shared by `pad` × `pt`/`pr`/`pb`/`pl` and `m` × `mx`/`my` × `mt`/`mr`/`mb`/`ml` (declarations are emitted in property/layer order into `sx.self`, so later props or higher cascade layers override earlier ones, e.g., `pad=4, px=6` overrides horizontal sides while `px=6, pl=2` overrides only `paddingLeft`).

