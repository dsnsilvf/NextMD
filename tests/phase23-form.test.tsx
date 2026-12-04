// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { cleanup, act, mountDoc } from './helpers/dom';

afterEach(cleanup);
const SRC = (dis: string) => `@state d = ${dis}
@state name = "a"
@state n = 0
@state agree = false
@form(disabled=d, submit=n = n + 1) {
  @input("Nome", bind=name)
  @checkbox("ok", bind=agree)
  @row {
    @button("inc", click=n = n + 1)
  }
  @modal(open=true, title="m") {
    @button("deep", click=n = n + 10)
  }
}
n={{n}}`;

describe('@form disabled is semantic', () => {
  it('every descendant control (any depth, through containers and overlays) is disabled and inert', async () => {
    const m = mountDoc(SRC('true'));
    const u = userEvent.setup();
    const input = m.container.querySelector('input[type=text], input:not([type])') as HTMLInputElement;
    expect(input.disabled).toBe(true);
    for (const b of Array.from(m.container.querySelectorAll('button'))) if (/inc|deep/.test(b.textContent ?? '')) { expect((b as HTMLButtonElement).disabled).toBe(true); await u.click(b); }
    await act(async () => { await u.type(input, 'zzz'); });
    expect(m.inst.runtime.snapshot().state.n).toBe(0);
    expect(m.inst.runtime.snapshot().state.name).toBe('a');
  });
  it('enabling again restores them (cache keyed on the inherited lock) and it never leaks outside the form', async () => {
    const m = mountDoc(SRC('true'));
    const out = () => (m.container.querySelector('.nmd-root')!.textContent ?? '');
    expect(out()).toContain('n=0');
    act(() => { m.inst.runtime.store.set('d', false); });
    const u = userEvent.setup();
    const inc = Array.from(m.container.querySelectorAll('button')).find((b) => /inc/.test(b.textContent ?? ''))! as HTMLButtonElement;
    expect(inc.disabled).toBe(false);
    await u.click(inc);
    expect(m.inst.runtime.snapshot().state.n).toBe(1);
    act(() => { m.inst.runtime.store.set('d', true); });
    const inc2 = Array.from(m.container.querySelectorAll('button')).find((b) => /inc/.test(b.textContent ?? ''))! as HTMLButtonElement;
    expect(inc2.disabled).toBe(true);
  });
  it('a sibling outside the form is unaffected', () => {
    const m = mountDoc('@form(disabled=true) {\n  @button("in", click=x = 1)\n}\n@button("out", click=x = 1)\n@state x = 0');
    const bs = Array.from(m.container.querySelectorAll('button')) as HTMLButtonElement[];
    expect(bs.find((b) => /in/.test(b.textContent ?? ''))!.disabled).toBe(true);
    expect(bs.find((b) => /out/.test(b.textContent ?? ''))!.disabled).toBe(false);
  });
});

describe('tabs / accordions', () => {
  const click = async (el: Element) => { await act(async () => { await userEvent.setup().click(el); }); };
  const tabBtn = (c: HTMLElement, t: string) => Array.from(c.querySelectorAll('[role=tab]')).find((b) => b.textContent === t)!;
  it('a tab bound by id keeps its identity when tabs are reordered or inserted, and writes the id', async () => {
    const m = mountDoc('@state cur = "b"\n@tabs(bind=cur) {\n  @tab("Um", id="a") {\n    A\n  }\n  @tab("Dois", id="b") {\n    B\n  }\n}');
    expect(m.container.querySelector('[role=tabpanel]')!.textContent?.trim()).toBe('B');
    await click(tabBtn(m.container, 'Um'));
    expect(m.inst.runtime.snapshot().state.cur).toBe('a');
    // title edited by a patch: the id still selects the same tab
    const m2 = mountDoc('@state cur = "b"\n@tabs(bind=cur) {\n  @tab("Novo", id="z") {\n    Z\n  }\n  @tab("Renomeada", id="b") {\n    B2\n  }\n}');
    expect(m2.container.querySelector('[role=tabpanel]')!.textContent?.trim()).toBe('B2');
    const tab = m2.container.querySelector('[role=tab][aria-selected=true]')!;
    expect(m2.container.querySelector('[role=tabpanel]')!.getAttribute('aria-labelledby')).toBe(tab.id);
    expect(tab.getAttribute('aria-controls')).toBe(m2.container.querySelector('[role=tabpanel]')!.id);
  });
  it('@accordions: single-open by default, multiple on request, bound state, standalone accordions unaffected', async () => {
    const one = mountDoc('@state o = null\n@accordions(bind=o) {\n  @accordion("A", id="a") {\n    aa\n  }\n  @accordion("B", id="b") {\n    bb\n  }\n}');
    const sums = () => Array.from(one.container.querySelectorAll('summary')) as HTMLElement[];
    await click(sums()[0]!); expect(one.inst.runtime.snapshot().state.o).toBe('a');
    await click(sums()[1]!); expect(one.inst.runtime.snapshot().state.o).toBe('b');
    expect((one.container.querySelectorAll('details')[0] as HTMLDetailsElement).open).toBe(false);
    await click(sums()[1]!); expect(one.inst.runtime.snapshot().state.o).toBe(null);
    const many = mountDoc('@state o = []\n@accordions(multiple=true, bind=o) {\n  @accordion("A", id="a") {\n    aa\n  }\n  @accordion("B", id="b") {\n    bb\n  }\n}');
    const ms = Array.from(many.container.querySelectorAll('summary')) as HTMLElement[];
    await click(ms[0]!); await click(ms[1]!);
    expect(many.inst.runtime.snapshot().state.o).toEqual(['a', 'b']);
    await click(ms[0]!); expect(many.inst.runtime.snapshot().state.o).toEqual(['b']);
    const free = mountDoc('@accordion("Solo", open=true) {\n  x\n}');
    expect((free.container.querySelector('details') as HTMLDetailsElement).open).toBe(true);
  });
});
