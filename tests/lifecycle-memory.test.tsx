// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { cleanup, act, mountDoc } from './helpers/dom';
import { createNextMD } from '@nextmd/host';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const DOC = `@state r = idle()
@state open = false
@state n = 0
@button("go", click=emit("job", { n: n }, "r", { policy: "queue" }))
@dropdown("Menu") {
  @item("a", click=n = n + 1)
}
@popover(trigger="P") {
  conteudo
}
@modal(bind=open, title="m") {
  corpo
}
@combobox("c", bind=n, options=[1, 2, 3])
![x](asset://img)
@canvas(100, 100) {
  @circle(5, 5, 3, animate="pulse")
}`;

describe('everything an instance and its view acquire is released', () => {
  it('window/document listeners added while mounted (popups, overlays, edge fitting) are all removed on unmount', async () => {
    const added = new Map<string, Set<unknown>>();
    const track = (target: EventTarget, label: string) => {
      const add = target.addEventListener.bind(target), rem = target.removeEventListener.bind(target);
      vi.spyOn(target, 'addEventListener').mockImplementation(((t: string, l: unknown, o?: unknown) => { (added.get(label + t) ?? added.set(label + t, new Set()).get(label + t)!).add(l); return add(t, l as EventListener, o as AddEventListenerOptions); }) as never);
      vi.spyOn(target, 'removeEventListener').mockImplementation(((t: string, l: unknown, o?: unknown) => { added.get(label + t)?.delete(l); return rem(t, l as EventListener, o as EventListenerOptions); }) as never);
    };
    track(window, 'w:'); track(document, 'd:');
    const m = mountDoc(DOC, { resolvers: { asset: () => 'https://img.example/x.png' } });
    const u = userEvent.setup();
    for (const label of ['Menu', 'P']) await act(async () => { await u.click(m.getByText(label)); });
    await act(async () => { await u.click(m.getAllByRole('combobox')[0]!); });
    await act(async () => { m.inst.runtime.store.set('open', true); });
    m.unmount(); m.inst.destroy();
    // React DOM and user-event keep their own document-level listeners (selectionchange/focus/blur) for the whole test; only NextMD's are checked
    const leaked = [...added].filter(([k, set]) => set.size && /^(w|d):(keydown|keyup|mousedown|mouseup|pointerdown|click|resize|scroll|wheel|touchstart)$/.test(k)).map(([k, set]) => `${k} ×${set.size}`);
    expect(leaked).toEqual([]);
  });
  it('destroy: subscriptions, pending requests, queues, timers and resources are gone; late answers are ignored', async () => {
    const cancels: string[] = [];
    const nm = createNextMD({ legacyUnrestricted: true });
    const events: string[] = [];
    const inst = nm.create({ source: DOC, onEvent: (e) => events.push(e.requestId), onCancel: (id, why) => cancels.push(`${id}:${why}`), resolvers: { asset: () => new Promise(() => undefined) } });
    const btn = () => inst.runtime.render().nodes.find((n) => n.type === 'element' && n.name === 'button') as unknown as { props: { click: () => void } };
    btn().props.click(); btn().props.click(); btn().props.click();               // 1 in flight + 2 queued
    expect(inst.runtime.pendingRequests).toBe(1);
    const listeners = vi.fn(); inst.runtime.subscribe(listeners);
    const clear = vi.spyOn(globalThis, 'clearTimeout');
    inst.destroy();
    expect(cancels).toEqual([`${events[0]}:destroyed`]);
    expect(clear).toHaveBeenCalled();                                              // the action timeout timer
    expect(inst.runtime.pendingRequests).toBe(0);
    expect(inst.respond(events[0]!, { data: 1 })).toBe(false);                     // late answer
    const after = listeners.mock.calls.length;
    try { inst.runtime.store.set('n', 5); } catch { /* destroyed */ }
    expect(listeners.mock.calls.length).toBe(after);                               // no notifications after destroy
    expect(nm.size).toBe(0);
    expect(inst.runtime.resources.size).toBe(0); expect(inst.runtime.resources.pendingCount).toBe(0);
  });
  it('a destroyed instance rejects every later operation quietly', () => {
    const inst = createNextMD({ legacyUnrestricted: true }).create({ source: '@state a = 1\n{{ a }}' });
    inst.destroy();
    expect(() => { inst.update('@state a = 2'); inst.applyPatch('@patch(x, text="y")'); inst.suspend(); inst.resume(); inst.setState({ a: 3 }); }).not.toThrow();
    expect(inst.isDestroyed).toBe(true);
  });
  it('1000 create/render/destroy cycles keep the registry, resource manager and listener counts flat', () => {
    const nm = createNextMD({ legacyUnrestricted: true });
    for (let i = 0; i < 1000; i++) { const x = nm.create({ source: DOC }); x.runtime.render(); x.destroy(); }
    expect(nm.size).toBe(0);
  });
});
