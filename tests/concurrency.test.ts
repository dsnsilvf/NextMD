import { describe, expect, it, vi } from 'vitest';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime, type EmitEvent } from '@nextmd/runtime';

const reg = createDefaultRegistry();
function setup(src: string, extra: Record<string, unknown> = {}) {
  const events: EmitEvent[] = []; const cancels: [string, string][] = [];
  const c = compile(src, reg);
  const rt = createRuntime(c.document, reg, { onEmit: (e) => events.push(e), onCancel: (id, why) => cancels.push([id, why]), ...extra });
  const btn = (i = 0) => { const out: any[] = []; const w = (ns: any[]) => ns.forEach((n) => { if (n.name === 'button') out.push(n); w(n.children ?? []); }); w(rt.render().nodes); return out[i]; };
  return { rt, events, cancels, btn, c };
}
const SRC = (opts = '') => `@state r = idle()\n@button("go", click=emit("save", { a: 1 }, "r"${opts}))\n@button("other", click=emit("save", { a: 2 }, "r"${opts}))`;

describe('external action concurrency', () => {
  it('idle() gives an explicit idle state and busy() detects pending', () => {
    const { rt, btn } = setup(SRC());
    expect(rt.snapshot().state.r).toEqual({ status: 'idle' });
    btn().props.click();
    expect(rt.snapshot().state.r).toEqual({ status: 'pending' });
  });
  it('drop (default for a state target): duplicate clicks and other components are ignored while pending', () => {
    const { rt, events, btn } = setup(SRC());
    btn().props.click(); btn().props.click(); btn(1).props.click();
    expect(events).toHaveLength(1);
    expect(rt.render().diagnostics.some((d) => d.code === 'event-dropped')).toBe(true);
    rt.respond(events[0]!.requestId, { data: 1 });
    btn().props.click();
    expect(events).toHaveLength(2);
  });
  it('replace: previous request is abandoned and its late answer discarded', () => {
    const { rt, events, cancels, btn } = setup(SRC(', { policy: "replace" }'));
    btn().props.click(); btn(1).props.click();
    expect(events).toHaveLength(2);
    expect(cancels).toEqual([[events[0]!.requestId, 'replaced']]);
    expect(rt.respond(events[0]!.requestId, { data: 'old' })).toBe(false);
    expect(rt.snapshot().state.r).toEqual({ status: 'pending' });
    expect(rt.respond(events[1]!.requestId, { data: 'new' })).toBe(true);
    expect(rt.snapshot().state.r).toEqual({ status: 'success', data: 'new' });
  });
  it('parallel: every click is dispatched; independent requests', () => {
    const { events, btn } = setup(SRC(', { policy: "parallel" }'));
    btn().props.click(); btn().props.click();
    expect(events).toHaveLength(2);
    expect(new Set(events.map((e) => e.requestId)).size).toBe(2);
  });
  it('queue: runs one after another, in order', () => {
    const { rt, events, btn } = setup(SRC(', { policy: "queue" }'));
    btn().props.click(); btn(1).props.click(); btn().props.click();
    expect(events).toHaveLength(1);
    rt.respond(events[0]!.requestId, { data: 1 });
    expect(events).toHaveLength(2); expect((events[1]!.payload as any).a).toBe(2);
    rt.respond(events[1]!.requestId, { data: 2 });
    expect(events).toHaveLength(3);
  });
  it('actions without a target default to parallel', () => {
    const { events, btn } = setup('@button("x", click=emit("ping", 1))');
    btn().props.click(); btn().props.click();
    expect(events).toHaveLength(2);
  });
  it('timeout turns pending into error and discards a late answer', () => {
    vi.useFakeTimers();
    try {
      const { rt, events, cancels, btn } = setup(SRC(', { timeout: 100 }'));
      btn().props.click();
      vi.advanceTimersByTime(150);
      expect(rt.snapshot().state.r).toEqual({ status: 'error', error: 'timeout' });
      expect(cancels[0]![1]).toBe('timeout');
      expect(rt.respond(events[0]!.requestId, { data: 1 })).toBe(false);
      expect(rt.snapshot().state.r).toEqual({ status: 'error', error: 'timeout' });
    } finally { vi.useRealTimers(); }
  });
  it('cancel returns the target to idle', () => {
    const { rt, events, cancels, btn } = setup(SRC());
    btn().props.click();
    expect(rt.cancel(events[0]!.requestId)).toBe(true);
    expect(rt.snapshot().state.r).toEqual({ status: 'idle' });
    expect(cancels[0]![1]).toBe('cancelled');
    expect(rt.respond(events[0]!.requestId, {})).toBe(false);
  });
  it('rejects bad options with a diagnostic and does not emit', () => {
    const { rt, events, btn } = setup(SRC(', { policy: "bogus" }'));
    btn().props.click();
    expect(events).toHaveLength(0);
    expect(rt.render().diagnostics.some((d) => d.code === 'bad-event')).toBe(true);
  });
  it('destroy abandons pending requests', () => {
    const { rt, cancels, btn } = setup(SRC());
    btn().props.click(); rt.destroy();
    expect(cancels[0]![1]).toBe('destroyed');
  });
});
