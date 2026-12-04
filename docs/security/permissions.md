# Permissions, Interaction Lock and trust (Phase 2.4)

NextMD documents are written by people (or models steered by people) the host does not know, and in a messaging app any user can share one. **Every document is treated as potentially malicious.** This page describes the authorization layer added in Phase 2.4: what it decides, where the decision is made, what a document can and cannot do, and what the host application must still do itself. Security takes priority over features, convenience and performance; where they conflicted, the first won (see "Compatibility notes").

Nothing here makes NextMD "completely secure". See §9 (residual risks) and §10 (host responsibilities).

## 1. Five separate ideas

| Concept | Who owns it | What it is |
|---|---|---|
| **Capability** | the client | what this build *can* do (`events`, `animations`, `resources`…). Unchanged since 2.1. |
| **Permission** | the host | the right to perform one *kind* of effect for one document (§3). |
| **Policy** | the host | the static rules: profile, per-permission `allow` / `ask` / `deny`, scoped rules (`events`, `resources`). |
| **Budget** | the host / governor | how much (timers, animations, updates per second, prompts per minute). |
| **Trust** | the host | which profile a given document gets. **A document can never set, raise or influence its own trust.** |

The effective decision is the intersection:

```
supported capability ∩ host policy ∩ grants ∩ lock / lifecycle ∩ budgets
```

An explicit host `deny` (a *hard* deny: a per-permission or scoped `deny`, or `revoke(p, { deny: true })`) always wins. `defaultPolicy: 'deny'` and the permissions a profile simply does not list are *soft* denials: the host may still `grant()` them later.

## 2. Document side: `@permissions` is a request, never a grant

```mdx2
@permissions {
  events.external: "chat.send"
  resources.external: "https://img.example.com"
  animation
}
```

* It only **declares what the document would like**. It renders nothing, changes nothing, and grants nothing. It counts only at the top level of the document (elsewhere it is ignored with a `permissions-misplaced` warning); a patch that inserts one changes the *request*, never the grants.
* The host reads it with `instance.getRequestedPermissions()`, and the **static capability analyzer** (`instance.capabilityAnalysis()`) lists what the document *actually* uses, including things it did not declare (events it emits, hosts it loads, timers, animations, media, overlays), with `dynamic` flags where a value is computed. Under-declaration is reported (`permission-undeclared`); over-declaration costs nothing.
* The analysis is advisory for the host UI. **Enforcement does not depend on it**: every effect is checked again at the moment it happens.

## 3. Permissions

| Permission | Effect gated |
|---|---|
| `render` | showing the document at all (always allowed except when the host removes it) |
| `state.write` | the document changing its own state from user input |
| `events.local` | actions that stay inside the document |
| `events.external` | `emit(...)` to the host; scoped by event name |
| `animation` | keyframes, `animate=`, `transition=`, motion `@timeline`; scoped `infinite` |
| `timer` | `@timer(...)` |
| `media.play` | audio/video playback |
| `resources.external` | loading anything over the network (`http(s)://…` **and scheme-less references**, which the browser resolves against the host origin); scoped by origin |
| `resources.attachment` | `attachment://` / `asset://` through a host resolver |
| `storage`, `state.shared`, `navigation`, `clipboard.write` | **reserved**: listed so hosts can write policy now, **not implemented**; always unavailable |
| `overlay.viewport` | a modal/drawer using the whole viewport (needs a user gesture to open) |

Reserved permissions are intentionally not wired to anything: no privileged feature was invented to fill the list.

## 4. Profiles

| Profile | Meaning |
|---|---|
| `preview` | frozen: permanently locked, no grants possible. For link-preview-like rendering. |
| `untrusted` | initially **locked**; once unlocked, `state.write` and `events.local` are allowed; `animation`, `timer`, `media.play`, `resources.attachment` are `ask`; everything else is a soft deny. **An absent events allowlist means no external events** (see "Compatibility notes"). |
| `trusted` | local + external events (still through the allowlist), resources allowed, `overlay.viewport` is `ask`. |
| `custom` | the host supplies `permissions` entirely. |

