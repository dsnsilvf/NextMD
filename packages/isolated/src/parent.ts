/** Trusted-host side of isolated rendering: builds the sandbox, owns the channel, validates every message, enforces policy via brokers. */
import { CapabilityBroker, ResourceBroker, type CapContext, type Lifecycle } from './broker';
import { PROTOCOL_VERSION, validate, type GuestConfig, type GuestToHost, type HostToGuest } from './protocol';

export const SANDBOX_FLAGS = 'allow-scripts';   // deliberately NOT: allow-same-origin, allow-popups, allow-forms, allow-modals, allow-top-navigation, allow-downloads
export function guestCsp(nonce: string): string {
  return [`default-src 'none'`, `script-src 'nonce-${nonce}'`, `style-src 'unsafe-inline'`, `img-src blob: data:`, `media-src blob:`, `font-src blob: data:`, `connect-src 'none'`, `frame-src 'none'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`, `worker-src blob:`].join('; ');
}
export function guestSrcdoc(guestScript: string, nonce: string, guestCss = '', workerScript = ''): string {
  const js = guestScript.replace(/<\/(script)/gi, '<\\/$1'), wjs = workerScript.replace(/<\/(script)/gi, '<\\/$1');
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${guestCsp(nonce)}"><meta name="referrer" content="no-referrer"><style>html,body{margin:0;padding:0;background:transparent;overflow:auto}#nextmd-root{min-height:1px}</style><style>${guestCss.replace(/<\/style/gi, '<\\/style')}</style></head><body><div id="nextmd-root"></div><script type="text/plain" id="nmd-worker">${wjs}</script><script nonce="${nonce}">${js}</script></body></html>`;
}
const rand = () => { const a = new Uint8Array(16); crypto.getRandomValues(a); return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join(''); };

export interface IsolatedOptions {
  container: HTMLElement;
  source: string;
  /** Built guest bundle (see scripts/build-guest.ts). */
  guestScript: string;
  /** Compiled stylesheet of the renderer (same build as the script). */
  guestCss?: string;
  /** Built Worker bundle (parser, runtime, host). Embedded as inert text; the shell turns it into a blob: Dedicated Worker. */
  workerScript: string;
  config: GuestConfig;
  broker: CapabilityBroker;
  resources: ResourceBroker;
  documentId?: string; userId?: string;
  /** Hard cap for the iframe's size; resize requests are clamped to it. */
  maxSize?: { width: number; height: number };
  /** Heartbeat: if the guest does not answer within `timeoutMs` the host terminates it. Watchdog, not a real-time guarantee. */
  watchdog?: { intervalMs: number; timeoutMs: number };
  maxMessagesPerSecond?: number; maxViolations?: number;
  /** Host-side backpressure towards the guest: `update()` is coalesced to the newest source at most this many times per second (default 20); `patch()` is queued (≤ maxQueuedPatches, default 200, overflow dropped and reported as `host:patch-queue-full`) and delivered at most this many per second (default 60). */
  maxUpdatesPerSecond?: number; maxPatchesPerSecond?: number; maxQueuedPatches?: number;
  onTerminated?: (reason: string) => void;
  onViolation?: (kind: string, detail: string) => void;
  onDiagnostics?: (items: { severity: string; message: string; code?: string; hint?: string; line?: number; col?: number }[]) => void;
  /** Called after the guest answers its handshake. */
  onReady?: () => void;
}
export interface IsolatedView {
  readonly instanceId: string; readonly iframe: HTMLIFrameElement; readonly state: Lifecycle;
  update(source: string): void; patch(text: string): void; lock(): void; unlock(): void; suspend(): void; resume(): void;
  resize(width: number, height: number): void; setAccessibility(a: { highContrast: boolean; reducedMotion: boolean }): void; setColorScheme(colorScheme: 'light' | 'dark' | 'auto' | 'inherit', lockTheme?: boolean): void;
  /** Immediate, uncooperative termination: the iframe is removed and the channel closed. Idempotent. */
  terminate(reason?: string): void;
  stats(): { received: number; rejected: number; violations: number };
  /** @internal Test hook: posts an arbitrary (possibly malformed) value on the host side of the channel. The host can already send any valid message; this only lets tests send INVALID ones to a real guest. */
  __testRawPost(raw: unknown): void;
}

