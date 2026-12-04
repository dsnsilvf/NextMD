# Isolated rendering (Phase 2.6)

## Recommended path for third-party content
```ts
import { createMessagingSurface } from '@nextmd/isolated';
const surface = createMessagingSurface({ container, assets: { guestScript, guestCss, workerScript }, allowedEvents: ['order.create'], onAction, onReport });
surface.add({ id, author, time, source });   // host chrome (author, time, report, unlock) is drawn by the host OUTSIDE the iframe
```
Every document is a sandboxed iframe (`sandbox="allow-scripts"`, opaque origin, nonce'd CSP `default-src 'none'`, `connect-src 'none'`, `worker-src blob:`, `allow=""`, no-referrer) whose interpreter runs in a Dedicated Worker; it starts locked, is mounted lazily near the viewport under a host-wide live budget, and can emit only allowlisted events after the user presses the host-drawn unlock. Lower level: `createIsolatedView`, `createLazyIsolatedView`, `CapabilityBroker`, `ResourceBroker`.

Trusted modes (`renderMode: 'trusted'`, in-realm `NextMDView`) need an explicit host decision: a runtime with profile `untrusted`/`custom` is refused by `NextMDView` unless `allowUnisolated` is passed. Documents, themes and components cannot choose their trust level.

## Verified in real browsers (Chromium, Firefox, WebKit: `npm run test:browsers`)
Opaque origin; no host DOM/cookies/storage; no network from the iframe **or its Worker** (positive-control probe); no navigation/popups; hostile guest cannot forge/replay/oversize/pollute/flood; protocol fuzzing against a real guest (storm → fail-closed termination, host unharmed); events denied until granted and allowlisted; Resource Broker only; uncooperative termination of a spinning Worker; modal focus/Escape stays inside the sandbox; high contrast imposed by the host; 14 examples render in the sandbox; hostile documents (deep layout, token chain, variant explosion, loops, animations, timer flood) individually and combined, with host frame gaps before/during/after.

## Engine differences (measured, not assumed)
* Chromium isolates a spinning iframe thread (out of process); **Firefox and WebKit do not**: a spinning iframe main thread froze the host for ≈2.5 s. Hence the Worker split: Worker spins are harmless to the host in all three engines.
* WebKit in the development environment needed ICU/libxml/libjxl stubs (CachyOS, no root): an environment workaround, not a product concern.

## What is NOT guaranteed
* Browser bugs, side channels, speculative-execution attacks and GPU/CPU/memory exhaustion are outside what NextMD can promise. The watchdogs are heartbeats, not real-time guarantees.
* **Residual:** the renderer (shell main thread) is bounded only by deterministic tree/geometry limits; a compromised or pathological shell can still stall the host in Firefox/WebKit until the iframe is removed.
* A document can still deceive users inside its own box; host chrome must stay outside the iframe (the reference integration does).
* Trusted mode shares the host realm by design. DNS rebinding/SSRF for custom proxy resolvers remains the host's responsibility.
* Event payloads emitted by documents are untrusted data: the application must validate them server-side.
