/** Shell-side stand-in for `Runtime`: mirrors the Worker's resolved tree and forwards every interaction as data. Implements exactly the surface NextMDView uses. */
import { decode, plainArgs, type GateSnapshot, type WorkerIn, type WorkerOut } from './bridge';
import { ResourceManager, type ResourceResolver } from '@nextmd/runtime';
import { DEFAULT_RENDER_LIMITS, type RenderLimits } from './protocol';
import { DEFAULT_POLICY, type Gate, type GateEvent, type ResourcePolicy } from '@nextmd/core';

type Listener = () => void;
/** Shell-side admission control for a decoded tree: node count, depth, style declarations (total and per node) and canvas items. Iterative, cycle-safe, stops early. */
export function checkTree(nodes: unknown, L: Required<RenderLimits>): { ok: true; nodes: number; decls: number } | { ok: false; kind: string; detail: string } {
  let count = 0, decls = 0; const seen = new Set<object>(); const stack: [unknown, number, number][] = [[nodes, 0, -1]];   // [value, depth, canvasIndex]
  const canvasItems: number[] = [];
  while (stack.length) {
    const [v, depth, cv] = stack.pop()!;
    if (Array.isArray(v)) { for (const x of v) stack.push([x, depth, cv]); continue; }
    if (!v || typeof v !== 'object') { if (typeof v === 'string') { if (++count > L.maxNodes) return { ok: false, kind: 'nodes', detail: `more than ${L.maxNodes} nodes` }; } continue; }
    const n = v as { type?: string; name?: string; children?: unknown; sx?: Record<string, unknown>; props?: Record<string, unknown> };
    if (seen.has(n)) return { ok: false, kind: 'cycle', detail: 'cyclic tree' }; seen.add(n);
    if (++count > L.maxNodes) return { ok: false, kind: 'nodes', detail: `more than ${L.maxNodes} nodes` };
    if (depth > L.maxDepth) return { ok: false, kind: 'depth', detail: `deeper than ${L.maxDepth}` };
    let own = Object.keys(n.props ?? {}).length;
    const sx = n.sx as { box?: object; self?: object; states?: Record<string, object> } | undefined;
    if (sx) { own += Object.keys(sx.box ?? {}).length + Object.keys(sx.self ?? {}).length; for (const st of Object.values(sx.states ?? {})) own += Object.keys(st).length; }
    if (own > L.maxDeclsPerNode) return { ok: false, kind: 'declarations-per-node', detail: `${own} declarations on one node (max ${L.maxDeclsPerNode})` };
    if (decls += own, decls > L.maxStyleDecls) return { ok: false, kind: 'declarations', detail: `more than ${L.maxStyleDecls} declarations` };
    let c = cv; if (n.name === 'canvas') { c = canvasItems.push(0) - 1; }
    if (c >= 0 && n.name !== 'canvas' && ++canvasItems[c]! > L.maxCanvasItems) return { ok: false, kind: 'canvas-items', detail: `more than ${L.maxCanvasItems} canvas items` };
    if (n.children !== undefined) stack.push([n.children, depth + 1, c]);
  }
  return { ok: true, nodes: count, decls };
}
export class RemoteRuntime {
  private listeners = new Set<Listener>(); private gateListeners = new Set<(e: GateEvent) => void>();
  private last: Record<string, unknown> | undefined; private ver = 0; private cseq = 0; private origin: string | undefined;
  private pending = new Map<string, { v: unknown; seq: number }>();
  private snap: GateSnapshot = { locked: true, allowed: {} }; private docEvents = new Set<string>(); private _suspended = false;
  private anim = 0; private animMax = 100;
  readonly resources: ResourceManager; readonly policy: ResourcePolicy = { ...DEFAULT_POLICY, allowExternal: true, allowedHosts: [] };
  readonly renderTrust = 'isolated-shell' as const;
  readonly diagnosticsSeen: { severity: string; message: string; code?: string; hint?: string; line?: number; col?: number }[] = [];
  private queued: Extract<WorkerOut, { t: 'tree' }> | undefined; private commitTimer: ReturnType<typeof setTimeout> | undefined;
  readonly stats = { received: 0, committed: 0, superseded: 0, rejected: 0 };
  private L: Required<RenderLimits>;
  /** Geometry limits the renderer applies (host-configured through GuestConfig.render). */
  get limits() { return { maxCanvasItems: this.L.maxCanvasItems, maxAnimatedShapes: this.L.maxAnimatedShapes }; }
  constructor(private send: (m: WorkerIn) => void, resolvers: Record<string, ResourceResolver>, allowedHosts: string[] = [], limits: RenderLimits = {}, private onLimit: (kind: string, detail: string) => void = () => undefined) {
    this.L = { ...DEFAULT_RENDER_LIMITS, ...limits };
    this.policy.allowedHosts = allowedHosts;
    this.resources = new ResourceManager(this.policy, resolvers, {});
    this.bindGate(); this.resources.setGate(this.gate);
  }
  /** Called with a `tree` message from the Worker. */
  onTree(m: Extract<WorkerOut, { t: 'tree' }>) {
    // Coalescing: if a tree is already waiting, it is superseded (the newest one is a full snapshot). Every received tree is acknowledged exactly once (backpressure).
    this.stats.received++;
    if (this.queued) { this.stats.superseded++; this.send({ t: 'rendered', version: this.queued.version }); }
    this.queued = m;
    this.commitTimer ??= setTimeout(() => { this.commitTimer = undefined; const q = this.queued; this.queued = undefined; if (q) this.commit(q); }, 0);
  }
  private commit(m: Extract<WorkerOut, { t: 'tree' }>) {
    const verdict = checkTree((m.tree as { nodes?: unknown }).nodes, this.L);
    if (!verdict.ok) { this.stats.rejected++; this.onLimit(verdict.kind, verdict.detail); this.send({ t: 'rendered', version: m.version }); return; }   // the last good tree stays on screen
    const invoke = (id: string, args: unknown[]) => { this.send({ t: 'call', id, args: plainArgs(args), trusted: this.trusted, origin: this.origin, cseq: ++this.cseq }); return undefined; };
    const tree = decode(m.tree, invoke) as Record<string, unknown>;
    // bindings: local optimistic value until the Worker has acknowledged the write
    for (const [path, p] of [...this.pending]) if (p.seq <= m.ack) this.pending.delete(path);
    this.patchBindings(tree.nodes as unknown[], invoke);
    this.last = { ...tree, targets: new Set(tree.targets as string[]), version: m.version, stats: { hits: 0, misses: 0 } };
    this.ver = Math.max(this.ver + 1, m.version);   // strictly increasing: optimistic local writes also bump `ver`, so adopting the Worker's number verbatim could repeat it and React would skip the commit (Escape-after-typing bug)
    this.animMax = m.budget.animations;
    const prevLocked = this.snap.locked; this.snap = m.gate; this.docEvents = new Set(m.docEvents); this._suspended = m.suspended;
    if (prevLocked !== this.snap.locked) this.gateListeners.forEach((l) => l({ type: this.snap.locked ? 'lock' : 'unlock' }));
    this.stats.committed++;
    this.listeners.forEach((l) => l());
    setTimeout(() => this.send({ t: 'rendered', version: m.version }), 0);   // after React had its chance to apply the update
  }
  private trusted = false;
  private patchBindings(ns: unknown[], invoke: (id: string, args: unknown[]) => unknown) {
    const walk = (v: unknown, depth = 0) => {
      if (!v || typeof v !== 'object' || depth > 60) return;
      const o = v as Record<string, unknown>;
      if (typeof o.path === 'string' && typeof o.set === 'function' && 'value' in o) {
        const setFn = o.set as (x: unknown) => void, path = o.path;
        const p = this.pending.get(path); if (p) o.value = p.v;
        o.set = (x: unknown) => { setFn(x); this.pending.set(path, { v: x, seq: this.cseq }); if (this.last) this.setLocal(path, x); };
      }
      for (const k of Object.keys(o)) walk(o[k], depth + 1);
    };
    void invoke; ns.forEach((n) => walk(n));
  }
  /** Optimistic local write. Immutable: every object on the way to the binding is cloned, because the renderer memoizes subtrees by node identity (an in-place mutation re-rendered nothing: lost keystrokes and a modal that ignored Escape). */
  private setLocal(path: string, x: unknown) {
    const upd = (v: unknown, d: number): unknown => {
      if (!v || typeof v !== 'object' || d > 60) return v;
      if (Array.isArray(v)) { let out: unknown[] | undefined; v.forEach((c, i) => { const n = upd(c, d + 1); if (n !== c) (out ??= [...v])[i] = n; }); return out ?? v; }
      const o = v as Record<string, unknown>; let out: Record<string, unknown> | undefined;
      if (o.path === path && 'value' in o && typeof o.set === 'function') (out ??= { ...o }).value = x;
      for (const k of Object.keys(o)) { const n = upd(o[k], d + 1); if (n !== o[k]) (out ??= { ...o })[k] = n; }
      return out ?? v;
    };
    if (this.last) this.last = { ...this.last, nodes: upd(this.last.nodes, 0) };
    this.ver++; this.listeners.forEach((l) => l());
  }
  // ---- Runtime surface used by NextMDView / renderers
  render() { return (this.last ?? { nodes: [], theme: {}, sheet: { base: { tokens: { base: {}, light: {}, dark: {} }, styles: {}, variants: {} }, themes: {} }, stylingMode: 'extend', animations: {}, targets: new Set(), diagnostics: [], version: 0, stats: { hits: 0, misses: 0 } }) as never; }
  getVersion() { return this.ver; }
  subscribe = (l: Listener) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  get suspended() { return this._suspended; }
  setSuspended(on: boolean) { this.send({ t: 'suspend', on }); }
  setMounted(on: boolean) { this.send({ t: 'mounted', on }); }
  fireDocEvent(type: string, extra: Record<string, unknown> = {}, origin?: string) { this.send({ t: 'doc-event', type, extra: plainArgs([extra])[0] as Record<string, unknown>, origin }); }
  hasDocEvent(type: string) { return this.docEvents.has(type); }
  withOrigin<T>(o: string, fn: () => T): T { const p = this.origin; this.origin = o; try { return fn(); } finally { this.origin = p; } }
  noteUserEvent(trusted: boolean): boolean { this.trusted = trusted; this.send({ t: 'gesture', trusted }); return trusted; }
  readonly meter = { acquire: (_k: string) => { if (this.anim >= this.animMax) return null; this.anim++; let done = false; return () => { if (!done) { done = true; this.anim--; } }; } };
  readonly gate: Gate = {
    check: (permission) => (this.snap.allowed[permission] && !this.snap.locked ? { effect: 'allow', permission, reason: 'allowed' } : { effect: 'deny', permission, reason: this.snap.locked ? 'locked' : 'denied' }) as never,
    can: (permission) => !!this.snap.allowed[permission] && !this.snap.locked,
    get locked() { return (this as unknown as { snap?: GateSnapshot }).snap?.locked ?? true; },
    subscribe: (l) => { this.gateListeners.add(l); return () => { this.gateListeners.delete(l); }; },
  } as Gate;
  /** Wire the live `locked` getter to this instance (object literal getters cannot see `this` of the class). */
  bindGate() { Object.defineProperty(this.gate, 'locked', { get: () => this.snap.locked }); return this; }
}
