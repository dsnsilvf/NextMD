/** Shell-side stand-in for `Runtime`: mirrors the Worker's resolved tree and forwards every interaction as data. Implements exactly the surface NextMDView uses. */
import { decode, plainArgs, type GateSnapshot, type WorkerIn, type WorkerOut } from './bridge';
import { ResourceManager, type ResourceResolver } from '@nextmd/runtime';
import { DEFAULT_POLICY, type Gate, type GateEvent, type ResourcePolicy } from '@nextmd/core';

type Listener = () => void;
export class RemoteRuntime {
  private listeners = new Set<Listener>(); private gateListeners = new Set<(e: GateEvent) => void>();
  private last: Record<string, unknown> | undefined; private ver = 0; private cseq = 0; private origin: string | undefined;
  private pending = new Map<string, { v: unknown; seq: number }>();
  private snap: GateSnapshot = { locked: true, allowed: {} }; private docEvents = new Set<string>(); private _suspended = false;
  private anim = 0; private animMax = 100;
  readonly resources: ResourceManager; readonly policy: ResourcePolicy = { ...DEFAULT_POLICY, allowExternal: true, allowedHosts: [] };
  readonly renderTrust = 'isolated-shell' as const;
  readonly diagnosticsSeen: { severity: string; message: string }[] = [];
  constructor(private send: (m: WorkerIn) => void, resolvers: Record<string, ResourceResolver>, allowedHosts: string[] = []) {
    this.policy.allowedHosts = allowedHosts;
    this.resources = new ResourceManager(this.policy, resolvers, {});
    this.bindGate(); this.resources.setGate(this.gate);
  }
  /** Called with a `tree` message from the Worker. */
  onTree(m: Extract<WorkerOut, { t: 'tree' }>) {
    const invoke = (id: string, args: unknown[]) => { this.send({ t: 'call', id, args: plainArgs(args), trusted: this.trusted, origin: this.origin, cseq: ++this.cseq }); return undefined; };
    const tree = decode(m.tree, invoke) as Record<string, unknown>;
    // bindings: local optimistic value until the Worker has acknowledged the write
    for (const [path, p] of [...this.pending]) if (p.seq <= m.ack) this.pending.delete(path);
    this.patchBindings(tree.nodes as unknown[], invoke);
    this.last = { ...tree, targets: new Set(tree.targets as string[]), version: m.version, stats: { hits: 0, misses: 0 } };
    this.ver = m.version; this.animMax = m.budget.animations;
    const prevLocked = this.snap.locked; this.snap = m.gate; this.docEvents = new Set(m.docEvents); this._suspended = m.suspended;
    if (prevLocked !== this.snap.locked) this.gateListeners.forEach((l) => l({ type: this.snap.locked ? 'lock' : 'unlock' }));
    this.listeners.forEach((l) => l());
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
  private setLocal(path: string, x: unknown) {
    const walk = (v: unknown, d = 0) => { if (!v || typeof v !== 'object' || d > 60) return; const o = v as Record<string, unknown>; if (o.path === path && 'value' in o && typeof o.set === 'function') o.value = x; for (const k of Object.keys(o)) walk(o[k], d + 1); };
    walk(this.last?.nodes); this.ver++; this.listeners.forEach((l) => l());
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
