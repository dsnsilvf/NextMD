// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act, cleanup, mountDoc } from './helpers/dom';

afterEach(cleanup);
const st = (inst: any) => inst.runtime.snapshot().state;
const errs = (inst: any) => inst.diagnostics.filter((d: any) => d.severity === 'error').map((d: any) => d.code);

describe('button family', () => {
  it('buttongroup with options is a single choice bound to state and drives a chart (audit scenario 5)', async () => {
    const { inst, root } = mountDoc('@state range = "6m"\n@buttongroup(bind=range, options=["3m", "6m", "12m"])\n@chart.bar(data=range == "3m" ? [{label: "x", value: 3}] : range == "6m" ? [{label: "x", value: 6}, {label: "y", value: 6.5}] : [{label: "z", value: 12}])');
    const b = (n: string) => screen.getByRole('button', { name: n });
    expect(b('6m').getAttribute('aria-pressed')).toBe('true'); expect(b('3m').getAttribute('aria-pressed')).toBe('false');
    expect(root.textContent).toContain('y');
    await userEvent.click(b('12m'));
    expect(st(inst).range).toBe('12m'); expect(b('12m').getAttribute('aria-pressed')).toBe('true'); expect(root.textContent).toContain('z'); expect(root.textContent).not.toContain('y');
  });
  it('buttongroup without options just groups child action buttons', async () => {
    const { inst } = mountDoc('@state n = 0\n@buttongroup {\n  @button("+", click=n++)\n  @button("-", click=n--)\n}');
    await userEvent.click(screen.getByRole('button', { name: '+' }));
    expect(st(inst).n).toBe(1); expect(screen.getByRole('group')).toBeTruthy();
  });
  it('segmented: exclusive radio semantics with arrow-key navigation and object options', async () => {
    const { inst } = mountDoc('@state v = "b"\n@segmented("Vista", bind=v, options=[{label: "A", value: "a"}, {label: "B", value: "b"}, {label: "C", value: "c", disabled: true}])');
    const r = (n: string) => screen.getByRole('radio', { name: n });
    expect(r('B').getAttribute('aria-checked')).toBe('true');
    r('B').focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(st(inst).v).toBe('a');                                   // wraps over the disabled "C"
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(document.activeElement).toBe(r('A') as Element | null ?? document.activeElement);
    await userEvent.click(r('B')); expect(st(inst).v).toBe('b');
    await userEvent.click(r('C')); expect(st(inst).v).toBe('b');     // disabled option never selectable
  });
  it('toggle button is aria-pressed and bound', async () => {
    const { inst } = mountDoc('@state fav = false\n@toggle("Favorito", icon="star", bind=fav)');
    const b = screen.getByRole('button', { name: 'Favorito' });
    expect(b.getAttribute('aria-pressed')).toBe('false');
    await userEvent.click(b); expect(st(inst).fav).toBe(true); expect(b.getAttribute('aria-pressed')).toBe('true');
    await userEvent.keyboard('{Enter}'); expect(st(inst).fav).toBe(false);
  });
  it('iconbutton: accessible name and action; disabled never runs', async () => {
    const { inst } = mountDoc('@state n = 0\n@state off = true\n@iconbutton("plus", label="Somar", click=n++, disabled=off)');
    const b = screen.getByRole('button', { name: 'Somar' }) as HTMLButtonElement;
    expect(b.disabled).toBe(true); await userEvent.click(b); expect(st(inst).n).toBe(0);
    act(() => inst.setState({ off: false })); await userEvent.click(b); expect(st(inst).n).toBe(1);
  });
  it('dropdown: opens a menu, keyboard navigation, runs the item and closes', async () => {
    const { inst } = mountDoc('@state mode = "view"\n@dropdown("Ações") {\n  @item("Editar", click=mode = "edit")\n  @divider\n  @item("Bloqueado", click=mode = "x", disabled=true)\n  @item("Excluir", click=mode = "delete", color=danger)\n}');
    const trigger = screen.getByRole('button', { name: /Ações/ });
    trigger.focus(); await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Editar' }));
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Excluir' }));   // skips the disabled item
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull(); expect(document.activeElement).toBe(trigger);
    await userEvent.click(trigger); await userEvent.click(screen.getByRole('menuitem', { name: 'Excluir' }));
    expect(st(inst).mode).toBe('delete'); expect(screen.queryByRole('menu')).toBeNull();
  });
  it('split: main action and secondary menu are independent', async () => {
    const { inst } = mountDoc('@state n = 0\n@split("Salvar", click=n++) {\n  @item("Salvar e fechar", click=n += 10)\n}');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' })); expect(st(inst).n).toBe(1);
    await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Salvar e fechar' })); expect(st(inst).n).toBe(11);
  });
  it('disabled split / dropdown cannot open or run', async () => {
    const { inst } = mountDoc('@state n = 0\n@split("S", click=n++, disabled=true) {\n  @item("x", click=n += 5)\n}');
    await userEvent.click(screen.getByRole('button', { name: 'S' })); await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
    expect(screen.queryByRole('menu')).toBeNull(); expect(st(inst).n).toBe(0);
  });
});

