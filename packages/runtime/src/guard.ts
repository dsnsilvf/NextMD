import type { Decision, Gate, Origin, PermissionId, Scope as PScope, Span } from '@nextmd/core';
import type { Host } from './evaluate';
import type { Store } from './store';

/** Thrown inside an action when the authorization gate refuses an operation. Caught by the resolver: it is a block, not a document error. */
export class PermissionDenied extends Error {
  constructor(readonly decision: Decision, readonly span: Span | undefined, readonly detail?: string) { super(`${decision.permission} denied (${decision.reason})`); }
}

/**
 * The only `Host` the interpreter ever sees. Reads go straight to the store; every write and every outward emission passes through the
 * authorization gate first, with the origin of the action that is running (gesture / lifecycle / scheduler / …).
 * Decisions are memoized for the duration of one action: an action is synchronous, so nothing can be revoked half-way through it.
 */
export class GuardedHost implements Host {
  private memo: Map<string, Decision> | null = null;
  private depth = 0;
  constructor(private store: Store, private gate: Gate, private origin: () => Origin) {}

  /** Runs one action. Nested calls share the outermost memo. */
  scope<T>(fn: () => T): T {
    if (this.depth++ === 0) this.memo = new Map();
    try { return fn(); } finally { if (--this.depth === 0) this.memo = null; }
  }
  permit(p: PermissionId, scope?: PScope, span?: Span): Decision {
    const key = this.memo ? `${p}|${scope?.event ?? ''}|${scope?.resource ?? ''}` : '';
    let d = this.memo?.get(key);
    if (!d) { d = this.gate.check(p, scope, this.origin()); this.memo?.set(key, d); }
    if (d.effect !== 'allow') throw new PermissionDenied(d, span, scope?.event ?? scope?.resource);
    return d;
  }

  lookupVar(name: string) { return this.store.lookupVar(name); }
  hasState(name: string) { return this.store.hasState(name); }
  assign(root: string, path: (string | number)[], value: unknown, span: Span): void {
    this.permit('state.write', undefined, span);
    this.store.assign(root, path, value);
  }
  emit(name: string, payload: unknown, into: string | null, span: Span, opts?: Parameters<Host['emit']>[4]): void {
    this.permit('events.external', { event: name }, span);
    this.store.emit(name, payload, into, span, opts);
  }
}
