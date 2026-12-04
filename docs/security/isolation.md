# Isolated rendering (Phase 2.6)

`createIsolatedView({ container, source, guestScript, guestCss, config, broker, resources })` (package `@nextmd/isolated`) mounts the document in `<iframe sandbox="allow-scripts">` (no `allow-same-origin`, popups, forms, modals, top navigation or downloads), `allow=""`, `referrerpolicy=no-referrer`, a nonce'd CSP (`default-src 'none'`; scripts by nonce; images/media/fonts only `blob:`/`data:`; `connect-src 'none'`; `frame-src 'none'`; `form-action 'none'`; `worker-src 'none'`) and a transferred `MessageChannel`. Build the guest with `npm run build:guest`.

## What is verified (real Chromium, `tests/browser`)
Opaque origin; no access to host DOM/cookies/localStorage; no network (fetch/Image/beacon), host origin sees zero requests; no top navigation or popups; hostile guest cannot forge/replay/oversize/pollute/flood the channel; external events denied until granted (and scoped); relative/protocol-relative/absolute-path resources never hit the host origin; allowed resources are fetched only by the host broker and shown as `blob:`; infinite-loop guest is terminated by the watchdog while host frames continue (measured); terminate removes the iframe and revokes grants; 60 create/destroy cycles leave nothing behind; lazy mounting, suspension and a live-document budget; host-imposed high contrast; extend/replace/unstyled computed-style differences; all 14 examples render in the sandbox.

## What is NOT guaranteed
* The sandbox is the browser's. Browser bugs, side channels, speculative-execution attacks and GPU/CPU/memory exhaustion are outside what NextMD can promise; the watchdog is a heartbeat, not a real-time guarantee, and a same-process iframe could stall the host (Chromium out-of-process behaviour observed, not guaranteed).
* Only Chromium was exercised. Firefox and WebKit: NOT_VERIFIED.
* A document can still deceive users inside its own box; host chrome (sender, origin, permissions, report, close) must live outside the iframe.
* Trusted mode shares the host realm by design: use it only for content the host trusts.
* The Resource Broker blocks private literals but DNS rebinding/SSRF for proxy resolvers remains the host's responsibility.
