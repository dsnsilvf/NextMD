// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act, cleanup, mountDoc } from './helpers/dom';

afterEach(cleanup);

describe('controllable overlays and tabs', () => {
  it('modal: controlled by a bound state; no trigger button; Esc, backdrop and ✕ close it', async () => {
    const { inst } = mountDoc('@state open = false\n@state name = ""\n@button("Abrir formulário", click=open = true)\n@modal("Cadastro", bind=open) {\n  @input("Nome", bind=name)\n  @button("Cancelar", click=open = false)\n}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Abrir' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Abrir formulário' }));
    expect(screen.getByRole('dialog')).toBeTruthy(); expect(inst.runtime.snapshot().state.open).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).toBeNull(); expect(inst.runtime.snapshot().state.open).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Abrir formulário' }));
    await userEvent.keyboard('{Escape}');
    expect(inst.runtime.snapshot().state.open).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Abrir formulário' }));
    await userEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(inst.runtime.snapshot().state.open).toBe(false);
  });
  it('modal: state is restorable (getState / restore) and the typed field survives close/reopen', async () => {
    const src = '@state open = false\n@state name = ""\n@modal("C", bind=open) {\n  @input("Nome", bind=name)\n}';
    const a = mountDoc(src);
    act(() => a.inst.setState({ open: true, name: 'Ana' }));
    await screen.findByRole('dialog');
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('Ana');
    const saved = a.inst.getState(); cleanup();
    const b = mountDoc(src, { restore: saved });
    expect(screen.getByRole('dialog')).toBeTruthy(); expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('Ana'); void b;
  });
  it('modal uncontrolled still works with no state declared', async () => {
    mountDoc('@modal("Aviso", trigger="Abrir aviso") {\n  Olá!\n}');
    await userEvent.click(screen.getByRole('button', { name: 'Abrir aviso' }));
    expect(screen.getByRole('dialog').textContent).toContain('Olá!');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('drawer and popover accept composed @trigger content', async () => {
    mountDoc('@drawer("Filtros") {\n  @trigger {\n    @glyph("filter")\n    Filtrar\n  }\n  Conteúdo da gaveta\n}\n@popover {\n  @trigger {\n    @chip("info")\n  }\n  Detalhes\n}');
    await userEvent.click(screen.getByText('Filtrar'));
    expect(screen.getByRole('dialog').textContent).toContain('Conteúdo da gaveta');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByText('info'));
    expect(screen.getByRole('dialog').textContent).toContain('Detalhes');
  });
  it('tabs: bound active tab can be changed by a button, by the user, and by title; arrow keys navigate', async () => {
    const { inst } = mountDoc('@state tab = 0\n@button("Ir para B", click=tab = 1)\n@tabs(bind=tab) {\n  @tab("A") {\n    painel A\n  }\n  @tab("B") {\n    painel B\n  }\n  @tab("C") {\n    painel C\n  }\n}');
    expect(screen.getByRole('tabpanel').textContent!.trim()).toBe('painel A');
    await userEvent.click(screen.getByRole('button', { name: 'Ir para B' }));
    expect(screen.getByRole('tabpanel').textContent!.trim()).toBe('painel B');
    await userEvent.click(screen.getByRole('tab', { name: 'C' }));
    expect(inst.runtime.snapshot().state.tab).toBe(2);
    screen.getByRole('tab', { name: 'C' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(inst.runtime.snapshot().state.tab).toBe(0);
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'A' }));
    act(() => inst.setState({ tab: 1 }));
    expect(screen.getByRole('tabpanel').textContent!.trim()).toBe('painel B');
    const t = mountDoc('@state t = "Dois"\n@tabs(bind=t) {\n  @tab("Um") {\n    1\n  }\n  @tab("Dois") {\n    2\n  }\n}');
    expect(t.root.querySelector('[role=tabpanel]')!.textContent!.trim()).toBe('2');
  });
  it('tabs uncontrolled and change action', async () => {
    const { inst } = mountDoc('@state n = 0\n@tabs(change=n++) {\n  @tab("A") {\n    a\n  }\n  @tab("B") {\n    b\n  }\n}');
    await userEvent.click(screen.getByRole('tab', { name: 'B' }));
    expect(screen.getByRole('tabpanel').textContent!.trim()).toBe('b'); expect(inst.runtime.snapshot().state.n).toBe(1);
  });
  it('accordion: controlled open state', async () => {
    const { inst } = mountDoc('@state o = false\n@button("abrir", click=o = true)\n@accordion("Detalhes", bind=o) {\n  conteúdo\n}');
    const sum = () => screen.getByText('Detalhes');
    expect(sum().closest('details')!.open).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'abrir' }));
    expect(sum().closest('details')!.open).toBe(true);
    await userEvent.click(sum());
    expect(inst.runtime.snapshot().state.o).toBe(false);
  });
  it('closing a controlled modal disposes its content; the runtime keeps the field value', async () => {
    const { inst } = mountDoc('@state o = true\n@state v = ""\n@modal("m", bind=o) {\n  @input("x", bind=v)\n}');
    await userEvent.type(screen.getByRole('textbox'), 'abc');
    act(() => inst.setState({ o: false }));
    expect(screen.queryByRole('textbox')).toBeNull(); expect(inst.runtime.snapshot().state.v).toBe('abc');
  });
});
