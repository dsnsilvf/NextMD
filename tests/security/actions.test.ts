import { describe, expect, it } from 'vitest';
import { createNextMD, type HostEvent } from '@nextmd/host';

const SRC = '@state r = idle()\n@state n = 1\n@button("go", click=emit("order.create", { qty: n, note: "x" }, "r"))\n@button("evil", click=emit("admin.deleteAll", {}, "r"))';
const click = (inst: any, label: string) => {
  const find = (ns: any[]): any => { for (const n of ns) { if (n.name === 'button' && n.props.text === label) return n; const r = find(n.children ?? []); if (r) return r; } };
  find(inst.runtime.render().nodes).props.click();
};
const mk = (extra: any = {}, src = SRC) => { const events: HostEvent[] = []; const inst = createNextMD({ legacyUnrestricted: true }).create({ source: src, onEvent: (e) => events.push(e), ...extra }); return { inst, events }; };
const r = (inst: any) => inst.runtime.snapshot().state.r;

describe('external actions: host-controlled permissions', () => {
  it('without a policy every name is allowed (back-compat); with a list only listed names reach the host', () => {
    const open = mk(); click(open.inst, 'evil'); expect(open.events).toHaveLength(1);   // explicit legacyUnrestricted host
    const secure = createNextMD().create({ source: SRC, onEvent: () => { throw new Error('must not be reached'); } }); click(secure, 'evil');   // 2.6: unconfigured host is NOT unrestricted
    const { inst, events } = mk({ events: ['order.create'] });
    click(inst, 'evil');
    expect(events).toHaveLength(0);
    expect(r(inst)).toEqual({ status: 'error', error: 'event-not-allowed' });          // not stuck in pending
    click(inst, 'go'); expect(events).toHaveLength(1);
  });
  it('typed schemas reject wrong types, missing and unexpected fields, and oversize payloads', () => {
    const policy = { 'order.create': { fields: { qty: 'number' as const }, required: ['qty'], maxBytes: 50 } };
    const a = mk({ events: policy }); click(a.inst, 'go');
    expect(r(a.inst)).toEqual({ status: 'error', error: 'payload-invalid' });             // `note` is not declared (closed schema)
    const b = mk({ events: { 'order.create': { fields: { qty: 'number', note: 'string' } } } }); click(b.inst, 'go'); expect(b.events).toHaveLength(1);
    const c = mk({ events: { 'order.create': { fields: { qty: 'string', note: 'string' } } } }); click(c.inst, 'go'); expect(c.events).toHaveLength(0);
    const d = mk({ events: { 'order.create': { maxBytes: 5 } } }); click(d.inst, 'go'); expect(r(d.inst)).toEqual({ status: 'error', error: 'payload-rejected' });
  });
  it('rate limiting answers with an error instead of leaving the document pending forever', () => {
    const { inst, events } = mk({ maxEventsPerSecond: 1 }, '@state r = idle()\n@button("go", click=emit("a", 1, "r", { policy: "parallel" }))');
    click(inst, 'go'); click(inst, 'go');
    expect(events).toHaveLength(1);
    expect(inst.runtime.pendingRequests).toBe(1);                                        // only the accepted one is pending
  });
  it('a suspended document starts no external action; resuming restores the ability', () => {
    const { inst, events } = mk();
    inst.suspend(); expect(inst.lifecycle).toBe('suspended');
    click(inst, 'go'); expect(events).toHaveLength(0);
    inst.resume(); click(inst, 'go'); expect(events).toHaveLength(1);
  });
  it('late, duplicate and cross-document answers are discarded', () => {
    const a = mk(), b = mk();
    click(a.inst, 'go'); click(b.inst, 'go');
    const idA = a.events[0]!.requestId;
    expect(b.inst.respond(idA + '9', { data: 1 })).toBe(false);                          // unknown id
    expect(a.inst.respond(idA, { data: 1 })).toBe(true);
    expect(a.inst.respond(idA, { data: 2 })).toBe(false);                                // duplicate
    expect(r(a.inst)).toEqual({ status: 'success', data: 1 });
    expect(r(b.inst)).toEqual({ status: 'pending' });                                    // b untouched
    b.inst.destroy(); expect(b.inst.respond(b.events[0]!.requestId, { data: 1 })).toBe(false);
  });
  it('the queue is bounded and events are never produced while compiling, parsing or streaming', () => {
    const { inst, events } = mk({}, '@state r = idle()\n@button("go", click=emit("q", 1, "r", { policy: "queue" }))');
    for (let i = 0; i < 100; i++) click(inst, 'go');
    expect(events).toHaveLength(1);
    const q = (inst.runtime as any).queues.get('r');
    expect(q.length).toBeLessThanOrEqual(20);
    const s = mk({}, '');
    const st = s.inst.createStream(); st.write('@state r = idle()\n@button("go", click=emit("q", 1, "r"))\n');
    click(s.inst, 'go'); expect(s.events).toHaveLength(0);
  });
  it('a document cannot widen its own permissions through modules, patches or state', () => {
    const { inst, events } = mk({ events: ['order.create'], capabilities: 'interactive' },
      '@module m {\n  @component Evil() {\n    @button("evil", click=emit("admin.deleteAll", {}))\n  }\n}\n@main {\n  @render m\n}');
    // events enabled but "admin.deleteAll" is not allowed
    const res = inst.applyPatch('@patch {\n  @insert(into="root") {\n    @button("evil2", click=emit("admin.deleteAll", {}), id="e")\n  }\n}');
    void res;
    for (const l of ['evil', 'evil2']) { try { click(inst, l); } catch { /* absent */ } }
    expect(events.filter((e) => e.name === 'admin.deleteAll')).toHaveLength(0);
  });
  it('a basic-profile document cannot emit at all, whatever the markup says', () => {
    const { inst, events } = mk({ capabilities: 'basic' });
    const btn = (function f(ns: any[]): any { for (const n of ns) { if (n.props?.text === 'go') return n; const r = f(n.children ?? []); if (r) return r; } })(inst.runtime.render().nodes);
    btn?.props.click?.(); expect(events).toHaveLength(0);
  });
});
