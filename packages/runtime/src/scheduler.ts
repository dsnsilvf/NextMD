/**
 * Shared time authority of a host. Documents never call `setTimeout` / `setInterval` / `requestAnimationFrame` themselves: everything that
 * depends on time (`@timer`, animation bookkeeping, action timeouts) is registered here, so the host controls how often anything runs,
 * how much time it may take, and what happens when a document is suspended, locked, revoked or destroyed.
 *
 * Guarantees: one wake-up for all documents; no catch-up (a late timer fires once with a capped delta, lost ticks are never replayed);
 * per-pass time budget with round-robin fairness between documents; nothing runs for a suspended owner; `dropOwner` cancels everything.
 */
export interface Driver { now(): number; schedule(ms: number, cb: () => void): () => void }
export const realDriver: Driver = {
  now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  schedule: (ms, cb) => { const t = setTimeout(cb, ms); return () => clearTimeout(t); },
};

// ------------------------------------------------------------------------------------------------ governor
export interface GlobalLimits {
  /** Documents registered with the governor (soft: reported, new ones are flagged `over`). */
  documents: number;
  /** Timers running at the same time, all documents together. */
  timers: number;
  /** Animations running at the same time, all documents together. */
  animations: number;
}
export interface DocLimits {
  timers: number;
  animations: number;
  /** Notifications to views per second (state is always applied; rendering is coalesced beyond this). */
  updatesPerSecond: number;
  /** Burst allowed before coalescing starts. */
  updateBurst: number;
}
export const DEFAULT_GLOBAL_LIMITS: GlobalLimits = { documents: 2000, timers: 100, animations: 200 };
export const DEFAULT_DOC_LIMITS: DocLimits = { timers: 8, animations: 24, updatesPerSecond: 240, updateBurst: 400 };
export type Metered = 'timers' | 'animations';
export interface Lease { release(): void }
export interface Usage { timers: number; animations: number; updates: number; coalescedUpdates: number; refused: number }

/** Host-wide resource governor: limits are the host's; documents only ever ask. Not process isolation: cooperative accounting. */
export class Governor {
  readonly limits: GlobalLimits;
  readonly docDefaults: DocLimits;
  private docs = new Set<DocMeter>();
  private used: Record<Metered, number> = { timers: 0, animations: 0 };
  constructor(limits: Partial<GlobalLimits> = {}, docDefaults: Partial<DocLimits> = {}, private clock: () => number = realDriver.now) {
    this.limits = { ...DEFAULT_GLOBAL_LIMITS, ...limits };
    this.docDefaults = { ...DEFAULT_DOC_LIMITS, ...docDefaults };
  }
  register(id: string, limits: Partial<DocLimits> = {}): DocMeter { const m = new DocMeter(this, id, { ...this.docDefaults, ...limits }, this.clock); this.docs.add(m); return m; }
  /** @internal */ _take(kind: Metered): boolean { if (this.used[kind] >= this.limits[kind]) return false; this.used[kind]++; return true; }
  /** @internal */ _give(kind: Metered) { this.used[kind] = Math.max(0, this.used[kind] - 1); }
  /** @internal */ _drop(m: DocMeter) { this.docs.delete(m); }
  get over(): boolean { return this.docs.size > this.limits.documents; }
  snapshot() {
    const per = [...this.docs].map((d) => ({ id: d.id, ...d.usage() }));
    return { documents: this.docs.size, global: { ...this.used }, limits: { ...this.limits }, perDocument: per };
  }
}
export class DocMeter {
  private used: Record<Metered, number> = { timers: 0, animations: 0 };
  private tokens: number; private stamp: number;
  private u = { updates: 0, coalescedUpdates: 0, refused: 0 };
  private disposed = false;
  constructor(private g: Governor | null, readonly id: string, readonly limits: DocLimits, private clock: () => number) { this.tokens = limits.updateBurst; this.stamp = clock(); }
  /** Starts counting one timer/animation. `null` = refused (document or global limit): the caller must not start it. */
  acquire(kind: Metered): Lease | null {
    if (this.disposed || this.used[kind] >= this.limits[kind] || (this.g && !this.g._take(kind))) { this.u.refused++; return null; }
    this.used[kind]++;
    let done = false;
    return { release: () => { if (done) return; done = true; this.used[kind]--; this.g?._give(kind); } };
  }
  /** Token bucket for view notifications: `false` = apply the state but coalesce the notification. */
  consumeUpdate(): boolean {
    const t = this.clock();
    this.tokens = Math.min(this.limits.updateBurst, this.tokens + ((t - this.stamp) / 1000) * this.limits.updatesPerSecond); this.stamp = t;
    if (this.tokens >= 1) { this.tokens--; this.u.updates++; return true; }
    this.u.coalescedUpdates++; return false;
  }
  usage(): Usage { return { ...this.used, ...this.u }; }
  dispose() { this.disposed = true; this.g?._drop(this); }
}

