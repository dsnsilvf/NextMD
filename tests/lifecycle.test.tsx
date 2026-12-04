// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act, cleanup, mountDoc } from './helpers/dom';

afterEach(cleanup);
const st = (inst: any) => inst.runtime.snapshot().state;

describe('patches during interaction', () => {
  it('a patch keeps typed values, focus and the open modal; untouched nodes keep their DOM', async () => {
    const { inst } = mountDoc('@state t = ""\n@state o = true\n@input("Nome", bind=t, id="nome")\n@metric("m", 1, id="m")\n@modal("D", bind=o) {\n  @input("Dentro", bind=t)\n}');
    const box = screen.getAllByRole('textbox')[0] as HTMLInputElement;
    await userEvent.type(box, 'abc');
    const r = act(() => { inst.applyPatch('@patch("m", label="Novo rótulo")'); });
    void r;
    expect(document.activeElement).toBe(box); expect(box.value).toBe('abc'); expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Novo rótulo')).toBeTruthy();
    expect(screen.getAllByRole('textbox')[0]).toBe(box);
  });
  it('a patch that breaks the document is rejected atomically while the user keeps interacting', async () => {
    const { inst } = mountDoc('@state n = 0\n@button("+", click=n++, id="b")');
    const res = inst.applyPatch('@patch("b", type="nope.component")');
    expect(res.ok).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: '+' })); expect(st(inst).n).toBe(1);
  });
  it('undo after a patch restores the previous document without losing state', async () => {
    const { inst } = mountDoc('@state n = 0\n@button("+", click=n++)\n@metric("m", n, id="m")');
    await userEvent.click(screen.getByRole('button', { name: '+' }));
    act(() => { inst.applyPatch('@patch("m", label="X")'); });
    act(() => { inst.undo(); });
    expect(st(inst).n).toBe(1);
  });
  it('a patch pending when the user submits does not drop or duplicate the external request', async () => {
    const { inst, events } = mountDoc('@state r = idle()\n@button("go", click=emit("a", 1, "r"), id="b")');
    await userEvent.click(screen.getByRole('button', { name: 'go' }));
    act(() => { inst.applyPatch('@patch("b", text="go 2")'); });
    await userEvent.click(screen.getByRole('button', { name: 'go 2' }));
    expect(events).toHaveLength(1);
  });
});

describe('streaming with interactive components', () => {
  const SRC = '@state n = 0\n@state r = idle()\n@button("Soma", click=n++)\n@button("Enviar", click=emit("x", n, "r"))\n@modal("M", trigger="Abrir") {\n  Conteúdo\n}\n';
  it('partial documents render what is complete and are interactive locally, but never fire external actions', async () => {
    const { inst, events } = mountDoc('');
    const stream = inst.createStream();
    act(() => stream.write('@state n = 0\n@state r = idle()\n@button("Soma", click=n++)\n@button("Env'));
    expect(screen.getByRole('button', { name: 'Soma' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Soma' })); expect(st(inst).n).toBe(1);
    act(() => stream.write('iar", click=emit("x", n, "r"))\n'));
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(events).toHaveLength(0);                                              // suppressed while streaming
    expect(st(inst).r).toEqual({ status: 'idle' });
    act(() => { stream.finish(); });
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(events).toHaveLength(1); expect(st(inst).n).toBe(1);                  // state typed during the stream survived
  });
  it('chunk boundaries inside an expression never break the DOM; the result equals the one-shot render', () => {
    const a = mountDoc('');
    const s = a.inst.createStream();
    for (let i = 0; i < SRC.length; i += 7) act(() => s.write(SRC.slice(i, i + 7)));
    act(() => { s.finish(); });
    const html = a.root.innerHTML; cleanup();
    const b = mountDoc(SRC);
    expect(html).toBe(b.root.innerHTML);
  });
  it('controls whose bindings are not declared yet degrade quietly and recover when the declaration arrives', () => {
    const { inst, root } = mountDoc('');
    const s = inst.createStream();
    act(() => s.write('@input("Nome", bind=nome)\n'));
    expect(root.querySelector('input')).toBeTruthy();
    act(() => s.write('@state nome = "Ana"\n@input("Outro", bind=nome)\n'));
    act(() => { s.finish(); });
    expect((root.querySelectorAll('input')[1] as HTMLInputElement).value).toBe('Ana');
  });
});

describe('teardown', () => {
  it('unmount + destroy abandon pending requests, clear timers and ignore late answers', async () => {
    const cancels: string[] = [];
    const { inst, events, unmount } = mountDoc('@state r = idle()\n@button("go", click=emit("a", 1, "r"))', { onCancel: (_id, why) => cancels.push(why) });
    await userEvent.click(screen.getByRole('button', { name: 'go' }));
    const clear = vi.spyOn(globalThis, 'clearTimeout');
    unmount(); inst.destroy();
    expect(cancels).toEqual(['destroyed']);
    expect(clear).toHaveBeenCalled();                                              // the action timeout was cleared
    expect(inst.runtime.respond(events[0]!.requestId, { data: 1 })).toBe(false);
    clear.mockRestore();
  });
  it('destroying one document leaves another untouched (isolation)', async () => {
    const a = mountDoc('@state n = 0\n@button("+", click=n++)'), b = mountDoc('@state n = 0\n@button("+", click=n++)');
    a.unmount(); a.inst.destroy();
    await userEvent.click(within_(b.root)); expect(st(b.inst).n).toBe(1);
  });
  it('hosts can persist a pending request as idle (a restored document is never stuck loading)', async () => {
    const a = mountDoc('@state r = idle()\n@button("go", click=emit("a", 1, "r"))');
    await userEvent.click(screen.getByRole('button', { name: 'go' }));
    expect(st(a.inst).r).toEqual({ status: 'pending' });
    expect(a.inst.getState().state.r).toEqual({ status: 'idle' });
  });
});
const within_ = (root: HTMLElement) => root.querySelector('button')!;

describe('strict mode and streaming', () => {
  it('a streamed document is tolerant while it arrives and judged strictly once finished', () => {
    const { inst, root } = mountDoc('', { mode: 'strict' });
    const s = inst.createStream();
    act(() => s.write('@button("x", wibble=1)\n'));
    expect(inst.rejected).toBe(false); expect(root.querySelector('button')).toBeTruthy();   // partial: still rendered
    act(() => { s.finish(); });
    expect(inst.rejected).toBe(true); expect(root.querySelector('button')).toBeNull();
  });
});
