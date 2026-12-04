import { beforeEach, describe, expect, it } from 'vitest';
import { createHost, validateEnvelope, stateId, parseStateId, nodeId, SCOPE_INFO, AVAILABLE_SCOPES } from '@nextmd/host';

describe('Phase 3.0 contracts (contracts only: nothing syncs or persists)', () => {
  const mk = () => createHost({ legacyUnrestricted: true }).create({ source: '@state n = 3\n@state name = "x"\n@card(id=c) {\n  @button("go", id=b, click=n = n + 1)\n}', id: 'doc-1' });
  let inst = mk(); beforeEach(() => { inst = mk(); });
  it('snapshots are versioned envelopes; every state is local and the envelope validates', () => {
    const s = inst.snapshot();
    expect(s.contract).toBe(1); expect(s.ref.documentId).toBe('doc-1'); expect(s.payload.state.n).toEqual({ value: 3, scope: 'local' });
    expect(validateEnvelope(s)).toEqual({ ok: true });
  });
  it('revision tracks the DOCUMENT revision (source updates), while state writes change snapshot content only', () => {
    const r0 = inst.snapshot().ref.revision;
    (inst.runtime.render().nodes.flatMap((n: any) => n.children ?? [n]).find((n: any) => n.id === 'b') as any).props.click();
    const s1 = inst.snapshot(); expect(s1.payload.state.n!.value).toBe(4); expect(s1.ref.revision).toBe(r0);
    inst.update('@state n = 3\n@card(id=c) {\n  changed\n}'); expect(inst.snapshot().ref.revision).toBeGreaterThan(r0);
  });
  it('stable ids round-trip and cover nodes and state', () => {
    const ids = inst.identities();
    expect(ids.states.n).toBe(stateId('doc-1', 'n')); expect(parseStateId(ids.states.n!)).toEqual({ documentId: 'doc-1', name: 'n' });
    expect(ids.nodes.b).toBe(nodeId('doc-1', 'b'));
  });
  it('non-local scopes are declared unavailable and any envelope claiming them is refused', () => {
    expect(AVAILABLE_SCOPES).toEqual(['local']);
    for (const sc of ['session', 'personal', 'shared'] as const) expect(SCOPE_INFO[sc].available).toBe(false);
    const forged = { ...inst.snapshot(), payload: { state: { n: { value: 1, scope: 'shared' } } } };
    expect(validateEnvelope(forged).ok).toBe(false);
    expect(SCOPE_INFO.shared.authority).toBe('server');
  });
  it.each([[null], [{}], [{ contract: 2 }], [{ contract: 1, kind: 'x' }], [{ contract: 1, kind: 'event', ref: { documentId: '', runtimeId: 'r', instanceId: 'i', revision: 0 }, seq: 0 }], [{ contract: 1, kind: 'event', ref: { documentId: 'd', runtimeId: 'r', instanceId: 'i', revision: -1 }, seq: 0 }]])('rejects malformed envelope %#', (m) => { expect(validateEnvelope(m).ok).toBe(false); });
});
