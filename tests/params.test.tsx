// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cleanup, mountDoc } from './helpers/dom';
import { parse } from '@nextmd/parser';

afterEach(cleanup);
const errs = (inst: any) => inst.diagnostics.filter((d: any) => d.severity === 'error').map((d: any) => d.code);

describe('component parameters: binding and action', () => {
  const COUNTER = '@component Counter(value: binding, step: number = 1) {\n  @row {\n    @button("-", click=value -= step)\n    @heading(value)\n    @button("+", click=value += step)\n  }\n}\n';
  it('parses typed parameters', () => {
    const d = parse('@component C(a: binding, b: action, c: number = 2, d) {\n  x\n}').document.children[0] as any;
    expect(d.params.map((p: any) => p.type)).toEqual(['binding', 'action', 'number', undefined]);
    expect(parse('@component C(a: nope) {\n  x\n}').diagnostics.length).toBeGreaterThan(0);
  });
  it('a binding keeps pointing at the caller state (read and write)', async () => {
    const { inst, root } = mountDoc(COUNTER + '@state quantity = 5\n@state other = 100\n@Counter(quantity, 2)\n@Counter(other)\n{{ quantity }}/{{ other }}');
    expect(errs(inst)).toEqual([]);
    const plus = screen.getAllByRole('button', { name: '+' });
    await userEvent.click(plus[0]!); await userEvent.click(plus[0]!); await userEvent.click(plus[1]!);
    expect(inst.runtime.snapshot().state).toMatchObject({ quantity: 9, other: 101 });
    expect(root.textContent).toContain('9/101');
  });
  it('bindings reach into nested paths and list items, and can be forwarded through components', async () => {
    const { inst } = mountDoc(COUNTER + '@component Wrap(v: binding) {\n  @Counter(v)\n}\n@state items = [{ n: 1 }, { n: 10 }]\n@for i, it in items {\n  @Wrap(items[i].n)\n}');
    expect(errs(inst)).toEqual([]);
    await userEvent.click(screen.getAllByRole('button', { name: '+' })[1]!);
    expect(inst.runtime.snapshot().state.items).toEqual([{ n: 1 }, { n: 11 }]);
  });
  it('actions are not executed while evaluating parameters; they run when triggered, in the caller scope', async () => {
    const { inst } = mountDoc('@component ActionButton(label, act: action, off) {\n  @button(label, click=act, disabled=off)\n}\n@state count = 0\n@ActionButton("Incrementar", count++, false)\n@ActionButton("Decrementar", count--, count <= 0)');
    expect(errs(inst)).toEqual([]);
    expect(inst.runtime.snapshot().state.count).toBe(0);              // rendering ran nothing
    const [inc, dec] = [screen.getByRole('button', { name: 'Incrementar' }), screen.getByRole('button', { name: 'Decrementar' })] as HTMLButtonElement[];
    expect(dec!.disabled).toBe(true);
    await userEvent.click(inc!); await userEvent.click(inc!);
    expect(inst.runtime.snapshot().state.count).toBe(2);
    expect(dec!.disabled).toBe(false);
    await userEvent.click(dec!);
    expect(inst.runtime.snapshot().state.count).toBe(1);
  });
  it('an action parameter may be a list/conditional of actions and an emit', async () => {
    const { inst, events } = mountDoc('@component Go(a: action) {\n  @button("go", click=a)\n}\n@state n = 0\n@state r = idle()\n@Go([n = 5, emit("saved", { n: n }, "r")])');
    await userEvent.click(screen.getByRole('button'));
    expect(inst.runtime.snapshot().state.n).toBe(5);
    expect(events[0]!.name).toBe('saved');
  });
  it('value parameters are read-only and typed', () => {
    const a = mountDoc('@component C(v) {\n  @button("x", click=v = 2)\n}\n@state s = 1\n@C(s)');
    expect(errs(a.inst)).toContain('assign-not-state'); cleanup();
    const b = mountDoc('@component C(n: number) {\n  {{ n }}\n}\n@C("texto")');
    expect(errs(b.inst)).toContain('type-mismatch'); cleanup();
    const c = mountDoc('@component C(n: number) {\n  {{ n }}\n}\n@state s = "t"\n@C(s)');
    expect(c.inst.diagnostics.some((d) => d.code === 'bad-param')).toBe(true);
  });
  it('invalid references produce clear diagnostics', () => {
    const a = mountDoc('@component C(v: binding) {\n  {{ v }}\n}\n@state s = 1\n@C(s + 1)');
    expect(errs(a.inst)).toContain('bad-binding'); cleanup();
    const b = mountDoc('@component C(v: binding) {\n  {{ v }}\n}\n@for x in [1,2] {\n  @C(x)\n}');
    expect(errs(b.inst)).toContain('bad-binding'); cleanup();
    const c = mountDoc('@component C(a: action) {\n  {{ a }}\n}\n@state s = 1\n@C(s++)');
    expect(errs(c.inst)).toContain('action-as-value'); cleanup();
    const d = mountDoc('@component C(v: binding) {\n  {{ v }}\n}\n@C()');
    expect(d.inst.diagnostics.some((x) => x.code === 'missing-arg')).toBe(true);
  });
  it('selective updates still work: only the component using the changed state re-renders', async () => {
    const { inst } = mountDoc(COUNTER + '@state a = 1\n@state b = 1\n@Counter(a)\n@Counter(b)');
    const r1 = inst.runtime.render().nodes;
    await userEvent.click(screen.getAllByRole('button', { name: '+' })[0]!);
    const r2 = inst.runtime.render().nodes;
    expect(r1.map((n, i) => n === r2[i])).toEqual([false, true]);
  });
  it('documents stay isolated and a binding cannot reach another document', async () => {
    const src = COUNTER + '@state q = 0\n@Counter(q)';
    const a = mountDoc(src); const b = mountDoc(src);
    await userEvent.click(a.root.querySelectorAll('button')[1]!);
    expect(a.inst.runtime.snapshot().state.q).toBe(1); expect(b.inst.runtime.snapshot().state.q).toBe(0);
  });
});
