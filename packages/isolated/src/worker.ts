/**
 * Dedicated Worker entry. Owns everything computational: parsing, compilation, expression evaluation, state, style resolution, event
 * handling, patches and the deterministic limits. It has no DOM and, because it inherits the iframe's CSP (`connect-src 'none'`), no network.
 * It is created from trusted bundle text by the shell; the document cannot choose or modify this code.
 */
import { createHost, type Instance } from '@nextmd/host';
import { encode, type GateSnapshot, type WorkerIn, type WorkerOut } from './bridge';
import type { GuestConfig } from './protocol';

declare const self: { postMessage(m: WorkerOut): void; onmessage: ((e: MessageEvent<WorkerIn>) => void) | null; close(): void };
const PERMS = ['render', 'state.write', 'events.local', 'events.external', 'animation', 'timer', 'media.play', 'resources.external', 'resources.attachment', 'overlay.viewport'];
let inflight = 0, dirty = false, lastPush = 0, maxInflight = 2, minInterval = 33, timer: ReturnType<typeof setTimeout> | undefined, ack = 0, inst: Instance | undefined, table = new Map<string, (...a: unknown[]) => unknown>(), prevTable = new Map<string, (...a: unknown[]) => unknown>(), scheduled = false, dead = false;
const post = (m: WorkerOut) => { if (!dead) self.postMessage(m); };

function pushTree() {
  scheduled = false; if (!inst || dead) return;
  // Backpressure: never more than `maxInflight` trees unacknowledged by the shell, and at most one tree per `minInterval` (trailing edge keeps the latest state). Intermediate states are dropped, never queued.
  if (inflight >= maxInflight) { dirty = true; return; }
  const wait = lastPush + minInterval - Date.now(); if (wait > 0) { dirty = true; if (!timer) timer = setTimeout(() => { timer = undefined; if (dirty) { dirty = false; pushTree(); } }, wait); return; }
  dirty = false; lastPush = Date.now(); inflight++;
  const rt = inst.runtime, r = rt.render();
  prevTable = table; table = new Map();
  const tree = encode({ nodes: r.nodes, theme: r.theme, sheet: r.sheet, stylingMode: r.stylingMode, animations: r.animations, targets: [...r.targets], diagnostics: r.diagnostics.slice(0, 200).map((d) => ({ severity: d.severity, code: d.code, message: String(d.message).slice(0, 300) })) }, table);
  const allowed: Record<string, boolean> = {}; for (const p of PERMS) { try { allowed[p] = rt.gate.can(p as never); } catch { allowed[p] = false; } }
  const gate: GateSnapshot = { locked: rt.gate.locked, allowed };
  post({ t: 'tree', version: rt.getVersion(), ack, tree, gate, docEvents: ['keyDown', 'keyUp'].filter((e) => rt.hasDocEvent(e)), suspended: rt.suspended, budget: { animations: 100 } });
}
const schedule = () => { if (!scheduled) { scheduled = true; setTimeout(pushTree, 0); } };

function start(source: string, cfg: GuestConfig) {
  const host = createHost({
    security: { profile: cfg.profile, permissions: { 'resources.external': 'allow', ...(cfg.allowedEvents?.length ? { 'events.external': 'allow' } : {}), ...Object.fromEntries((cfg.allow ?? []).map((k) => [k, 'allow'])) } },
    events: cfg.allowedEvents ?? [],
    resources: { allowExternal: true, allowedHosts: cfg.allowedHosts ?? [] },
    limits: { ...(cfg.maxNodes ? { maxNodes: cfg.maxNodes } : {}), ...(cfg.maxSourceBytes ? { maxSourceBytes: cfg.maxSourceBytes } : {}) },
    designSystem: cfg.designMode ? { mode: cfg.designMode } : undefined,
    onSecurityViolation: (v: unknown) => post({ t: 'violation', kind: 'security', detail: JSON.stringify(v).slice(0, 400) }),
  } as never);
  maxInflight = cfg.render?.maxInflight ?? 2; minInterval = Math.round(1000 / (cfg.render?.maxTreesPerSecond ?? 30));
  const surface = host.createSurface({ type: cfg.surface.type, maxWidth: cfg.surface.width, maxHeight: cfg.surface.height });
  inst = host.create({ source, surface, onEvent: (ev) => post({ t: 'emit', requestId: ev.requestId, name: ev.name, payload: ev.payload }) });
  inst.runtime.setSurface({ width: cfg.surface.width, height: cfg.surface.height } as never);
  inst.runtime.subscribe(schedule);
  pushTree();
  post({ t: 'ready', diagnostics: inst.diagnostics.length });
  const rank: Record<string, number> = { error: 0, warning: 1 };   // the 100-item cap must never push an error out behind informational notes
  post({ t: 'diagnostics', items: [...inst.diagnostics].sort((a, b) => (rank[a.severity] ?? 2) - (rank[b.severity] ?? 2)).slice(0, 100).map((d) => ({ severity: String(d.severity), message: String(d.message).slice(0, 500), code: String(d.code).slice(0, 60), ...(d.hint ? { hint: String(d.hint).slice(0, 300) } : {}), line: d.span?.start?.line ?? 0, col: d.span?.start?.col ?? 0 })) });
}

self.onmessage = (e) => {
  const m = e.data;
  try {
    switch (m.t) {
      case 'init': start(m.source, m.config as GuestConfig); break;
      case 'update': inst?.update(m.source); schedule(); break;
      case 'patch': inst?.applyPatch(m.text); schedule(); break;
      case 'respond': inst?.respond(m.requestId, { data: m.data, error: m.error }); schedule(); break;
      case 'gesture': inst?.runtime.noteUserEvent(m.trusted); break;
      case 'call': {
        ack = Math.max(ack, m.cseq);
        const fn = table.get(m.id) ?? prevTable.get(m.id); if (!fn || !inst) { schedule(); break; }
        inst.runtime.noteUserEvent(m.trusted);
        const run = () => fn(...m.args);
        if (m.origin) inst.runtime.withOrigin(m.origin as never, run); else run();
        schedule(); break;
      }
      case 'doc-event': inst?.runtime.fireDocEvent(m.type, m.extra, m.origin as never); schedule(); break;
      case 'lock': if (m.locked) inst?.lock(); else inst?.unlock(); schedule(); break;
      case 'suspend': inst?.runtime.setSuspended(m.on); schedule(); break;
      case 'mounted': inst?.runtime.setMounted(m.on); schedule(); break;
      case 'surface': inst?.runtime.setSurface({ width: m.width, height: m.height } as never); break;
      case 'rendered': inflight = Math.max(0, inflight - 1); if (dirty) schedule(); break;
      case 'ping': post({ t: 'pong', n: m.n }); break;
      case 'destroy': dead = true; try { inst?.destroy(); } catch { /* ignore */ } self.close(); break;
    }
  } catch (err) { post({ t: 'fatal', message: String(err instanceof Error ? err.message : err).slice(0, 300) }); }
};
