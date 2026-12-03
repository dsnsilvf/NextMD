// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { cleanup, act, mountDoc } from './helpers/dom';

afterEach(cleanup);
const SRC = (dis: string) => `@state d = ${dis}
@state name = "a"
@state n = 0
@state agree = false
@form(disabled=d, submit=n = n + 1)
  @input("Nome", bind=name)
  @checkbox("ok", bind=agree)
  @row
    @button("inc", click=n = n + 1)
  @modal(open=true, title="m")
    @button("deep", click=n = n + 10)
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
    const m = mountDoc('@form(disabled=true)\n  @button("in", click=x = 1)\n@button("out", click=x = 1)\n@state x = 0');
    const bs = Array.from(m.container.querySelectorAll('button')) as HTMLButtonElement[];
    expect(bs.find((b) => /in/.test(b.textContent ?? ''))!.disabled).toBe(true);
    expect(bs.find((b) => /out/.test(b.textContent ?? ''))!.disabled).toBe(false);
  });
});