export function createIsolatedView(o: IsolatedOptions): IsolatedView {
  const instanceId = `iso-${rand().slice(0, 12)}`, documentId = o.documentId ?? instanceId;
  const nonce = rand();
  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', SANDBOX_FLAGS);
  iframe.setAttribute('referrerpolicy', 'no-referrer');
  iframe.setAttribute('allow', '');                      // Permissions Policy: no powerful features delegated
  iframe.setAttribute('loading', 'eager');
  iframe.setAttribute('title', 'Untrusted document');
  (iframe as unknown as { csp?: string }).csp = guestCsp(nonce);   // Chromium: enforces the CSP on the embedded document even if its markup is replaced
  const maxW = o.maxSize?.width ?? o.config.surface.width, maxH = o.maxSize?.height ?? o.config.surface.height;
  const clamp = (w: number, h: number) => ({ width: Math.max(0, Math.min(w, maxW)), height: Math.max(0, Math.min(h, maxH)) });
  Object.assign(iframe.style, { border: '0', display: 'block', width: `${o.config.surface.width}px`, height: `${o.config.surface.height}px`, maxWidth: '100%', colorScheme: 'normal', contain: 'strict' });
  iframe.srcdoc = guestSrcdoc(o.guestScript, nonce, o.guestCss, o.workerScript);

  let state: Lifecycle = 'locked', outSeq = 0, inSeq = 0, received = 0, rejected = 0, violations = 0, window1s = 0, windowStart = Date.now(), port: MessagePort | undefined, wd: ReturnType<typeof setInterval> | undefined, lastPong = Date.now(), pingN = 0;
  const maxRate = o.maxMessagesPerSecond ?? 400, maxViol = o.maxViolations ?? 20;
  const ctx: CapContext = { documentId, instanceId, userId: o.userId, lifecycle: () => state };
  const send = (m: HostToGuest, transfer: Transferable[] = []) => { if (port && state !== 'destroyed') port.postMessage({ v: PROTOCOL_VERSION, inst: instanceId, seq: ++outSeq, ...m }, transfer); };

  // ---- host → guest pacing (update coalescing, bounded patch queue)
  const maxUpd = o.maxUpdatesPerSecond ?? 20, maxPat = o.maxPatchesPerSecond ?? 60, maxQ = o.maxQueuedPatches ?? 200;
  let updLast = 0, updPending: string | undefined, updTimer: ReturnType<typeof setTimeout> | undefined; const patchQ: string[] = []; let patchTimer: ReturnType<typeof setInterval> | undefined;
  const pacedUpdate = (source: string) => {
    const wait = updLast + 1000 / maxUpd - Date.now();
    if (wait <= 0) { updLast = Date.now(); updPending = undefined; send({ t: 'update', source }); return; }
    updPending = source; updTimer ??= setTimeout(() => { updTimer = undefined; if (updPending !== undefined) { const src = updPending; updPending = undefined; updLast = Date.now(); send({ t: 'update', source: src }); } }, wait);
  };
  const pacedPatch = (text: string) => {
    if (patchQ.length >= maxQ) { o.onViolation?.('host:patch-queue-full', `dropped (queue ${maxQ})`); return; }
    patchQ.push(text);
    patchTimer ??= setInterval(() => { const t = patchQ.shift(); if (t === undefined) { clearInterval(patchTimer); patchTimer = undefined; return; } send({ t: 'patch', text: t }); }, Math.max(1, Math.round(1000 / maxPat)));
  };
  const terminate = (reason = 'terminated') => {
    if (state === 'destroyed') return;
    state = 'destroyed'; if (updTimer) clearTimeout(updTimer); if (patchTimer) clearInterval(patchTimer); patchQ.length = 0;
    if (wd) clearInterval(wd);
    try { port?.postMessage({ v: PROTOCOL_VERSION, inst: instanceId, seq: ++outSeq, t: 'destroy' }); } catch { /* ignore */ }
    try { port?.close(); } catch { /* ignore */ }
    port = undefined; iframe.remove();
    o.broker.revokeAll(instanceId); o.resources.release(instanceId);
    o.onTerminated?.(reason);
  };
  const violation = (kind: string, detail: string) => { violations++; o.onViolation?.(kind, detail); if (violations > maxViol) terminate('too many protocol violations'); };

  const handle = async (m: { seq: number } & GuestToHost) => {
    switch (m.t) {
      case 'ready': state = 'locked'; o.onReady?.(); break;
      case 'pong': lastPong = Date.now(); break;
      case 'diagnostics': o.onDiagnostics?.(m.items.map((i) => ({ severity: i.severity, message: i.message, ...(i.code ? { code: i.code } : {}), ...(i.hint ? { hint: i.hint } : {}), ...(i.line ? { line: i.line, col: i.col ?? 0 } : {}) }))); break;
      case 'violation': violation(`guest:${m.kind}`, m.detail); break;
      case 'resize-request': { const s = clamp(m.width, m.height); iframe.style.width = `${s.width}px`; iframe.style.height = `${s.height}px`; send({ t: 'resize', ...s }); break; }
      case 'emit': {
        const r = await o.broker.request(ctx, 'events.emit', { name: m.name, payload: m.payload, requestId: m.requestId });
        if (state !== 'destroyed') send(r.ok ? { t: 'respond', requestId: m.requestId, data: r.data } : { t: 'respond', requestId: m.requestId, error: `${r.error.code}: ${r.error.message}` });
        break;
      }
      case 'resource': {
        const r = await o.broker.request(ctx, 'resources.fetch', { url: m.url, kind: m.kind });
        if (state === 'destroyed') break;
        if (r.ok) { const d = r.data as { mime: string; bytes: ArrayBuffer }; send({ t: 'resource-result', id: m.id, ok: true, mime: d.mime, bytes: d.bytes }, [d.bytes]); }
        else send({ t: 'resource-result', id: m.id, ok: false, error: `${r.error.code}` });
        break;
      }
      case 'destroyed': break;
    }
  };

  iframe.addEventListener('load', () => {
    if (state === 'destroyed' || !iframe.contentWindow) return;
    const ch = new MessageChannel(); port = ch.port1;
    port.onmessage = (ev) => {
      const t = Date.now(); if (t - windowStart > 1000) { windowStart = t; window1s = 0; }
      if (++window1s > maxRate) { terminate('message flood'); return; }
      received++;
      const v = validate(ev.data, 'g2h', { inst: instanceId, lastSeq: inSeq });
      if (!v.ok) { rejected++; violation('invalid-message', v.reason); return; }
      const m = ev.data as { seq: number } & GuestToHost; inSeq = m.seq;
      void handle(m);
    };
    iframe.contentWindow.postMessage({ nextmd: 'init', inst: instanceId }, '*', [ch.port2]);
    send({ t: 'init', source: o.source, config: o.config });
    if (o.watchdog) { lastPong = Date.now(); wd = setInterval(() => { if (Date.now() - lastPong > o.watchdog!.timeoutMs) terminate('unresponsive'); else send({ t: 'ping', n: ++pingN }); }, o.watchdog.intervalMs); }
  }, { once: true });
  o.container.appendChild(iframe);

  return {
    instanceId, iframe,
    get state() { return state; },
    __testRawPost: (raw) => { if (port && state !== 'destroyed') port.postMessage(raw); },
    update: pacedUpdate, patch: pacedPatch,
    lock: () => { if (state === 'active') state = 'locked'; send({ t: 'lock', locked: true }); },
    unlock: () => { if (state === 'locked') state = 'active'; send({ t: 'lock', locked: false }); },
    suspend: () => { if (state === 'active' || state === 'locked') { state = 'suspended'; send({ t: 'suspend' }); } },
    resume: () => { if (state === 'suspended') { state = 'active'; send({ t: 'resume' }); } },
    resize: (w, h) => { const s = clamp(w, h); iframe.style.width = `${s.width}px`; iframe.style.height = `${s.height}px`; send({ t: 'resize', ...s }); },
    setAccessibility: (a) => send({ t: 'a11y', ...a }),
    setColorScheme: (colorScheme, lockTheme) => send({ t: 'scheme', colorScheme, lockTheme }),
    terminate, stats: () => ({ received, rejected, violations }),
  };
}