// ------------------------------------------------------------------------------------------------ scheduler
export interface Owner {
  readonly id: string;
  /** Called before every run: a suspended owner never runs. */
  suspended(): boolean;
}
export interface TaskHandle { cancel(): void; readonly active: boolean }
export interface SchedulerOptions {
  driver?: Driver;
  /** Fastest allowed interval (ms). Default 16 (≈ 60 fps). */
  minIntervalMs?: number;
  /** A delta larger than this (seconds) is capped: no catch-up after stalls/suspension. Default 0.25. */
  maxDeltaSec?: number;
  /** Handler time allowed per pass before the rest is deferred (ms). Default 10. */
  budgetMs?: number;
}
interface Task { id: number; owner: Owner; every: boolean; ms: number; next: number; last: number; started: number; run: (deltaSec: number, timeMs: number) => void; lease?: Lease; internal: boolean; dead: boolean; fails: number }

export class Scheduler {
  readonly stats = { fired: 0, deferred: 0, failed: 0, passes: 0, cancelled: 0 };
  private tasks = new Set<Task>();
  private seq = 0;
  private cancelWake: (() => void) | null = null;
  private wakeAt = Infinity;
  private served = new Map<string, number>();
  private inPass = false;
  private readonly driver: Driver;
  readonly minIntervalMs: number; readonly maxDeltaSec: number; readonly budgetMs: number;
  constructor(o: SchedulerOptions = {}) {
    this.driver = o.driver ?? realDriver;
    this.minIntervalMs = o.minIntervalMs ?? 16; this.maxDeltaSec = o.maxDeltaSec ?? 0.25; this.budgetMs = o.budgetMs ?? 10;
  }
  get now(): number { return this.driver.now(); }
  get size(): number { return this.tasks.size; }

  /** Repeats `run(deltaSec, elapsedMs)` every `ms` (≥ minInterval) while the owner is not suspended. `lease` ties it to a governor budget. */
  every(owner: Owner, ms: number, run: Task['run'], o: { lease?: Lease; internal?: boolean } = {}): TaskHandle { return this.add(owner, true, Math.max(this.minIntervalMs, ms), run, o); }
  /** Runs once after `ms`. Internal tasks (action timeouts) keep running while the owner is suspended. */
  after(owner: Owner, ms: number, run: Task['run'], o: { lease?: Lease; internal?: boolean } = {}): TaskHandle { return this.add(owner, false, Math.max(0, ms), run, o); }

  private add(owner: Owner, every: boolean, ms: number, run: Task['run'], o: { lease?: Lease; internal?: boolean }): TaskHandle {
    const t = this.now;
    const task: Task = { id: ++this.seq, owner, every, ms, next: t + ms, last: t, started: t, run, lease: o.lease, internal: !!o.internal, dead: false, fails: 0 };
    this.tasks.add(task);
    this.arm();
    return { cancel: () => this.kill(task), get active() { return !task.dead; } };
  }
  private kill(t: Task) { if (t.dead) return; t.dead = true; this.stats.cancelled++; t.lease?.release(); this.tasks.delete(t); this.arm(); }
  /** Cancels everything an owner registered (destroy / revoke). */
  dropOwner(owner: Owner) { for (const t of [...this.tasks]) if (t.owner === owner) this.kill(t); this.served.delete(owner.id); }
  /** After a suspension nothing is replayed: timers restart their interval from now. */
  resumeOwner(owner: Owner) { const t = this.now; for (const k of this.tasks) if (k.owner === owner && !k.internal) { k.last = t; k.next = t + k.ms; } this.arm(); }
  suspendOwner(_owner: Owner) { this.arm(); }

  private arm() {
    if (this.inPass) return;
    let next = Infinity;
    for (const t of this.tasks) if (t.internal || !t.owner.suspended()) next = Math.min(next, t.next);
    if (next === Infinity) { this.cancelWake?.(); this.cancelWake = null; this.wakeAt = Infinity; return; }
    if (this.cancelWake && this.wakeAt <= next + 1) return;       // an earlier (or equal) wake-up is already scheduled
    this.cancelWake?.();
    this.wakeAt = next;
    this.cancelWake = this.driver.schedule(Math.max(0, next - this.now), () => { this.cancelWake = null; this.wakeAt = Infinity; this.pass(); });
  }

  /** One wake-up: runs what is due, round-robin between documents, within the time budget; the rest waits for the next pass. */
  private pass() {
    this.stats.passes++;
    this.inPass = true;
    const start = this.now;
    try {
      const due = [...this.tasks].filter((t) => !t.dead && t.next <= start && (t.internal || !t.owner.suspended()));
      due.sort((a, b) => (this.served.get(a.owner.id) ?? 0) - (this.served.get(b.owner.id) ?? 0) || a.next - b.next);
      let ran = 0;
      for (const t of due) {
        if (t.dead) continue;
        if (ran > 0 && this.now - start > this.budgetMs) { this.stats.deferred++; continue; }       // fairness: next pass picks up where this one stopped
        const now = this.now;
        const delta = Math.min((now - t.last) / 1000, this.maxDeltaSec);
        t.last = now;
        if (t.every) t.next = now + t.ms; else this.kill(t);   // no catch-up: the next run is a full interval from now
        this.served.set(t.owner.id, ++this.seq);
        ran++;
        try { t.run(delta, now - t.started); this.stats.fired++; t.fails = 0; } catch { this.stats.failed++; if (++t.fails >= 5) this.kill(t); }
      }
    } finally { this.inPass = false; this.arm(); }
  }
  /** Test/host hook: run a pass now (e.g. a manual driver advanced the clock). */
  flush() { this.cancelWake?.(); this.cancelWake = null; this.wakeAt = Infinity; this.pass(); }
}