```ts
const host = createHost();   // alias of createNextMD
const doc = host.create({
  source,
  events: ['chat.send'],                                   // external allowlist
  security: {
    profile: 'untrusted',
    interactionLock: 'locked',                             // 'locked' | 'unlocked' | 'manual' | 'policy'
    permissions: { timer: 'ask', 'events.external': { default: 'ask', events: { 'chat.send': 'allow' } } },
    patches: 'reanalyze',                                  // or 'reject-escalation'
  },
  onPermissionRequest: (req) => showMyOwnDialog(req),      // host UI: outside the document tree
  onSecurityViolation: (v) => audit(v),
});
```

SDK: `getPermissions()`, `getRequestedPermissions()`, `capabilityAnalysis()`, `getSecurityState()`, `lock()`, `unlock()`, `grant(p, opts)`, `revoke(p, { deny? })`, `revokeAll()`, `requestPermissions(list?)`, `suspend()`, `resume()`, `destroy()`.

## 5. Interaction Lock

A locked document renders, but is inert: no state writes, no external events, no timers, no animation, no media, no network loads (except host-resolved attachments, which the host controls). Denied operations are **dropped, never queued or replayed** when the document is unlocked. Locking a running document stops its timers, cancels in-flight requests and coalesced events. Controls are shown disabled (`data-nmd-locked`) and pointer/keyboard events are blocked at the root.

Modes: `locked` (until the host unlocks), `unlocked`, `manual` (host decides per document), `policy` (derived from profile).

## 6. Gestures, origins and prompts

Every effect carries an **origin**: `gesture`, `synthetic`, `reactive`, `lifecycle`, `scheduler`, `animation`, `host-response`, `streaming`, `patch` or `host`. Only a *trusted* user event (`event.isTrusted`) inside the view makes a `gesture` origin (100 ms window); untrusted/synthetic DOM events never do (`trustSyntheticEvents` exists only for test environments). Consequences:

* A permission prompt can only start from a `gesture`. Timers, lifecycle handlers, animations, late responses and patches cannot open one.
* Prompts are coalesced, rate-limited per minute, **deduplicated while one is already open for the same permission and scope**, and a denied permission enters a cooldown (`maxDenials`, `denyCooldownMs`).
* `overlay.viewport` needs a gesture; an overlay a document opens by itself stays contained.
* While a document is streaming (incomplete), nothing is authorized from `lifecycle` origin and no resource is loaded from a grant bound to an earlier revision.

The permission UI belongs to the host and is rendered **outside** the document tree. The request carries the document's own text only as `documentNote` (shown as data, truncated to 200 characters).

## 7. Grants are bound to what was reviewed

`grant()` records the requirement keys (`events.external:chat.send`, `resources.external:https://origin`…) and the revision it covered. A patch or a later stream chunk is re-analyzed; a grant whose basis no longer covers the new requirements is dropped (`escalation` violation) and the host must decide again. `blanket: true` opts out explicitly. Under `patches: 'reject-escalation'` such a patch is refused outright.

## 8. Events, motion and timers

* **Universal events** (`click`, `doubleClick`, `pointerDown/Up/Move/Enter/Leave`, `drag*`, `swipe`, `keyDown/Up`, `enterViewport`, `mount`, animation events, document-level `@events(...)`…) are available on every visual component. Handlers receive `event`, a **frozen plain object** (allowlisted fields, rounded numbers; no DOM node, function or prototype chain) built from a branded raw event; an unbranded or unknown input yields an empty event.
* The **dispatcher** rate-limits per handler and per document, coalesces high-frequency events, bounds reentrancy and nesting, and opens a circuit breaker on repeated errors. Keyboard events reach a document only when focus is already inside it and never from typing in a field.
* **Motion**: `transition=`, `animate=`, `@animation`/`@keyframe`, `scale/rotate/dx/dy`, `@timeline` (Web Animations). Every value is typed and clamped; generated CSS contains only numbers, keywords and palette colors; keyframe names are prefixed per view. Motion is gated by `animation`, a governor lease, reduced-motion, and the root **clips** (`overflow: clip`) as soon as anything moves.
* **Timers** run on one shared, injectable scheduler per host (min interval 16 ms, delta capped at 0.25 s, **no catch-up** after a stall); limits: 100 timers per host, 8 per document, 200/24 animations, 240 updates/s per document with a burst budget.

## 9. Residual risks (not removed)