/** Registers the two built-in capabilities every isolated document can be granted. The host decides grants. */
export function registerDefaultCapabilities(broker: CapabilityBroker, resources: ResourceBroker, onEvent: (e: { instanceId: string; documentId: string; name: string; payload: unknown; requestId: string }) => unknown | Promise<unknown>): void {
  broker.register<{ name: string; payload: unknown; requestId: string }, unknown>({
    name: 'events.emit', ratePerSecond: 20,
    validate: (p) => { const o = p as { name?: unknown }; return p && typeof p === 'object' && typeof o.name === 'string' && /^[A-Za-z][\w.:-]{0,63}$/.test(o.name) ? null : 'invalid event name'; },
    scopeOf: (p) => p.name,
    handler: (ctx, p) => onEvent({ instanceId: ctx.instanceId, documentId: ctx.documentId, name: p.name, payload: p.payload, requestId: p.requestId }),
  });
  broker.register<{ url: string; kind: 'image' | 'video' | 'audio' }, { mime: string; bytes: ArrayBuffer }>({
    name: 'resources.fetch', ratePerSecond: 30,
    validate: (p) => { const o = p as { url?: unknown; kind?: unknown }; return p && typeof o.url === 'string' && o.url.length < 2048 && (o.kind === 'image' || o.kind === 'video' || o.kind === 'audio') ? null : 'invalid resource request'; },
    scopeOf: (p) => { try { return new URL(p.url).origin; } catch { return '*invalid'; } },
    handler: (ctx, p, signal) => resources.get(ctx.instanceId, p.url, p.kind, signal),
  });
}