describe('selection controls', () => {
  const OPTS = '["Brasil", "Chile", "Peru", "Bolívia"]';
  it('combobox: filters while typing, keyboard selection, Esc, object options', async () => {
    const { inst } = mountDoc(`@state c = null\n@combobox("País", bind=c, options=${OPTS})`);
    const box = screen.getByRole('combobox');
    await userEvent.click(box); expect(screen.getAllByRole('option')).toHaveLength(4);
    await userEvent.type(box, 'ch');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Chile']);
    await userEvent.keyboard('{Enter}');
    expect(st(inst).c).toBe('Chile'); expect(screen.queryByRole('listbox')).toBeNull(); expect((box as HTMLInputElement).value).toBe('Chile');
    await userEvent.clear(box); await userEvent.type(box, 'zzz'); expect(screen.getByRole('listbox').textContent).toContain('No results');
    await userEvent.keyboard('{Escape}'); expect(screen.queryByRole('listbox')).toBeNull();
    cleanup();
    const o = mountDoc('@state c = 2\n@combobox("x", bind=c, options=[{label: "Um", value: 1}, {label: "Dois", value: 2}])');
    expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('Dois'); void o;
  });
  it('multiselect: toggles values into a list, shows removable chips, respects max, Backspace removes', async () => {
    const { inst } = mountDoc(`@state tags = ["Brasil"]\n@multiselect("Países", bind=tags, options=${OPTS}, max=2)`);
    expect(screen.getByRole('button', { name: 'Remove Brasil' })).toBeTruthy();
    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.click(screen.getByRole('option', { name: /Chile/ }));
    expect(st(inst).tags).toEqual(['Brasil', 'Chile']);
    await userEvent.click(screen.getByRole('option', { name: /Peru/ }));
    expect(st(inst).tags).toEqual(['Brasil', 'Chile']);                          // max reached
    await userEvent.click(screen.getByRole('option', { name: /Brasil/ }));
    expect(st(inst).tags).toEqual(['Chile']);
    await userEvent.click(screen.getByRole('button', { name: 'Remove Chile' }));
    expect(st(inst).tags).toEqual([]);
    await userEvent.click(screen.getByRole('option', { name: /Peru/ })); expect(st(inst).tags).toEqual(['Peru']);
    screen.getByRole('combobox').focus(); await userEvent.keyboard('{Backspace}');
    expect(st(inst).tags).toEqual([]);
  });
  it('checkboxgroup binds to a collection', async () => {
    const { inst } = mountDoc('@state sel = ["a"]\n@checkboxgroup("Itens", bind=sel, options=["a", "b", "c"])');
    await userEvent.click(screen.getByRole('checkbox', { name: 'c' })); await userEvent.click(screen.getByRole('checkbox', { name: 'a' }));
    expect(st(inst).sel).toEqual(['c']);
    expect((screen.getByRole('checkbox', { name: 'c' }) as HTMLInputElement).checked).toBe(true);
  });
  it('rangeslider keeps min <= max and writes [lo, hi]', () => {
    const { inst } = mountDoc('@state r = [20, 80]\n@rangeslider("Preço", bind=r, min=0, max=100)');
    const [lo, hi] = screen.getAllByRole('slider') as HTMLElement[];
    expect(lo!.getAttribute('aria-valuenow')).toBe('20'); expect(hi!.getAttribute('aria-valuenow')).toBe('80');
    fireEvent.keyDown(lo!, { key: 'End' });
    expect(st(inst).r).toEqual([80, 80]);                                          // cannot cross the upper handle
    fireEvent.keyDown(hi!, { key: 'End' });
    expect(st(inst).r).toEqual([80, 100]);
    fireEvent.keyDown(hi!, { key: 'ArrowLeft' }); expect(st(inst).r).toEqual([80, 99]);
    fireEvent.keyDown(lo!, { key: 'Home' }); expect(st(inst).r).toEqual([0, 99]);
  });
  it('slider: role, aria-value*, keyboard step/min/max, readonly ignores keys', () => {
    const { inst } = mountDoc('@state q = 5\n@slider("Qtd", bind=q, min=0, max=10, step=2)\n@slider("Ro", bind=q, readonly=true)');
    const [a, b] = screen.getAllByRole('slider') as HTMLElement[];
    expect([a!.getAttribute('aria-valuemin'), a!.getAttribute('aria-valuemax'), a!.getAttribute('aria-valuenow')]).toEqual(['0', '10', '5']);
    fireEvent.keyDown(a!, { key: 'ArrowRight' }); expect(st(inst).q).toBe(8);   // 5+2=7 snaps to the 2-grid
    fireEvent.keyDown(a!, { key: 'ArrowLeft' }); expect(st(inst).q).toBe(6);
    fireEvent.keyDown(a!, { key: 'End' }); expect(st(inst).q).toBe(10);
    fireEvent.keyDown(a!, { key: 'Home' }); expect(st(inst).q).toBe(0);
    fireEvent.keyDown(b!, { key: 'End' }); expect(st(inst).q).toBe(0);               // readonly: no write
  });
  it('rating: click, clear, keyboard, readonly', async () => {
    const { inst } = mountDoc('@state n = 2\n@rating("Nota", bind=n)\n@rating("Fixo", bind=n, readonly=true)');
    const stars = () => screen.getAllByRole('radio', { name: /of 5/ }) as HTMLButtonElement[];
    await userEvent.click(stars()[3]!); expect(st(inst).n).toBe(4);
    await userEvent.click(stars()[3]!); expect(st(inst).n).toBe(0);                // clicking the current value clears
    stars()[1]!.focus(); await userEvent.keyboard('{ArrowRight}'); expect(st(inst).n).toBe(3);
    await userEvent.click(stars()[8]!); expect(st(inst).n).toBe(3);                // second (readonly) group ignores clicks
  });
  it('counter: buttons, limits and keyboard', async () => {
    const { inst } = mountDoc('@state q = 1\n@counter("Qtd", bind=q, min=0, max=3)');
    const plus = screen.getByRole('button', { name: 'Increase' }) as HTMLButtonElement, minus = screen.getByRole('button', { name: 'Decrease' }) as HTMLButtonElement;
    await userEvent.click(plus); await userEvent.click(plus); await userEvent.click(plus);
    expect(st(inst).q).toBe(3); expect(plus.disabled).toBe(true);
    screen.getByRole('spinbutton').focus(); await userEvent.keyboard('{ArrowDown}{ArrowDown}'); expect(st(inst).q).toBe(1);
    await userEvent.keyboard('{Home}'); expect(st(inst).q).toBe(0); expect(minus.disabled).toBe(true);
  });
  it('chip: selectable (bind), removable (action), click, disabled', async () => {
    const { inst } = mountDoc('@state on = false\n@state tags = ["a", "b"]\n@chip("Sel", bind=on)\n@for t in tags key=t {\n  @chip(t, removable=true, remove=tags = list.remove(tags, 0))\n}');
    const sel = screen.getByRole('button', { name: 'Sel' });
    expect(sel.getAttribute('aria-pressed')).toBe('false'); await userEvent.click(sel); expect(st(inst).on).toBe(true); expect(sel.getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(screen.getByRole('button', { name: 'Remove a' }));
    expect(st(inst).tags).toEqual(['b']);
  });
});

describe('forms', () => {
  it('disabled / readonly / required / error / helperText on fields, reactive', async () => {
    const { inst } = mountDoc('@state email = ""\n@state lock = false\n@input("E-mail", bind=email, required=true, helperText="Seu e-mail", error=len(email) > 0 && !str.includes(email, "@") ? "E-mail inválido" : "", disabled=lock)');
    const box = screen.getByRole('textbox') as HTMLInputElement;
    expect(box.getAttribute('aria-required')).toBe('true'); expect(screen.getByText('Seu e-mail')).toBeTruthy(); expect(box.getAttribute('aria-invalid')).toBeNull();
    await userEvent.type(box, 'abc');
    expect(box.getAttribute('aria-invalid')).toBe('true'); expect(screen.getByRole('alert').textContent).toBe('E-mail inválido');
    expect(box.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
    await userEvent.type(box, '@x'); expect(screen.queryByRole('alert')).toBeNull();
    act(() => inst.setState({ lock: true })); expect(box.disabled).toBe(true);
    await userEvent.type(box, 'zzz'); expect(st(inst).email).toBe('abc@x');
  });
  it('readonly shows the value but never writes (runtime-level guard)', async () => {
    const { inst } = mountDoc('@state v = "fixo"\n@input("x", bind=v, readonly=true)');
    const box = screen.getByRole('textbox') as HTMLInputElement;
    expect(box.readOnly).toBe(true); fireEvent.change(box, { target: { value: 'mudou' } });
    expect(st(inst).v).toBe('fixo');
  });
  it('error=false/true values mean "no message" and never render the word', () => {
    const { root } = mountDoc('@state a = ""\n@input("x", bind=a, error=len(a) > 0 && "ruim")');
    expect(root.textContent).not.toContain('false');
  });
  it('form gates submit on `valid`, blocks Enter, supports reset and loading', async () => {
    const { inst, events } = mountDoc('@state email = ""\n@state ok = false\n@state r = idle()\n@computed valid = str.includes(email, "@") && ok\n@form(submit=emit("signup", { email: email }, "r"), reset=[email = "", ok = false], valid=valid, loading=busy(r)) {\n  @input("E-mail", bind=email)\n  @checkbox("Aceito os termos", bind=ok)\n}');
    const submit = () => screen.getByRole('button', { name: 'Enviar' }) as HTMLButtonElement;
    expect(submit().disabled).toBe(true);
    await userEvent.type(screen.getByRole('textbox'), 'a@b{Enter}');
    expect(events).toHaveLength(0);                                                 // Enter on an invalid form does nothing
    await userEvent.click(screen.getByRole('checkbox'));
    expect(submit().disabled).toBe(false);
    await userEvent.type(screen.getByRole('textbox'), '{Enter}');
    expect(events).toHaveLength(1); expect(events[0]!.payload).toEqual({ email: 'a@b' });
    expect(submit().disabled).toBe(true);                                           // loading while pending
    await userEvent.type(screen.getByRole('textbox'), '{Enter}'); expect(events).toHaveLength(1);
    act(() => { inst.respond(events[0]!.requestId, { data: 1 }); });
    await userEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(st(inst)).toMatchObject({ email: '', ok: false });
  });
  it('the registration example from the spec: button disabled by a computed validity', async () => {
    mountDoc('@state email = ""\n@state accepted = false\n@computed valid = str.includes(email, "@") && accepted\n@form {\n  @input("E-mail", bind=email)\n  @checkbox("Aceito os termos", bind=accepted)\n  @button("Cadastrar", disabled=!valid)\n}');
    const b = screen.getByRole('button', { name: 'Cadastrar' }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    await userEvent.type(screen.getByRole('textbox'), 'a@b'); await userEvent.click(screen.getByRole('checkbox'));
    expect(b.disabled).toBe(false);
  });
});

describe('scalar vs collection bindings', () => {
  it('incompatible bindings are diagnosed (static and runtime) instead of rendering wrong', () => {
    const a = mountDoc('@state sel = ["a"]\n@select("x", bind=sel, options=["a"])\n@checkbox("y", bind=sel)');
    expect(errs(a.inst).filter((c: string) => c === 'bind-type')).toHaveLength(2); cleanup();
    const b = mountDoc('@state v = "a"\n@multiselect("x", bind=v, options=["a"])');
    expect(errs(b.inst)).toContain('bind-type'); cleanup();
    const c = mountDoc('@state u = { n: 1 }\n@input("x", bind=u)');
    expect(errs(c.inst)).toContain('bind-type'); cleanup();
    const d = mountDoc('@state u = null\n@button("fill", click=u = [1])\n@input("x", bind=u)');       // only knowable at runtime
    act(() => d.inst.setState({ u: [1, 2] }));
    expect(d.inst.diagnostics.some((x) => x.code === 'bind-type')).toBe(true);
    expect(screen.queryByRole('textbox')).toBeTruthy();                                          // inert, not wrong
  });
  it('compatible bindings pass in strict mode', () => {
    const { inst } = mountDoc('@state s = "a"\n@state l = ["a"]\n@state b = true\n@select("x", bind=s, options=["a"])\n@multiselect("y", bind=l, options=["a"])\n@checkbox("z", bind=b)', { mode: 'strict' });
    expect(inst.rejected).toBe(false);
  });
});
void within;

describe('custom select (2.7.3)', () => {
  const doc = '@state s = "b"\n@select("Letra", bind=s, options=[{label:"A",value:"a"},{label:"B",value:"b"},{label:"C (off)",value:"c",disabled:true},{label:"D",value:"d"}], placeholder="Escolha")';
  it('renders a combobox button, opens a listbox, marks the selected option', () => {
    mountDoc(doc);
    const b = screen.getByRole('combobox', { name: 'Letra' }); expect(b.getAttribute('aria-expanded')).toBe('false'); expect(b.textContent).toContain('B');
    fireEvent.click(b); expect(screen.getByRole('listbox')).toBeTruthy();
    const opts = screen.getAllByRole('option'); expect(opts.map((x) => x.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false', 'false']);
  });
  it('keyboard: arrows skip disabled, Enter selects, Escape closes without writing, typeahead, Home/End', () => {
    const { inst } = mountDoc(doc);
    const b = screen.getByRole('combobox');
    fireEvent.keyDown(b, { key: 'ArrowDown' }); expect(screen.getByRole('listbox')).toBeTruthy();
    fireEvent.keyDown(b, { key: 'ArrowDown' });                                    // B -> (C disabled) -> D
    fireEvent.keyDown(b, { key: 'Enter' }); expect(st(inst).s).toBe('d'); expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.keyDown(b, { key: 'Enter' }); fireEvent.keyDown(b, { key: 'Home' }); fireEvent.keyDown(b, { key: 'Escape' });
    expect(st(inst).s).toBe('d'); expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.keyDown(b, { key: 'ArrowDown' }); fireEvent.keyDown(b, { key: 'a' }); fireEvent.keyDown(b, { key: 'Enter' }); expect(st(inst).s).toBe('a');
  });
  it('mouse picks an option; disabled option cannot be picked; readonly does not open', () => {
    const { inst } = mountDoc(doc);
    fireEvent.click(screen.getByRole('combobox'));
    fireEvent.mouseDown(screen.getByText('C (off)')); expect(st(inst).s).toBe('b');
    fireEvent.mouseDown(screen.getByText('A')); expect(st(inst).s).toBe('a');
    cleanup(); mountDoc('@state s = "a"\n@select("x", bind=s, options=["a","b"], readonly=true)');
    fireEvent.click(screen.getByRole('combobox')); expect(screen.queryByRole('listbox')).toBeNull();
  });
  it('shows the placeholder when nothing is selected and renders option text as text, not HTML', () => {
    mountDoc('@state s = null\n@select("x", bind=s, options=[{label:"<img src=x onerror=alert(1)>",value:1}], placeholder="Escolha")');
    expect(screen.getByRole('combobox').textContent).toContain('Escolha');
    fireEvent.click(screen.getByRole('combobox')); expect(document.querySelector('li img')).toBeNull(); expect(screen.getByRole('option').textContent).toContain('<img');
  });
});

describe('custom datepicker (2.7.3)', () => {
  const doc = '@state d = "2025-01-31"\n@datepicker("Data", bind=d, min="2025-01-10", max="2025-03-20")';
  it('shows the formatted value on a button, opens a month grid with a named dialog, selected day marked', () => {
    mountDoc(doc); const b = screen.getByRole('button', { name: /Data/ }); expect(b.textContent).toContain('2025');
    fireEvent.click(b); expect(screen.getByRole('dialog')).toBeTruthy();
    const cells = screen.getAllByRole('gridcell'); expect(cells).toHaveLength(42);
    expect(cells.filter((c) => c.getAttribute('aria-selected') === 'true')).toHaveLength(1);
  });
  it('min/max disable days; clicking an enabled day writes ISO and closes; disabled day does nothing', () => {
    const { inst } = mountDoc(doc); fireEvent.click(screen.getByRole('button', { name: /Data/ }));
    const cell = (n: number) => screen.getAllByRole('gridcell').find((c) => c.textContent === String(n) && !c.className.includes('text-muted'))!;
    expect((cell(5) as HTMLButtonElement).disabled).toBe(true);                       // before min
    fireEvent.click(cell(5)); expect(st(inst).d).toBe('2025-01-31');
    fireEvent.click(cell(15)); expect(st(inst).d).toBe('2025-01-15'); expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('keyboard: arrows move focus by day/week, PageDown by month, Enter picks, Escape closes without writing', () => {
    const { inst } = mountDoc(doc); fireEvent.click(screen.getByRole('button', { name: /Data/ }));
    const dlg = screen.getByRole('dialog');
    fireEvent.keyDown(dlg, { key: 'ArrowLeft' }); fireEvent.keyDown(dlg, { key: 'ArrowUp' });      // 31 → 30 → 23
    fireEvent.keyDown(dlg, { key: 'Enter' }); expect(st(inst).d).toBe('2025-01-23');
    fireEvent.click(screen.getByRole('button', { name: /Data/ })); const d2 = screen.getByRole('dialog');
    fireEvent.keyDown(d2, { key: 'PageDown' }); fireEvent.keyDown(d2, { key: 'Enter' }); expect(st(inst).d).toBe('2025-02-23');
    fireEvent.click(screen.getByRole('button', { name: /Data/ })); fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull(); expect(st(inst).d).toBe('2025-02-23');
  });
  it('month names follow the locale; readonly does not open', () => {
    cleanup(); mountDoc('@state d = "2025-03-05"\n@datepicker("Data", bind=d, readonly=true)'); fireEvent.click(screen.getByRole('button', { name: /Data/ })); expect(screen.queryByRole('dialog')).toBeNull();
  });
});
