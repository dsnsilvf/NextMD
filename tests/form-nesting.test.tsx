// @vitest-environment happy-dom
/** Phase 2.7.6.2.5.1 — form runtime closure: nested @form (valid HTML, exactly-once actions), single reachable renderer, ordinary forms unchanged. */
import { afterEach, describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act, cleanup, mountDoc } from './helpers/dom';
import { extraRenderers } from '../packages/renderer-react/src/extra';
import { controlRenderers } from '../packages/renderer-react/src/controls';
import { defaultRenderers } from '../packages/renderer-react/src/NextMDView';
import { layoutRenderers } from '../packages/renderer-react/src/layout';
import { overlayRenderers } from '../packages/renderer-react/src/overlays';

afterEach(cleanup);
const st = (i: any) => i.runtime.snapshot().state;
const btn = (n: string) => screen.getByRole('button', { name: n }) as HTMLButtonElement;
const NEST = '@state o = 0\n@state i = 0\n@state a = ""\n@state b = ""\n@form(submit=o++, submitText="Outer", reset=[a = ""], resetText="OReset") {\n  @input("A", bind=a)\n  @form(submit=i++, submitText="Inner", reset=[b = ""], resetText="IReset", valid=len(b) > 0) {\n    @input("B", bind=b)\n  }\n}';

describe('legacy form renderer', () => {
  it('is unreachable: every renderer map resolves `form` to controls.tsx, and no other map defines it', () => {
    expect(extraRenderers.form).toBe(controlRenderers.form); expect(defaultRenderers.form).toBe(controlRenderers.form);
    expect(layoutRenderers.form).toBeUndefined(); expect(overlayRenderers.form).toBeUndefined();
  });
});

describe('nested @form', () => {
  it('renders valid HTML: exactly one <form>, the inner one is a group', () => {
    const { root } = mountDoc(NEST);
    expect(root.querySelectorAll('form')).toHaveLength(1); expect(root.querySelector('form form')).toBeNull();
    expect(within(root.querySelector('form')!).getAllByRole('group').length).toBeGreaterThan(0);
  });
  it('inner button and inner Enter run ONLY the inner submit, once per interaction (gated by its own valid)', async () => {
    const { inst } = mountDoc(NEST);
    expect(btn('Inner').disabled).toBe(true);
    await userEvent.type(screen.getByLabelText('B'), '{Enter}'); expect(st(inst)).toMatchObject({ o: 0, i: 0 });   // inner invalid: nothing runs, outer neither
    await userEvent.type(screen.getByLabelText('B'), 'x'); expect(btn('Inner').disabled).toBe(false);
    await userEvent.click(btn('Inner')); expect(st(inst)).toMatchObject({ o: 0, i: 1 });
    await userEvent.type(screen.getByLabelText('B'), '{Enter}'); expect(st(inst)).toMatchObject({ o: 0, i: 2 });
    await userEvent.click(btn('IReset')); expect(st(inst).b).toBe(''); expect(st(inst).a).toBe('');   // inner reset leaves the outer fields alone
  });
  it('outer button and outer-field Enter run ONLY the outer submit, once', async () => {
    const { inst } = mountDoc(NEST);
    await userEvent.type(screen.getByLabelText('A'), 'q{Enter}'); expect(st(inst)).toMatchObject({ o: 1, i: 0 });
    await userEvent.click(btn('Outer')); expect(st(inst)).toMatchObject({ o: 2, i: 0 });
    await userEvent.click(btn('OReset')); expect(st(inst).a).toBe('');
  });
  it('a disabled / loading outer form also blocks the inner one', async () => {
    const { inst } = mountDoc('@state i = 0\n@form(disabled=true, submit=i += 10) {\n  @form(submit=i++, submitText="Inner") {\n    @input("B", bind=i)\n  }\n}');
    expect(btn('Inner').disabled).toBe(true); await userEvent.click(btn('Inner')); expect(st(inst).i).toBe(0);
  });
  it('the diagnostic stays, and says what the runtime does', () => {
    const { inst } = mountDoc(NEST);
    const d = [...inst.diagnostics, ...inst.runtime.render().diagnostics].find((x: any) => x.code === 'nested-form')!; expect(d.severity).toBe('warning'); expect(d.message).toContain('innermost'); expect(d.hint).toContain('@column');
  });
});

describe('ordinary forms are unchanged and fire exactly once per interaction', () => {
  it('button + Enter + validation + loading + disabled + reset, counting executions', async () => {
    const { inst, events } = mountDoc('@state s = ""\n@state n = 0\n@state r = idle()\n@form(submit=[n++, emit("go", {}, "r")], valid=len(s) > 0, loading=busy(r), reset=[s = ""], submitText="Go", resetText="Clear") {\n  @input("S", bind=s)\n}');
    const go = () => btn('Go');
    expect(go().disabled).toBe(true); await userEvent.type(screen.getByRole('textbox'), '{Enter}'); expect(st(inst).n).toBe(0);
    await userEvent.type(screen.getByRole('textbox'), 'x'); expect(go().disabled).toBe(false);
    await userEvent.click(go()); expect(st(inst).n).toBe(1); expect(events).toHaveLength(1); expect(go().disabled).toBe(true);   // loading
    await userEvent.type(screen.getByRole('textbox'), '{Enter}'); expect(st(inst).n).toBe(1);
    act(() => { inst.respond(events[0]!.requestId, { data: 1 }); });
    await userEvent.type(screen.getByRole('textbox'), '{Enter}'); expect(st(inst).n).toBe(2); expect(events).toHaveLength(2);
    act(() => { inst.respond(events[1]!.requestId, { data: 2 }); });
    await userEvent.click(btn('Clear')); expect(st(inst).s).toBe('');
  });
  it('a @form inside a @column/@card (not inside another form) is still a real <form>', () => {
    const { root } = mountDoc('@state n = 0\n@card("c") {\n  @form(submit=n++) {\n    @input("x", bind=n)\n  }\n}\n@form(submit=n++) {\n  @input("y", bind=n)\n}');
    expect(root.querySelectorAll('form')).toHaveLength(2);
  });
});
