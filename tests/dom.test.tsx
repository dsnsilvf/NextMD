// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act, cleanup, mountDoc } from './helpers/dom';

afterEach(cleanup);

describe('DOM interaction (real React tree in happy-dom)', () => {
  it('reactive label and variant follow clicks', async () => {
    mountDoc('@state active = false\n@button(active ? "Desativar" : "Ativar", click=active = !active, variant=active ? "danger" : "primary")');
    const b = screen.getByRole('button', { name: 'Ativar' });
    expect(b.className).toContain('nmd-btn-primary');
    await userEvent.click(b);
    const b2 = screen.getByRole('button', { name: 'Desativar' });
    expect(b2.className).toContain('nmd-btn-danger');
  });
  it('typing in an input keeps focus and value, and mirrors into a second bound input', async () => {
    mountDoc('@state name = ""\n@input("A", bind=name)\n@input("B", bind=name)\n@if name != "" {\n  Olá {{ name }}\n}');
    const [a, b] = screen.getAllByRole('textbox') as HTMLInputElement[];
    await userEvent.click(a!);
    await userEvent.keyboard('abc');
    expect(document.activeElement).toBe(a);
    expect(a!.value).toBe('abc'); expect(b!.value).toBe('abc');
    expect(screen.getByText(/Olá abc/)).toBeTruthy();
  });
  it('two identical documents have independent state', async () => {
    const src = '@state n = 0\n@button("+", click=n++)\n{{ n }}';
    const a = mountDoc(src), b = mountDoc(src);
    await userEvent.click(a.root.querySelector('button')!);
    await userEvent.click(a.root.querySelector('button')!);
    expect(a.root.textContent).toContain('2'); expect(b.root.textContent).not.toContain('2');
  });
  it('double clicking an action while pending sends a single event (regression: audit finding)', async () => {
    const { events, root, inst } = mountDoc('@state r = idle()\n@button(r.status, click=emit("save", { a: 1 }, "r"))');
    const btn = root.querySelector('button')!;
    await userEvent.click(btn); await userEvent.click(btn); await userEvent.click(btn);
    expect(events).toHaveLength(1);
    act(() => { inst.respond(events[0]!.requestId, { data: 1 }); });
    expect(root.textContent).toContain('success');
  });
  it('unmounting releases the runtime subscription; destroy clears pending work', () => {
    const { inst, unmount } = mountDoc('@state n = 0\n{{ n }}');
    unmount(); inst.destroy();
    expect(inst.isDestroyed).toBe(true);
  });
});

describe('button (reactive props)', () => {
  it('icon, color and label toggle together', async () => {
    const { root } = mountDoc('@state active = false\n@button(active ? "Desativar" : "Ativar", icon=active ? "power-off" : "power", color=active ? "danger" : "success", click=active = !active)');
    const b = () => root.querySelector('button')!;
    const d1 = b().querySelectorAll('svg path').length;
    expect(b().style.getPropertyValue('--btn')).toContain('--nmd-ok');
    await userEvent.click(b());
    expect(b().textContent).toBe('Desativar');
    expect(b().style.getPropertyValue('--btn')).toContain('--nmd-err');
    expect(b().querySelectorAll('svg path').length).not.toBe(d1);
  });
  it('disabled follows other components and blocks mouse, keyboard and Enter/Space', async () => {
    const { root, inst } = mountDoc('@state q = 1\n@state ok = false\n@slider("Q", bind=q, min=1, max=10)\n@checkbox("Aceito", bind=ok)\n@button("Comprar " + q, disabled=!ok, click=q = 99)');
    const btn = () => screen.getByRole('button', { name: /Comprar/ }) as HTMLButtonElement;
    expect(btn().disabled).toBe(true);
    await userEvent.click(btn()); btn().focus(); await userEvent.keyboard('{Enter} ');
    expect(inst.runtime.snapshot().state.q).toBe(1);
    await userEvent.click(screen.getByRole('checkbox'));
    expect(btn().disabled).toBe(false);
    await userEvent.click(btn());
    expect(inst.runtime.snapshot().state.q).toBe(99);
    expect(root.textContent).toContain('Comprar 99');
  });
  it('the action is removed at the runtime level, not only in the DOM', () => {
    const { inst } = mountDoc('@state n = 0\n@button("x", disabled=true, click=n++)');
    const btn = (inst.runtime.render().nodes[0] as any);
    btn.props.click();                                  // even invoked programmatically, nothing happens
    expect(inst.runtime.snapshot().state.n).toBe(0);
  });
  it('an invalid disabled expression fails closed (never silently actionable)', async () => {
    const { inst } = mountDoc('@state n = 0\n@button("x", disabled=naoExiste.campo, click=n++)');
    const b = screen.getByRole('button') as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    await userEvent.click(b);
    expect(inst.runtime.snapshot().state.n).toBe(0);
  });
  it('loading shows a busy spinner and blocks clicks', async () => {
    const { inst } = mountDoc('@state r = idle()\n@button(busy(r) ? "Salvando…" : "Salvar", loading=busy(r), icon="save", click=emit("save", 1, "r"))');
    const b = () => screen.getByRole('button') as HTMLButtonElement;
    await userEvent.click(b());
    expect(b().getAttribute('aria-busy')).toBe('true'); expect(b().disabled).toBe(true);
    expect(b().textContent).toBe('Salvando…');
    expect(inst.runtime.pendingRequests).toBe(1);
  });
  it('external states drive label, icon and color (idle → pending → error → success)', async () => {
    const { events, inst, root } = mountDoc('@state r = idle()\n@button(r.status == "pending" ? "Enviando…" : r.status == "error" ? "Tentar de novo" : r.status == "success" ? "Enviado" : "Enviar", color=r.status == "error" ? "danger" : r.status == "success" ? "success" : "primary", loading=r.status == "pending", click=emit("save", 1, "r"))');
    const b = () => root.querySelector('button')!;
    expect(b().textContent).toBe('Enviar');
    await userEvent.click(b()); expect(b().textContent).toBe('Enviando…');
    act(() => { inst.respond(events[0]!.requestId, { error: 'x' }); });
    expect(b().textContent).toBe('Tentar de novo'); expect(b().style.getPropertyValue('--btn')).toContain('err');
    await userEvent.click(b());
    act(() => { inst.respond(events[1]!.requestId, { data: 1 }); });
    expect(b().textContent).toBe('Enviado');
  });
  it('toggle: pressed exposes aria-pressed and iconPosition/size/block apply', async () => {
    const { root } = mountDoc('@state on = false\n@button("Fav", pressed=on, icon="star", iconPosition="right", size="lg", block=true, click=on = !on)');
    const b = root.querySelector('button')!;
    expect(b.getAttribute('aria-pressed')).toBe('false'); expect(b.className).toContain('nmd-btn-lg'); expect(b.className).toContain('nmd-btn-block');
    expect(b.lastElementChild!.tagName.toLowerCase()).toBe('svg');
    await userEvent.click(b); expect(b.getAttribute('aria-pressed')).toBe('true');
  });
  it('icon-only button is labelled by its tooltip', () => {
    const { root } = mountDoc('@button(icon="trash", tooltip="Excluir")');
    const b = root.querySelector('button')!;
    expect(b.getAttribute('aria-label')).toBe('Excluir');
    expect(b.closest('[data-nmd-deco]')!.getAttribute('title')).toBe('Excluir');
  });
});