/** Host-wide budget of simultaneously LIVE isolated documents. The least recently visible one is evicted (terminated, back to its static preview) when the budget is exceeded. */
export class LiveBudget {
  private live = new Map<object, { evict: () => void; at: number; visible: () => boolean }>();
  constructor(readonly max = 8) {}
  get size() { return this.live.size; }
  acquire(key: object, h: { evict: () => void; visible: () => boolean }) {
    this.live.set(key, { ...h, at: Date.now() });
    while (this.live.size > this.max) {
      const victims = [...this.live.entries()].filter(([k]) => k !== key).sort((a, b) => Number(a[1].visible()) - Number(b[1].visible()) || a[1].at - b[1].at);
      const v = victims[0]; if (!v) break; this.live.delete(v[0]); v[1].evict();
    }
  }
  touch(key: object) { const e = this.live.get(key); if (e) e.at = Date.now(); }
  release(key: object) { this.live.delete(key); }
}
export interface LazyOptions extends IsolatedOptions { budget?: LiveBudget; rootMargin?: string; /** Static text shown while the document is not live. */ preview?: string; autoSuspend?: boolean }
export interface LazyView { readonly state: 'preview' | 'live' | 'suspended' | 'destroyed'; readonly view: IsolatedView | undefined; destroy(): void }
/** Mounts the sandbox only when the placeholder approaches the viewport; suspends it when it leaves; destroys the iframe on eviction or destroy(). */
export function createLazyIsolatedView(o: LazyOptions): LazyView {
  const holder = document.createElement('div');
  Object.assign(holder.style, { width: `${o.config.surface.width}px`, maxWidth: '100%', minHeight: `${Math.min(o.config.surface.height, 120)}px`, contain: 'content' });
  holder.setAttribute('data-nmd-preview', '');
  holder.textContent = o.preview ?? '';
  o.container.appendChild(holder);
  let state: LazyView['state'] = 'preview', view: IsolatedView | undefined, visible = false;
  const key = {};
  const mount = () => {
    if (state === 'destroyed' || view) return;
    holder.textContent = '';
    view = createIsolatedView({ ...o, container: holder, onTerminated: (r) => { view = undefined; o.budget?.release(key); if (state !== 'destroyed') { state = 'preview'; holder.textContent = o.preview ?? ''; } o.onTerminated?.(r); } });
    state = 'live'; o.budget?.acquire(key, { evict: () => view?.terminate('evicted'), visible: () => visible });
  };
  const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver((es) => {
    for (const e of es) {
      visible = e.isIntersecting;
      if (visible) { if (!view) mount(); else if (view.state === 'suspended') { view.resume(); state = 'live'; } o.budget?.touch(key); }
      else if (view && o.autoSuspend !== false && (view.state === 'active' || view.state === 'locked')) { view.suspend(); state = 'suspended'; }
    }
  }, { rootMargin: o.rootMargin ?? '200px' }) : undefined;
  if (io) io.observe(holder); else mount();
  return { get state() { return state; }, get view() { return view; }, destroy() { if (state === 'destroyed') return; const v = view; state = 'destroyed'; io?.disconnect(); o.budget?.release(key); v?.terminate('destroyed'); holder.remove(); } };
}
