/**
 * Phase 3.0 preparation: identities, scopes and versioned envelopes. CONTRACTS ONLY — nothing here synchronizes, persists or shares state.
 * Every scope other than `local` is unavailable in 2.6: `declareScope` reports it as such, and no runtime path accepts it.
 */
export const CONTRACT_VERSION = 1;
export type StateScope = 'local' | 'session' | 'personal' | 'shared';
export const AVAILABLE_SCOPES: readonly StateScope[] = ['local'];
export interface ScopeStatus { scope: StateScope; available: boolean; authority: 'document-instance' | 'host' | 'server'; note: string }
export const SCOPE_INFO: Record<StateScope, ScopeStatus> = {
  local: { scope: 'local', available: true, authority: 'document-instance', note: 'in-memory state of one instance' },
  session: { scope: 'session', available: false, authority: 'host', note: 'reserved: host-owned, survives re-mount within a session (Phase 3.0)' },
  personal: { scope: 'personal', available: false, authority: 'host', note: 'reserved: per-user persistence, host-authorized (Phase 3.0)' },
  shared: { scope: 'shared', available: false, authority: 'server', note: 'reserved: multi-user state, server-authoritative (Phase 3.0)' },
};
/** Stable identities. Instance ids are per mount; document ids are chosen by the host; node/state ids derive from the document's own `id=`/name. */
export interface DocumentRef { documentId: string; runtimeId: string; instanceId: string; revision: number }
export const stateId = (documentId: string, name: string): string => `${documentId}#state:${name}`;
export const nodeId = (documentId: string, id: string): string => `${documentId}#node:${id}`;
export const eventId = (instanceId: string, requestId: string): string => `${instanceId}#event:${requestId}`;
export function parseStateId(s: string): { documentId: string; name: string } | undefined { const m = /^(.+)#state:([A-Za-z_][\w]*)$/.exec(s); return m ? { documentId: m[1]!, name: m[2]! } : undefined; }

export interface Envelope<K extends string, P> { contract: typeof CONTRACT_VERSION; kind: K; ref: DocumentRef; seq: number; payload: P; capability?: { name: string; scope: string } }
export type SnapshotMessage = Envelope<'snapshot', { state: Record<string, { value: unknown; scope: StateScope }> }>;
export type PatchMessage = Envelope<'patch', { baseRevision: number; text: string }>;
export type EventMessage = Envelope<'event', { name: string; requestId: string; data: unknown }>;
export type CapabilityRequestMessage = Envelope<'capability-request', { name: string; scope: string; params: unknown }>;

/** Rejects anything that is not a well-formed v1 envelope with an AVAILABLE scope. A snapshot claiming `shared` state is refused until Phase 3.0 exists. */
export function validateEnvelope(m: unknown): { ok: true } | { ok: false; reason: string } {
  if (!m || typeof m !== 'object') return { ok: false, reason: 'not an object' };
  const o = m as Record<string, unknown>, ref = o.ref as Record<string, unknown> | undefined;
  if (o.contract !== CONTRACT_VERSION) return { ok: false, reason: 'contract version' };
  if (!['snapshot', 'patch', 'event', 'capability-request'].includes(o.kind as string)) return { ok: false, reason: 'kind' };
  if (!ref || ['documentId', 'runtimeId', 'instanceId'].some((k) => typeof ref[k] !== 'string' || !(ref[k] as string))) return { ok: false, reason: 'ref' };
  if (!Number.isInteger(ref.revision) || (ref.revision as number) < 0 || !Number.isInteger(o.seq) || (o.seq as number) < 0) return { ok: false, reason: 'revision/seq' };
  if (o.kind === 'snapshot') {
    const st = (o.payload as { state?: Record<string, { scope?: string }> } | undefined)?.state;
    if (!st || typeof st !== 'object') return { ok: false, reason: 'state' };
    for (const [k, v] of Object.entries(st)) { const sc = (v as { scope?: StateScope }).scope; if (!sc || !AVAILABLE_SCOPES.includes(sc)) return { ok: false, reason: `state "${k}" has unavailable scope ${String(sc)}` }; }
  }
  return { ok: true };
}