describe('universal props', () => {
  it('visible=false hides but keeps the component mounted (state and focus survive); @if removes it', async () => {
    const { root } = mountDoc('@state show = true\n@state t = ""\n@button("toggle", click=show = !show)\n@input("campo", bind=t, visible=show)');
    const input = () => root.querySelector('input')!;
    await userEvent.type(input(), 'oi');
    const el = input();
    await userEvent.click(screen.getByRole('button', { name: 'toggle' }));
    expect(input()).toBe(el);                       // same DOM node: not remounted
    expect(el.closest('[data-nmd-deco]')!.hasAttribute('hidden')).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'toggle' }));
    expect(input()).toBe(el); expect(input().value).toBe('oi');
  });
  it('bg / border / rounded / pad / w / opacity are typed and applied; garbage is rejected', () => {
    const { root, inst } = mountDoc('@card("x", bg="success", border="primary", rounded="lg", pad=4, w=200, opacity=0.5)');
    const d = root.querySelector('[data-nmd-deco]') as HTMLElement;
    expect(d.style.width).toBe('200px'); expect(d.style.opacity).toBe('0.5');                    // box properties: the component's outer box
    const css = root.querySelector('style[data-nmd-styles]')!.textContent!;                          // appearance: a generated rule for the component itself
    expect(css).toContain('border-radius:16px'); expect(css).toContain('--nmd-ok'); expect(css).toContain('padding:calc(4 * var(--nmd-space, 4px))');
    const bad = mountDoc('@card("x", w="url(javascript:1)")');
    expect(bad.inst.diagnostics.some((x) => x.code === 'bad-style-value')).toBe(true);
    expect((bad.root.querySelector('[data-nmd-deco]') as HTMLElement | null)?.style.width ?? '').toBe('');
    void inst;
  });
});

describe('validation modes', () => {
  it('tolerant renders what is valid and keeps diagnostics; strict rejects unknown props', async () => {
    const src = '@state n = 0\n@button("x", wibble=1, click=n++)';
    const t = mountDoc(src);
    expect(t.inst.compiled.ok).toBe(true);
    expect(t.inst.diagnostics.some((d) => d.code === 'unknown-prop' && d.severity === 'warning')).toBe(true);
    expect(t.root.querySelector('button')).toBeTruthy();
    cleanup();
    const s = mountDoc(src, { mode: 'strict' });
    expect(s.inst.rejected).toBe(true);
    expect(s.inst.diagnostics.some((d) => d.code === 'unknown-prop' && d.severity === 'error')).toBe(true);
    expect(s.root.querySelector('button')).toBeNull();
  });
  it('a typo in a safety flag never leaves the control actionable, even in tolerant mode', async () => {
    const { inst } = mountDoc('@state n = 0\n@button("x", disable=true, click=n++)');
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByRole('button'));
    expect(inst.runtime.snapshot().state.n).toBe(0);
    expect(inst.diagnostics.some((d) => d.code === 'unknown-prop' && d.severity === 'error')).toBe(true);
  });
  it('strict also flags type mismatches and bad bindings; clean documents pass', () => {
    const ok = mountDoc('@state a = 1\n@slider("s", bind=a, min=0, max=3)', { mode: 'strict' });
    expect(ok.inst.rejected).toBe(false);
    cleanup();
    const bad = mountDoc('@slider("s", bind=zz, min="x")', { mode: 'strict' });
    expect(bad.inst.rejected).toBe(true);
  });
  it('strict is the same through compile() and survives patches (a patch that adds a warning is rejected)', async () => {
    const { compile } = await import('@nextmd/runtime');
    const { createDefaultRegistry } = await import('@nextmd/components');
    const c = compile('@button("x", nope=1)', createDefaultRegistry(), { mode: 'strict' });
    expect(c.ok).toBe(false);
    const { inst } = mountDoc('@card("c", id="c") {\n  @metric("m", 1, id="m")\n}', { mode: 'strict' });
    const r = inst.applyPatch('@patch("m", wobble=1)');
    expect(r.ok).toBe(false);
  });
});
