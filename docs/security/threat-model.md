# NextMD threat model (Phase 2.3, extended in 2.4)

Scope: NextMD documents (`.mdx2`) written by an **untrusted author** (a user, or an LLM steered by an untrusted user/prompt injection) and rendered inside a **host application** such as a chat client. The host is trusted; the document, its patches, its state values, resource references and anything it asks the host to do are not.

This is a model of what the code does today, with the tests that pin it. It is not a certification: see "Residual risks" and "What is not covered".

## 1. Assets

| Asset | Why it matters |
|---|---|
| Host UI and focus | A document must not cover, spoof, or take focus from the app around it |
| Host page / origin (cookies, storage, DOM) | No script execution, no navigation, no network request the host did not allow |
| User's network position | An image URL is a request made *by the user's machine* (tracking, intranet probing) |
| Host backend | External actions (`emit`) reach real systems; every payload is attacker-chosen |
| Availability of the host thread | A document must not freeze the conversation view, or exhaust memory |
| Integrity of safety flags | `disabled`, `loading`, `readonly`, `visible`, `valid` must mean what they say |

## 2. Actors and trust boundaries

* **Author** (untrusted): controls source text, `@patch` operations, module files in a bundle, and — through the AI — anything the model emits.
* **Viewer** (semi-trusted): clicks and types; their input becomes state values and action payloads, so it is also data, not code.
* **Host** (trusted): chooses capabilities, limits, resolvers, event allowlist, overlay mode, and implements every effect. It is the only party that can touch network, storage or other systems.
* **Resolvers** (host code): receive attacker-chosen *references* (`asset://x`), must treat them as untrusted input.

Boundaries: source → parser → validator → runtime (pure; no I/O, no globals) → RNode tree → React renderer → DOM. The runtime has no access to `window`, `fetch`, timers, `eval`, or the module system of the host language.

## 3. Threats, mitigations, evidence

Severity is the author's assessment of impact if the issue were unmitigated in a messaging app, not a CVSS score.

### 3.1 Code execution through the expression interpreter
Mitigation: a hand-written interpreter over a closed AST. Only `NativeFn` instances are callable (`GLOBAL_FUNCTIONS`, `NAMESPACES`, both frozen / null-prototype); member access is own-property only and blocks `__proto__`, `constructor`, `prototype`; assignment paths are checked the same way; state values are re-created from JSON-like data (`sanitizeData`) so host data cannot smuggle prototypes or functions.
Evidence: `tests/security/interpreter.test.ts` (50 probes: prototype pollution, constructor chains, `toString` tricks, getter/setter, symbols, deep recursion, string/array amplification, `emit` abuse, binding/action abuse). No escape was found. *Limit*: absence of found escapes in a finite probe set is not proof.

### 3.2 CPU / memory exhaustion (document as DoS) — severity **High** before 2.3
* Found in 2.3: built-in functions (`sort`, `range`, `where`, `groupBy`, …) were charged one step regardless of work, so a document could do ~O(N²) work inside a "cheap" expression (sort-heavy probe: 1.8 s at 5 M budget). Now every call is charged proportionally to its inputs (`callCost`), with a per-render/per-action shared `maxOperations` (default 1 000 000).
* Existing: `maxSteps`, `maxDepth`, `maxIterations` (×5 total), `maxNodes`, `maxStringLength`, `maxArrayLength`, `maxComponentDepth`; parser `maxSourceLength`, `maxDepth`, `maxNodes`, `maxLineLength`; diagnostics are truncated at 500.
* A budget breach is a structured diagnostic (`limit-steps`, `limit-operations`, …); the result is not cached, so the next render (new budget) recovers. All limits are host-configurable (`InstanceOptions.limits`), not just timeouts.
Evidence: `tests/security/budgets.test.ts`.
*Limit*: limits bound work per render, not wall-clock; a host that needs a hard guarantee must run the runtime off the UI thread or in a worker it can terminate (see docs/decisions.md, "Workers").

### 3.3 Cross-site scripting / markup injection — severity **Critical** if present (none found)
* Markdown: markdown-it with `html: false`; link/image URLs go through `checkUrl`; `rel="noopener noreferrer nofollow"`; images carry `referrerpolicy="no-referrer"`.
* React renders text as text; the only `dangerouslySetInnerHTML` is the Markdown output above.
* Colors go through `sanitizeColor` (allowlisted shapes), palette lookups use `hasOwn`; canvas/SVG is generated from a typed scene (no raw SVG strings, no `<foreignObject>`, no external `href`); gradients are `url(#id)` fragment references only.
* Numeric layout props are clamped (`value-clamped`) so a document cannot request a million-column grid or a 1e9-px spacer.
Evidence: `tests/security.test.ts`, `tests/security22.test.tsx`, `tests/security/render.test.tsx` (`assertSafeDom` invariants — no script/iframe/object, no `on*`, no `javascript:`/`data:` active URLs, no `url()` in style except `#fragment`, `noopener`, `no-referrer` — run on 7 hostile documents and every official example).

