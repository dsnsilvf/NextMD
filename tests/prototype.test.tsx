// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cleanup, mountDoc } from './helpers/dom';

afterEach(cleanup);
const SRC = readFileSync(join(process.cwd(), 'examples/service-orders.mdx2'), 'utf8');
const st = (inst: any) => inst.runtime.snapshot().state;
const card = (title: string) => screen.getByText(title).closest('.rounded-xl, [class*="rounded"]') as HTMLElement;

describe('service-orders prototype (integration test of the language; no JS, no playground logic)', () => {
  it('compiles in strict mode with no diagnostics', () => {
    const { inst } = mountDoc(SRC, { mode: 'strict' });
    expect(inst.rejected).toBe(false);
    expect(inst.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
  });
  it('metrics, charts and list render from the data; metrics update when data changes', async () => {
    const { root, inst } = mountDoc(SRC);
    expect(root.textContent).toContain('Total de OS'); expect(root.textContent).toContain('R$'); expect(root.textContent).toContain('310');   // 220 + 90 done
    expect(root.querySelectorAll('svg').length).toBeGreaterThan(1);
    expect(screen.getByText('Troca de tela')).toBeTruthy();
    expect(st(inst).orders).toHaveLength(5);
  });
  it('search + status filter narrow the list; empty state appears', async () => {
    mountDoc(SRC);
    await userEvent.type(screen.getByRole('textbox', { name: 'Buscar' }), 'troca');
    expect(screen.queryByText('Reparo de placa')).toBeNull(); expect(screen.getByText('Troca de tela')).toBeTruthy(); expect(screen.getByText('Troca de bateria')).toBeTruthy();
    await userEvent.click(screen.getByRole('radio', { name: 'concluída' }));
    expect(screen.queryByText('Troca de tela')).toBeNull(); expect(screen.getByText('Troca de bateria')).toBeTruthy();
    await userEvent.clear(screen.getByRole('textbox', { name: 'Buscar' })); await userEvent.type(screen.getByRole('textbox', { name: 'Buscar' }), 'zzz');
    expect(screen.getByText('Nenhuma OS encontrada')).toBeTruthy();
  });
  it('create: modal form is validated, saves, closes, updates metrics and shows feedback', async () => {
    const { inst, root } = mountDoc(SRC);
    await userEvent.click(screen.getByRole('button', { name: /Nova OS/ }));
    const dlg = within(screen.getByRole('dialog'));
    const save = dlg.getByRole('button', { name: 'Salvar' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    await userEvent.type(dlg.getByRole('textbox', { name: /Título/ }), 'ab');
    expect(dlg.getByRole('alert').textContent).toContain('3 caracteres');
    await userEvent.type(dlg.getByRole('textbox', { name: /Título/ }), 'c Teste');
    await userEvent.type(dlg.getByRole('textbox', { name: /Cliente/ }), 'Fulano');
    const price = dlg.getByRole('spinbutton') as HTMLInputElement; await userEvent.clear(price); await userEvent.type(price, '120');
    await userEvent.click(dlg.getByRole('radio', { name: 'alta' }));
    expect(save.disabled).toBe(false);
    await userEvent.click(save);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(st(inst).orders).toHaveLength(6);
    expect(st(inst).orders.at(-1)).toMatchObject({ id: 6, title: 'abc Teste', customer: 'Fulano', status: 'aberta', priority: 'alta', price: 120 });
    expect(root.textContent).toContain('OS criada'); expect(screen.getByText('abc Teste')).toBeTruthy();
    expect(root.textContent).toContain('Abertas');
  });
  it('edit prefills the form and updates the record', async () => {
    const { inst } = mountDoc(SRC);
    const c = within(card('Reparo de placa'));
    await userEvent.click(c.getByRole('button', { name: 'Editar' }));
    const dlg = within(screen.getByRole('dialog'));
    expect((dlg.getByRole('textbox', { name: /Título/ }) as HTMLInputElement).value).toBe('Reparo de placa');
    expect(screen.getByText('Editar OS')).toBeTruthy();
    const t = dlg.getByRole('textbox', { name: /Título/ }); await userEvent.clear(t); await userEvent.type(t, 'Reparo completo');
    await userEvent.click(dlg.getByRole('button', { name: 'Salvar' }));
    expect(st(inst).orders.find((o: any) => o.id === 4)).toMatchObject({ title: 'Reparo completo', customer: 'Diego Alves', price: 780 });
    expect(st(inst).orders).toHaveLength(5);
  });
  it('status change via dropdown updates chip, metrics and feedback', async () => {
    const { inst, root } = mountDoc(SRC);
    const c = within(card('Troca de tela'));
    await userEvent.click(c.getByRole('button', { name: /Status/ }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Concluída' }));
    expect(st(inst).orders.find((o: any) => o.id === 1).status).toBe('concluída');
    expect(root.textContent).toContain('OS 1 concluída'); expect(root.textContent).toContain('760');   // 450 + 220 + 90
  });
  it('delete asks for confirmation; cancel keeps, confirm removes and clears selection', async () => {
    const { inst } = mountDoc(SRC);
    await userEvent.click(within(card('Limpeza interna')).getByRole('button', { name: 'Selecionar' }));
    expect(screen.getByText(/Selecionada: OS 5/)).toBeTruthy();
    await userEvent.click(within(card('Limpeza interna')).getByRole('button', { name: 'Excluir' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }));
    expect(st(inst).orders).toHaveLength(5);
    await userEvent.click(within(card('Limpeza interna')).getByRole('button', { name: 'Excluir' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Excluir' }));
    expect(st(inst).orders).toHaveLength(4); expect(st(inst).selectedId).toBeNull();
    expect(screen.queryByText('Limpeza interna')).toBeNull(); expect(screen.queryByText(/Selecionada/)).toBeNull();
  });
  it('keyed rows keep their DOM node when another row changes status', async () => {
    mountDoc(SRC);
    const before = screen.getByText('Reparo de placa');
    await userEvent.click(within(card('Troca de tela')).getByRole('button', { name: /Status/ }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Em andamento' }));
    expect(screen.getByText('Reparo de placa')).toBe(before);
  });
  it('reactive theme: color and mode change CSS variables on the document root only', async () => {
    const { root, inst } = mountDoc(SRC);
    await userEvent.click(screen.getByRole('radio', { name: 'dark' }));
    expect(root.classList.contains('nmd-dark')).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(false);          // the host is untouched
    inst.setState({ primary: '#ff0000' });
    await screen.findByRole('radio', { name: 'dark' });
    expect(root.style.getPropertyValue('--nmd-accent')).toBe('#ff0000');
  });
  it('state can be saved and restored (modal open + typed field included)', async () => {
    const a = mountDoc(SRC);
    await userEvent.click(screen.getByRole('button', { name: /Nova OS/ }));
    await userEvent.type(screen.getByRole('textbox', { name: /Título/ }), 'Rascunho');
    const saved = a.inst.getState(); cleanup();
    mountDoc(SRC, { restore: saved });
    expect((screen.getByRole('textbox', { name: /Título/ }) as HTMLInputElement).value).toBe('Rascunho');
  });
  it('two independent copies of the app do not share state (chat scenario)', async () => {
    const a = mountDoc(SRC), b = mountDoc(SRC);
    await userEvent.click(within(a.root).getAllByRole('button', { name: 'Excluir' })[0]!);
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Excluir' }));
    expect(st(a.inst).orders).toHaveLength(4); expect(st(b.inst).orders).toHaveLength(5);
  });
});
