/**
 * Guest shell: runs INSIDE the sandboxed iframe (opaque origin, no network). It only RENDERS. All computation — parsing, expressions, state,
 * style resolution, events, limits — runs in a Dedicated Worker created from trusted bundle text embedded by the host. The shell talks to the
 * host over the transferred MessagePort and to the Worker over the Worker port; it supervises the Worker with a heartbeat.
 */
import './guest.css';
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { NextMDView } from '@nextmd/renderer-react';
import { PROTOCOL_VERSION, validate, type GuestConfig, type GuestToHost, type HostToGuest } from './protocol';
import { RemoteRuntime } from './remote';
import type { WorkerIn, WorkerOut } from './bridge';

declare global { interface Window { __nextmdGuestBooted?: boolean } }
const WORKER_TIMEOUT_MS = 3000, WORKER_BEAT_MS = 500;

function boot() {
  if (window.__nextmdGuestBooted) return; window.__nextmdGuestBooted = true;
  const onInit = (e: MessageEvent) => {
    if (e.source !== window.parent || !e.ports[0] || !e.data || e.data.nextmd !== 'init' || typeof e.data.inst !== 'string') return;
    window.removeEventListener('message', onInit); start(e.ports[0], e.data.inst);
  };
  window.addEventListener('message', onInit);
}