* **No process isolation.** The interpreter and renderer run in the host's JavaScript realm. Defense is a closed language, typed props and tests, not a sandbox. A bug in NextMD or React is a bug in the host.
* **Budgets bound work per render/action, not wall-clock.** A host needing a hard guarantee must run the runtime where it can terminate it.
* **Visual deception remains possible inside the document's own box** (it can imitate system UI). Containment prevents covering the host, not impersonating inside the message. Keep message chrome outside the view.
* **Permission prompt text is attacker-influenced** (event names, hosts). The host must render it as data and show the exact origin/event it is granting.
* **Resolvers are host code.** SSRF, DNS-rebinding and redirect handling for `attachment://`/`asset://` (or any server-side fetch the host does on a document's behalf) are the host adapter's job; NextMD's `checkUrl`/`isPrivateHost` only filter what the browser is asked to load.
* **Timing/side channels** (animation timing, load timing) are not addressed.
* **Reserved permissions are unavailable**, not "denied by default": the features do not exist.
* Fuzzing and adversarial tests found real issues (below) and found none after the fixes **within the generators used**; that is evidence, not proof.

## 10. What the host must do

1. Choose the profile per document from *its own* knowledge of the sender; never from document content.
2. Configure `events` as an explicit allowlist with field schemas, and validate every payload server-side.
3. Render permission prompts itself, outside the document, from the request object; show scope (event / origin).
4. Implement `attachment://`/`asset://` resolvers defensively (authorization, SSRF/DNS-rebinding, size and type limits).
5. Keep `trustSyntheticEvents` off in production.
6. Keep message chrome (sender, time, report button) outside `NextMDView`; use `overlays="contained"` unless the product needs viewport overlays.
7. Mount only documents that are visible (`autoSuspend`); destroy instances when messages leave the list.
8. Add a CSP; NextMD emits one `<style data-nmd-keyframes>` per view with a fixed shape (nonce it or allow it explicitly).
9. Consider running very large or high-risk documents behind a worker/iframe boundary the host controls.

## 11. Compatibility notes (intentional behavior changes)

* **No `security` option = legacy mode**: unlocked, every permission allowed, and an absent `events` allowlist allows all external events (the 2.3 behavior). It is kept so existing hosts keep working, is **documented as unsafe for user-generated content**, and is never selected by a profile.
* **With an explicit `security` configuration, an absent events allowlist blocks all external events** (`event-not-allowed`). In 2.3 absence meant "allow everything"; that was the unsafe default this phase was asked to remove.
* `allowExternal` resources now require `resources.external`; scheme-less references count as external (they hit the host origin).
* `<style data-nmd-keyframes>` is the one `<style>` the renderer may emit; the DOM invariant test allows exactly that shape.
* The classic data-line `@timeline` and the motion `@timeline` share a name; a body of `@animate`/`@parallel` selects the motion form.
* Canvas `transition` stays in seconds; the universal `transition=` is in milliseconds.
* Documents mounted while **streaming**, **unmounted** or **suspended** do not run `mount`-type handlers (fired once active).

## 12. Findings fixed in this phase

| # | Finding | Fix | Regression test |
|---|---|---|---|
| 1 | With any events allowlist absent, every external event was allowed | absent ⇒ blocked under an explicit `security` config | `tests/security/gate*.test.ts*` |
| 2 | `@avatar(src=https://…)` created an `<img>` without the ResourceManager, bypassing lock and permissions | avatar loads through `useResource` | `adversarial.test.tsx` VULN-1 |
| 3 | `animate=constructor`, `ease="constructor"` resolved through `Object.prototype` (garbage CSS) | own-property lookups + null-prototype animation table | VULN-2 |
| 4 | A `@card(dx=…)` / keyframe could paint outside the message | root clips when motion is used | `adversarial.test.tsx` visual boundary |
| 5 | Overlay "gesture" was recorded for untrusted DOM events | `noteUserEvent` result drives the overlay gesture | `adversarial.test.tsx` overlay |
| 6 | A click flood stacked up to four identical permission prompts | open requests deduplicated per permission+scope | `adversarial.test.tsx` rate-limit |
| 7 | **Scheme-less resource references (`/api/x`, `logo.png`) were treated as inline** — a locked or un-granted document could make the user's browser GET a path on the *host origin* (with cookies) through `@image`, `@avatar`, `![]()` | classified as `resources.external` and gated | VULN-3 (found by fuzzing) |
| 8 | Legacy `revoke()` had no effect on policy-allowed permissions | revoked marker requires a new grant | `permissions.test.ts` |
