/**
 * Event dispatch policy (host-controlled, never settable by the document). All component events — pointer, keyboard, form, gestures,
 * lifecycle, visibility, media, temporal — run through `Dispatcher.dispatch`, which enforces:
 *  - per-handler and per-document rate limits (fixed windows, O(1) memory per handler);
 *  - coalescing of high-frequency events (the latest one wins, one trailing run per interval);
 *  - reentrancy control (a handler cannot start itself), depth limit (handlers started from handlers), events-per-transaction limit;
 *  - a circuit breaker for handlers that keep failing.
 * Blocked events are dropped, never queued for later: unlocking or granting a permission does not replay them.
 */
export interface DispatchLimits {
  /** Runs per second of one handler. */
  maxPerSecond: number;
  /** Runs per second of all handlers of the document. */
  maxPerSecondDoc: number;
  /** Minimum interval between runs of a high-frequency event handler (ms). */
  coalesceMs: number;
  /** Nested dispatches (a handler whose effects start other handlers). */
  maxDepth: number;
  /** Dispatches within one synchronous task. */
  maxPerTransaction: number;
  /** Failures within `breakerWindowMs` that disable a handler for `breakerCooldownMs`. */
  breakerErrors: number; breakerWindowMs: number; breakerCooldownMs: number;
}
export const DEFAULT_DISPATCH: DispatchLimits = { maxPerSecond: 90, maxPerSecondDoc: 240, coalesceMs: 33, maxDepth: 4, maxPerTransaction: 100, breakerErrors: 8, breakerWindowMs: 2000, breakerCooldownMs: 5000 };

export type RunStatus = 'ok' | 'error' | 'blocked';
export type DispatchResult = 'ran' | 'coalesced' | 'dropped-rate' | 'dropped-doc-rate' | 'dropped-reentrant' | 'dropped-depth' | 'dropped-transaction' | 'tripped';
interface H { ws: number; n: number; last: number; errs: number; errWs: number; tripUntil: number; timer?: () => void; pending?: () => RunStatus }

export class Dispatcher {
  readonly stats = { ran: 0, coalesced: 0, dropped: 0, tripped: 0 };
  private hs = new Map<string, H>();
  private running = new Set<string>();
  private depth = 0;
  private txn = 0;
  private txnArmed = false;
  private docWs = 0; private docN = 0;
  private dead = false;
  readonly limits: DispatchLimits;
  constructor(limits: Partial<DispatchLimits> = {}, private now: () => number = () => Date.now(), private schedule: (ms: number, fn: () => void) => () => void = (ms, fn) => { const t = setTimeout(fn, ms); return () => clearTimeout(t); }, private onNote: (code: string, msg: string) => void = () => undefined) {
    this.limits = { ...DEFAULT_DISPATCH, ...limits };
  }
  private h(key: string): H { let h = this.hs.get(key); if (!h) { h = { ws: 0, n: 0, last: -Infinity, errs: 0, errWs: 0, tripUntil: 0 }; this.hs.set(key, h); if (this.hs.size > 4000) this.prune(); } return h; }
  private prune() { const t = this.now(); for (const [k, h] of this.hs) if (!h.timer && t - h.last > 10_000 && !this.running.has(k)) this.hs.delete(k); }
  private drop(r: DispatchResult): DispatchResult { this.stats.dropped++; return r; }

  dispatch(key: string, high: boolean, run: () => RunStatus): DispatchResult {
    if (this.dead) return 'dropped-doc-rate';
    const L = this.limits, t = this.now();
    const h = this.h(key);
    if (h.tripUntil > t) { this.stats.tripped++; return 'tripped'; }
    if (this.running.has(key)) return this.drop('dropped-reentrant');
    if (this.depth >= L.maxDepth) return this.drop('dropped-depth');
    if (!this.txnArmed) { this.txnArmed = true; queueMicrotask(() => { this.txn = 0; this.txnArmed = false; }); }
    if (++this.txn > L.maxPerTransaction) return this.drop('dropped-transaction');
    if (high && t - h.last < L.coalesceMs) {
      h.pending = run;                                         // the latest event wins
      if (!h.timer) h.timer = this.schedule(Math.max(1, L.coalesceMs - (t - h.last)), () => { h.timer = undefined; const p = h.pending; h.pending = undefined; if (p && !this.dead) this.exec(key, h, p); });
      this.stats.coalesced++;
      return 'coalesced';
    }
    if (t - this.docWs >= 1000) { this.docWs = t; this.docN = 0; }
    if (++this.docN > L.maxPerSecondDoc) { this.onNote('events-throttled', 'Too many events per second for this document; extra events were dropped'); return this.drop('dropped-doc-rate'); }
    if (t - h.ws >= 1000) { h.ws = t; h.n = 0; }
    if (++h.n > L.maxPerSecond && !high) return this.drop('dropped-rate');
    this.exec(key, h, run);
    return 'ran';
  }
  private exec(key: string, h: H, run: () => RunStatus) {
    const t = this.now();
    h.last = t;
    this.running.add(key); this.depth++;
    let st: RunStatus = 'error';
    try { st = run(); } finally { this.running.delete(key); this.depth--; }
    this.stats.ran++;
    if (st === 'error') {
      const L = this.limits;
      if (t - h.errWs > L.breakerWindowMs) { h.errWs = t; h.errs = 0; }
      if (++h.errs >= L.breakerErrors) { h.tripUntil = t + L.breakerCooldownMs; h.errs = 0; this.onNote('handler-disabled', `A handler kept failing and was disabled for ${L.breakerCooldownMs / 1000}s`); }
    }
  }
  /** Cancels trailing coalesced runs and refuses everything from now on (document destroyed). */
  destroy() { this.dead = true; for (const h of this.hs.values()) { h.timer?.(); h.timer = undefined; h.pending = undefined; } this.hs.clear(); }
  /** Cancels trailing coalesced runs (revocation / lock / suspend): pending coalesced events are dropped, not replayed. */
  cancelPending() { for (const h of this.hs.values()) { h.timer?.(); h.timer = undefined; h.pending = undefined; } }
}