function start(port: MessagePort, inst: string) {
  let outSeq = 0, inSeq = 0, root: Root | undefined, remote: RemoteRuntime | undefined, worker: Worker | undefined, beat: ReturnType<typeof setInterval> | undefined, lastPong = Date.now(), pingN = 0, dead = false, config: GuestConfig | undefined;
  const mount = document.getElementById('nextmd-root')!;
  const send = (m: GuestToHost) => { if (!dead) port.postMessage({ v: PROTOCOL_VERSION, inst, seq: ++outSeq, ...m }); };
  const toWorker = (m: WorkerIn) => { try { worker?.postMessage(m); } catch { /* worker gone */ } };
  const pending = new Map<string, { resolve: (r: { url: string; mime?: string; size?: number; revoke?: () => void }) => void; reject: (e: Error) => void }>();
  let rid = 0;
  const resolver = (ref: { url: string; kind: 'image' | 'video' | 'audio'; signal: AbortSignal }) => new Promise<{ url: string; mime?: string; size?: number; revoke?: () => void }>((resolve, reject) => {
    const id = `r${++rid}`; pending.set(id, { resolve, reject });
    ref.signal.addEventListener('abort', () => { pending.delete(id); reject(new Error('aborted')); }, { once: true });
    send({ t: 'resource', id, url: ref.url, kind: ref.kind });
  });

  const killWorker = (why: string) => {
    if (!worker) return; worker.terminate(); worker = undefined; if (beat) clearInterval(beat);
    send({ t: 'violation', kind: 'worker-terminated', detail: why.slice(0, 200) });
    mount.setAttribute('data-nmd-stopped', '');
    root?.render(createElement('div', { role: 'alert', style: { padding: 12, font: '13px system-ui', color: 'CanvasText', background: 'Canvas', border: '1px dashed currentColor' } }, 'This document was stopped (resource limit).'));
  };
  let scheme: { colorScheme: 'light' | 'dark' | 'auto' | 'inherit'; lockTheme: boolean } = { colorScheme: 'inherit', lockTheme: false };
  const renderView = (cfg: GuestConfig) => { if (root && remote) root.render(createElement(NextMDView, { runtime: remote as never, overlays: 'contained', highContrast: !!cfg.highContrast, colorScheme: scheme.colorScheme, lockTheme: scheme.lockTheme, locale: cfg.locale, messages: cfg.messages })); };
  const startWorker = (cfg: GuestConfig, source: string) => {
    const text = document.getElementById('nmd-worker')?.textContent ?? '';
    if (!text) { send({ t: 'violation', kind: 'no-worker', detail: 'worker source missing' }); return; }
    const url = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
    try { worker = new Worker(url); } catch (e) { send({ t: 'violation', kind: 'worker-create-failed', detail: String(e).slice(0, 200) }); URL.revokeObjectURL(url); return; }
    URL.revokeObjectURL(url);
    remote = new RemoteRuntime(toWorker, { https: resolver, http: resolver, attachment: resolver, asset: resolver }, cfg.allowedHosts ?? [], cfg.render, (kind, detail) => send({ t: 'violation', kind: `render-limit:${kind}`, detail }));
    worker.onerror = (e) => killWorker(`worker error: ${e.message}`);
    worker.onmessage = (ev: MessageEvent<WorkerOut>) => {
      const m = ev.data;
      switch (m.t) {
        case 'tree': remote?.onTree(m); break;
        case 'emit': send({ t: 'emit', requestId: m.requestId, name: m.name, payload: m.payload }); break;
        case 'ready': send({ t: 'ready', diagnostics: m.diagnostics }); break;
        case 'diagnostics': send({ t: 'diagnostics', items: m.items }); break;
        case 'violation': send({ t: 'violation', kind: m.kind, detail: m.detail }); break;
        case 'fatal': send({ t: 'violation', kind: 'worker-fatal', detail: m.message }); break;
        case 'pong': lastPong = Date.now(); break;
      }
    };
    lastPong = Date.now();
    beat = setInterval(() => { if (Date.now() - lastPong > WORKER_TIMEOUT_MS) killWorker('worker unresponsive'); else toWorker({ t: 'ping', n: ++pingN }); }, WORKER_BEAT_MS);
    root = createRoot(mount);
    scheme = { colorScheme: cfg.colorScheme ?? 'inherit', lockTheme: !!cfg.lockTheme }; renderView(cfg);
    toWorker({ t: 'init', source, config: { ...cfg, fonts: undefined } });   // the worker never needs font bytes
  };
  const teardown = () => { dead = true; try { toWorker({ t: 'destroy' }); worker?.terminate(); root?.unmount(); } catch { /* ignore */ } if (beat) clearInterval(beat); port.close(); for (const p of pending.values()) p.reject(new Error('destroyed')); pending.clear(); mount.textContent = ''; };

  port.onmessage = (ev) => {
    const v = validate(ev.data, 'h2g', { inst, lastSeq: inSeq });
    if (!v.ok) { send({ t: 'violation', kind: 'invalid-message', detail: v.reason.slice(0, 200) }); return; }
    const m = ev.data as { seq: number } & HostToGuest; inSeq = m.seq;
    switch (m.t) {
      case 'init': config = m.config; for (const f of m.config.fonts ?? []) { try { const ff = new FontFace(f.family, f.data, f.weight ? { weight: f.weight } : undefined); document.fonts.add(ff); void ff.load().catch(() => undefined); } catch { /* a bad font must never break rendering */ } } document.documentElement.toggleAttribute('data-nmd-hc', !!m.config.highContrast); document.documentElement.toggleAttribute('data-nmd-surface-fill', m.config.surface.type === 'application'); startWorker(m.config, m.source); break;
      case 'update': toWorker({ t: 'update', source: m.source }); break;
      case 'patch': toWorker({ t: 'patch', text: m.text }); break;
      case 'respond': toWorker({ t: 'respond', requestId: m.requestId, data: m.data, error: m.error }); break;
      case 'resource-result': {
        const p = pending.get(m.id); if (!p) break; pending.delete(m.id);
        if (m.ok && m.bytes && m.mime) { const url = URL.createObjectURL(new Blob([m.bytes], { type: m.mime })); p.resolve({ url, mime: m.mime, size: m.bytes.byteLength, revoke: () => URL.revokeObjectURL(url) }); } else p.reject(new Error(m.error ?? 'denied'));
        break;
      }
      case 'lock': toWorker({ t: 'lock', locked: m.locked }); break;
      case 'suspend': toWorker({ t: 'suspend', on: true }); break;
      case 'resume': toWorker({ t: 'suspend', on: false }); break;
      case 'resize': toWorker({ t: 'surface', width: m.width, height: m.height }); break;
      case 'a11y': document.documentElement.toggleAttribute('data-nmd-hc', m.highContrast); document.documentElement.toggleAttribute('data-nmd-rm', m.reducedMotion); break;
      case 'scheme': scheme = { colorScheme: m.colorScheme, lockTheme: !!m.lockTheme }; if (config) renderView(config); break;
      case 'ping': send({ t: 'pong', n: m.n }); break;
      case 'destroy': send({ t: 'destroyed' }); teardown(); break;
    }
    void config;
  };
}
boot();