### 3.4 Host UI spoofing and focus theft — severity **High** before 2.3
* Found in 2.3: `@modal`/`@drawer` were `position: fixed; inset: 0` — a document could open a full-viewport "Session expired, log in" overlay by itself, take focus away from the host's message box, and a document-level `keydown` listener closed overlays on the *host's* Escape.
* Now: overlays are **contained** in the document's own box by default (`position: absolute`, the root is `position: relative; isolation: isolate`). `overlays="viewport"` is opt-in on `NextMDView` and applies only to overlays opened by a user gesture *inside the view*; focus moves into a dialog only for those. Escape is handled by the dialog itself; no listener is registered on the host `document`. The view does not lock scroll, change `<body>`, or write outside its own subtree.
* Menus/popovers/listboxes are kept inside the viewport (`useEdgeFit`) but never leave their message box's DOM subtree.
Evidence: `tests/security/render.test.tsx` ("overlays cannot take over the host"), real-browser check in `docs/security/browser-verification.md`.
*Limit*: a contained modal can still cover *its own message* and look like a dialog; the host should keep message chrome (sender, timestamps) outside the view. A document can display text imitating system UI inside its box — that is inherent to rendering untrusted content.

### 3.5 Resource references (images, media) — severity **Medium**
Threats: tracking pixels and IP disclosure, intranet/localhost probing from the user's browser, MIME confusion, huge files/pixels, leaks (blob URLs), unbounded work.
Mitigations:
* External hosts blocked by default (`allowExternal: false`, `allowedHosts`). Found in 2.3: `allowExternal: true` also allowed `localhost`, RFC 1918, link-local (cloud metadata `169.254.169.254`), CGNAT, ULA and IPv4-mapped IPv6 — now blocked unless named in `allowedHosts` (`isPrivateHost`, after URL normalization so `2130706433` and `0x7f.1` are caught).
* `data:` only base64 PNG/JPEG/GIF/WebP, ≤ `maxDataBytes`; never SVG/HTML. Only `http(s)`, `attachment://`, `asset://`, `data:` and (resolver-returned) `blob:` ever reach an element.
* `attachment://`/`asset://` are inert until a host resolver exists. Resolver output is checked for scheme, declared MIME and size; resolvers get an `AbortSignal`.
* `ResourceManager` bounds: concurrency (6), queue+running (100), cache entries (300), timeout (15 s), `maxBytes` (10 MB), `maxPixels` (25 MP, enforced after decoding in the renderer). Release on unmount aborts pending work; clear/dispose/eviction call each resource's `revoke()` exactly once; a result arriving after dispose is revoked immediately. Suspended documents start no new loads.
* Markdown images re-render when an async resolution settles.
Evidence: `tests/security/resources.test.ts`, `tests/phase23-resources.test.tsx`.
*Server-side use*: NextMD never fetches anything itself. If a host resolver fetches on the server (link previews, proxying), **SSRF becomes the host's problem**: resolve only allowlisted origins, follow no redirects to private ranges, and cap bytes. `isPrivateHost` is a string-level check (no DNS resolution — DNS rebinding is not covered) and is not a substitute for network-level egress controls. The recommended deployment is an image proxy that strips cookies/referrers and re-encodes.

### 3.6 External actions (`emit`) — severity **High**
An `emit` is the only way a document causes an effect outside itself.
* Capability gate: profiles `basic` cannot emit; `interactive`/`full` can.
* Host allowlist and schemas (`InstanceOptions.events`): unknown names are refused; payloads are validated against typed field schemas (closed by default when `fields` is given), `maxBytes`, sanitized (`sanitizeData`, depth/size caps), rate-limited (`maxEventsPerSecond`). **The default (no `events` option) allows every name** for backwards compatibility — a host rendering untrusted documents must set it.
* Refusals call `runtime.reject`, so the target state becomes `{status:"error", error: code}` instead of staying `pending` (found in 2.3: refused emits left the document spinning forever).
* Concurrency policies bound in-flight work (`queue` ≤ 20); timeouts and `onCancel` exist; late, duplicate, unknown-id or cross-document answers are discarded; destroyed/suspended documents refuse to emit.
* Nothing runs at compile/parse/stream time; streaming never emits.
* Modules, patches and bindings cannot widen anything: capabilities and the allowlist belong to the *instance*, not the document; patches are re-validated under the same capabilities.
* The host **must still validate every event server-side as if it came from curl**: the allowlist is a first filter, not authorization.
Evidence: `tests/security/actions.test.ts`, `tests/concurrency.test.ts`.

