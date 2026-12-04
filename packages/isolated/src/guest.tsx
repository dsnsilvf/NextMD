import './guest.css';
/**
 * Guest entry: runs INSIDE the sandboxed iframe (opaque origin, no network, CSP default-src 'none'). It holds the document's runtime and
 * renderer; its only line to the world is the MessagePort the host transferred. It is treated as hostile by the host: the host re-validates
 * everything it sends, and authority for every privileged effect stays in the host's brokers.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createHost, type Instance } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { PROTOCOL_VERSION, validate, type GuestConfig, type GuestToHost, type HostToGuest } from './protocol';

declare global { interface Window { __nextmdGuestBooted?: boolean } }

function boot() {
  if (window.__nextmdGuestBooted) return; window.__nextmdGuestBooted = true;
  const onInit = (e: MessageEvent) => {
    // Only the embedding page may initialise us, and only once, with a transferred port.
    if (e.source !== window.parent || !e.ports[0] || !e.data || e.data.nextmd !== 'init' || typeof e.data.inst !== 'string') return;
    window.removeEventListener('message', onInit);
    start(e.ports[0], e.data.inst);
  };
  window.addEventListener('message', onInit);
}

function start(port: MessagePort, inst: string) {
  let outSeq = 0, inSeq = 0, instance: Instance | undefined, root: Root | undefined, config: GuestConfig | undefined, dead = false;
  const mount = document.getElementById('nextmd-root')!;
  const send = (m: GuestToHost) => { if (!dead) port.postMessage({ v: PROTOCOL_VERSION, inst, seq: ++outSeq, ...m }); };
  const pending = new Map<string, { resolve: (r: { url: string; mime?: string; size?: number; revoke?: () => void }) => void; reject: (e: Error) => void }>();
  let rid = 0;

  const resolver = (ref: { url: string; kind: 'image' | 'video' | 'audio'; signal: AbortSignal }) => new Promise<{ url: string; mime?: string; size?: number; revoke?: () => void }>((resolve, reject) => {
    const id = `r${++rid}`; pending.set(id, { resolve, reject });
    ref.signal.addEventListener('abort', () => { pending.delete(id); reject(new Error('aborted')); }, { once: true });
    send({ t: 'resource', id, url: ref.url, kind: ref.kind });
  });

  const create = (source: string, cfg: GuestConfig) => {
    const host = createHost({
      security: { profile: cfg.profile, permissions: { 'resources.external': 'allow', ...(cfg.allowedEvents?.length ? { 'events.external': 'allow' } : {}), ...Object.fromEntries((cfg.allow ?? []).map((k) => [k, 'allow'])) } } as never,
      events: cfg.allowedEvents ?? [],
      resolvers: { https: resolver, http: resolver, attachment: resolver, asset: resolver },
      resources: { allowExternal: true, allowedHosts: cfg.allowedHosts ?? [] },
      limits: { ...(cfg.maxNodes ? { maxNodes: cfg.maxNodes } : {}), ...(cfg.maxSourceBytes ? { maxSourceBytes: cfg.maxSourceBytes } : {}) } as never,
      designSystem: cfg.designMode ? { mode: cfg.designMode } as never : undefined,
      onSecurityViolation: (v: unknown) => send({ t: 'violation', kind: 'security', detail: JSON.stringify(v).slice(0, 400) }),
    } as never);
    const surface = host.createSurface({ type: cfg.surface.type, maxWidth: cfg.surface.width, maxHeight: cfg.surface.height });
    instance = host.create({ source, surface, onEvent: (ev) => send({ t: 'emit', requestId: ev.requestId, name: ev.name, payload: ev.payload }) });
    instance.runtime.setSurface({ width: cfg.surface.width, height: cfg.surface.height } as never);
    root = createRoot(mount);
    root.render(createElement(NextMDView, { runtime: instance.runtime, overlays: 'contained', highContrast: !!cfg.highContrast }));
    send({ t: 'ready', diagnostics: instance.diagnostics.length });
    send({ t: 'diagnostics', items: instance.diagnostics.slice(0, 100).map((d) => ({ severity: String(d.severity), message: String(d.message).slice(0, 500) })) });
  };
  const teardown = () => { dead = true; try { root?.unmount(); instance?.destroy(); } catch { /* ignore */ } port.close(); for (const p of pending.values()) p.reject(new Error('destroyed')); pending.clear(); mount.textContent = ''; };

  port.onmessage = (ev) => {
    const v = validate(ev.data, 'h2g', { inst, lastSeq: inSeq });
    if (!v.ok) { send({ t: 'violation', kind: 'invalid-message', detail: v.reason.slice(0, 200) }); return; }
    const m = ev.data as { seq: number } & HostToGuest; inSeq = m.seq;
    switch (m.t) {
      case 'init': config = m.config; document.documentElement.toggleAttribute('data-nmd-hc', !!m.config.highContrast); create(m.source, m.config); break;
      case 'update': instance?.update(m.source); break;
      case 'patch': instance?.applyPatch(m.text); break;
      case 'respond': instance?.respond(m.requestId, { data: m.data, error: m.error }); break;
      case 'resource-result': {
        const p = pending.get(m.id); if (!p) break; pending.delete(m.id);
        if (m.ok && m.bytes && m.mime) { const url = URL.createObjectURL(new Blob([m.bytes], { type: m.mime })); p.resolve({ url, mime: m.mime, size: m.bytes.byteLength, revoke: () => URL.revokeObjectURL(url) }); }
        else p.reject(new Error(m.error ?? 'denied'));
        break;
      }
      case 'lock': if (m.locked) instance?.lock(); else instance?.unlock(); break;
      case 'suspend': instance?.suspend(); break;
      case 'resume': instance?.resume(); break;
      case 'resize': instance?.runtime.setSurface({ width: m.width, height: m.height } as never); break;
      case 'a11y': document.documentElement.toggleAttribute('data-nmd-hc', m.highContrast); document.documentElement.toggleAttribute('data-nmd-rm', m.reducedMotion); break;
      case 'ping': send({ t: 'pong', n: m.n }); break;
      case 'destroy': send({ t: 'destroyed' }); teardown(); break;
    }
    void config;
  };
}
boot();
