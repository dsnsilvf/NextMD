/** Trusted-host side of isolated rendering: builds the sandbox, owns the channel, validates every message, enforces policy via brokers. */
import { CapabilityBroker, ResourceBroker, type CapContext, type Lifecycle } from './broker';
import { PROTOCOL_VERSION, validate, type GuestConfig, type GuestToHost, type HostToGuest } from './protocol';

export const SANDBOX_FLAGS = 'allow-scripts';   // deliberately NOT: allow-same-origin, allow-popups, allow-forms, allow-modals, allow-top-navigation, allow-downloads
export function guestCsp(nonce: string): string {
  return [`default-src 'none'`, `script-src 'nonce-${nonce}'`, `style-src 'unsafe-inline'`, `img-src blob: data:`, `media-src blob:`, `font-src blob: data:`, `connect-src 'none'`, `frame-src 'none'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`, `worker-src 'none'`].join('; ');
}
export function guestSrcdoc(guestScript: string, nonce: string, guestCss = ''): string {
  const js = guestScript.replace(/<\/(script)/gi, '<\\/$1');
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${guestCsp(nonce)}"><meta name="referrer" content="no-referrer"><style>html,body{margin:0;padding:0;background:transparent;overflow:auto}#nextmd-root{min-height:1px}</style><style>${guestCss.replace(/<\/style/gi, '<\\/style')}</style></head><body><div id="nextmd-root"></div><script nonce="${nonce}">${js}</script></body></html>`;
}
const rand = () => { const a = new Uint8Array(16); crypto.getRandomValues(a); return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join(''); };

export interface IsolatedOptions {
  container: HTMLElement;
  source: string;
  /** Built guest bundle (see scripts/build-guest.ts). */
  guestScript: string;
  /** Compiled stylesheet of the renderer (same build as the script). */
  guestCss?: string;
  config: GuestConfig;
  broker: CapabilityBroker;
  resources: ResourceBroker;
  documentId?: string; userId?: string;
  /** Hard cap for the iframe's size; resize requests are clamped to it. */
  maxSize?: { width: number; height: number };
  /** Heartbeat: if the guest does not answer within `timeoutMs` the host terminates it. Watchdog, not a real-time guarantee. */
  watchdog?: { intervalMs: number; timeoutMs: number };
  maxMessagesPerSecond?: number; maxViolations?: number;
  onTerminated?: (reason: string) => void;
  onViolation?: (kind: string, detail: string) => void;
  onDiagnostics?: (items: { severity: string; message: string }[]) => void;
  /** Called after the guest answers its handshake. */
  onReady?: () => void;
}
export interface IsolatedView {
  readonly instanceId: string; readonly iframe: HTMLIFrameElement; readonly state: Lifecycle;
  update(source: string): void; patch(text: string): void; lock(): void; unlock(): void; suspend(): void; resume(): void;
  resize(width: number, height: number): void; setAccessibility(a: { highContrast: boolean; reducedMotion: boolean }): void;
  /** Immediate, uncooperative termination: the iframe is removed and the channel closed. Idempotent. */
  terminate(reason?: string): void;
  stats(): { received: number; rejected: number; violations: number };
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
  iframe.srcdoc = guestSrcdoc(o.guestScript, nonce, o.guestCss);

  let state: Lifecycle = 'locked', outSeq = 0, inSeq = 0, received = 0, rejected = 0, violations = 0, window1s = 0, windowStart = Date.now(), port: MessagePort | undefined, wd: ReturnType<typeof setInterval> | undefined, lastPong = Date.now(), pingN = 0;
  const maxRate = o.maxMessagesPerSecond ?? 400, maxViol = o.maxViolations ?? 20;
  const ctx: CapContext = { documentId, instanceId, userId: o.userId, lifecycle: () => state };
  const send = (m: HostToGuest, transfer: Transferable[] = []) => { if (port && state !== 'destroyed') port.postMessage({ v: PROTOCOL_VERSION, inst: instanceId, seq: ++outSeq, ...m }, transfer); };

  const terminate = (reason = 'terminated') => {
    if (state === 'destroyed') return;
    state = 'destroyed';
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
      case 'diagnostics': o.onDiagnostics?.(m.items); break;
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
    update: (source) => send({ t: 'update', source }), patch: (text) => send({ t: 'patch', text }),
    lock: () => { if (state === 'active') state = 'locked'; send({ t: 'lock', locked: true }); },
    unlock: () => { if (state === 'locked') state = 'active'; send({ t: 'lock', locked: false }); },
    suspend: () => { if (state === 'active' || state === 'locked') { state = 'suspended'; send({ t: 'suspend' }); } },
    resume: () => { if (state === 'suspended') { state = 'active'; send({ t: 'resume' }); } },
    resize: (w, h) => { const s = clamp(w, h); iframe.style.width = `${s.width}px`; iframe.style.height = `${s.height}px`; send({ t: 'resize', ...s }); },
    setAccessibility: (a) => send({ t: 'a11y', ...a }),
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