### 3.7 Patches and persistence — severity **Medium**
Patches are atomic (all or nothing), capability-gated (`patches`), validated by the same checks as full documents (a patch that introduces an error is rejected), bounded (`maxPatchBytes`, `maxPatchOps`, `maxPatchesPerSecond`, `maxHistory`) and cannot target outside the document. `getState()` persists only declared `@state`; restored values pass `sanitizeData`. Pending requests persist as `idle`.
Authoritative representation: the **AST**. `exportSource()` is byte-exact until the first patch/stream, afterwards a canonical print (comments and original spacing are not preserved — documented loss).

### 3.8 Prompt injection through the document
The model cannot be made safe by instruction. Everything above is enforced by code, so a fully hijacked model can only produce documents within the limits: it can lie, phish with text, or ask to emit allowlisted events with schema-valid payloads. Hosts should render consent UI for sensitive events.

### 3.9 Documents that act: permissions, events, motion, timers (Phase 2.4)
Model: **every document is potentially malicious, and in a chat product any user can share one.** The new attack surface is *effects* (external events, network loads, timers, animation, media, overlays), not rendering. Mitigations are in `docs/security/permissions.md`; summary:
* One authorization point (`Gate`) between the document and every effect: supported capability ∩ host policy ∩ grants ∩ lock/lifecycle ∩ budgets, with the host's explicit deny always winning. The document can request (`@permissions`) but never grant, and never influences its own trust profile.
* Interaction Lock: a locked document is inert; blocked operations are dropped, never replayed.
* Origins: only a trusted (`isTrusted`) user event inside the view is a gesture; synthetic, timer, lifecycle, animation, streaming and patch origins cannot open prompts or viewport overlays.
* Events are built by the runtime from branded raw events into frozen plain objects; the dispatcher rate-limits, coalesces, bounds depth/reentrancy.
* Timers and animations are governed (per document and per host), run on one shared scheduler with no catch-up, stop on lock/suspend/unmount/destroy, and motion is clipped to the message.
* Grants are bound to the reviewed requirements; patches and stream chunks that escalate drop the grant.
Evidence: `tests/security/{permissions,gate,gate-dom,analyzer,events,scheduler,motion,lifecycle,examples,adversarial}.test.ts(x)`, `tests/fuzz/security.fuzz.test.tsx`. Findings: the fixes table in `permissions.md` §12 (including a locked-document request to the host origin through scheme-less image references, found by the fuzzer).

## 4. Residual risks (honest list)

1. **Social engineering inside the box.** Fake forms ("enter your password") render like any form. Mitigate in the host (warnings for password-like fields, never auto-focus, no `autocomplete`).
2. **Budget ≠ wall clock.** A document within every limit can still occupy the main thread for tens of milliseconds per render; hundreds of messages multiply that (see stress results).
3. **Default-open events (legacy mode only).** Without a `security` option an absent `events` allowlist still allows every event name (2.3 behavior, kept for compatibility). With any `security` configuration (Phase 2.4) absence means *blocked*. Hosts rendering user content must use a profile.
4. **Resolvers and proxies are host code**; their bugs are outside this model.
5. **Tailwind/CSS surface.** Class names are static; user values reach `style` only through sanitized/clamped paths, but `color-mix`/gradients of arbitrary valid colors are allowed.
6. **Dependencies.** markdown-it and React are trusted; `npm audit` runs in CI but cannot see zero-days.
7. **No sandbox boundary.** A Worker would isolate CPU, not authority (see decisions).
8. **Browser behaviors not verifiable in happy-dom** (focus, layout, edge fitting) were verified manually in Chrome; they are not covered by an automated browser suite in CI yet.

* (2.4) No process/realm isolation; prompts show attacker-influenced strings; resolver-side SSRF/DNS rebinding is the host adapter's responsibility; reserved permissions (`storage`, `state.shared`, `navigation`, `clipboard.write`) do not exist yet. See `permissions.md` §9–§10.

## 5. What is not covered
Network-layer attacks, host-side event handlers, authentication/authorization of emitted events, accessibility attacks, and any host-provided custom renderer (`renderers` prop) — custom renderers get full control and must apply the same rules.
