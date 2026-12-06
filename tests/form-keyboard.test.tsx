// @vitest-environment happy-dom
/** Phase 2.7.6.3.3 — form keyboard reliability. Enter submits only from single-line text-entry fields, never during IME composition (incl. WebKit's isComposing=false + keyCode=229),
 *  never again for a held key, never when handled, exactly once per intended action. NOTE: the composition events here are SYNTHETIC (KeyboardEvent init); real IME input is not exercised. */
import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { act, cleanup, mountDoc } from './helpers/dom';

afterEach(cleanup);
const st = (i: any) => i.runtime.snapshot().state;
const key = (el: Element, init: KeyboardEventInit & { keyCode?: number } = {}) => {
  const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...init });
  if (init.keyCode !== undefined) Object.defineProperty(ev, 'keyCode', { get: () => init.keyCode });
  act(() => { el.dispatchEvent(ev); }); return ev;
};
const FORM = (body: string, extra = '') => `@state n = 0\n@state s = ""\n@state t = ""\n@state v = 5\n@state pick = "a"\n@state on = false\n@form(submit=n++${extra}, submitText="Go") {\n${body}\n}\n`;

describe('IME composition', () => {
  const doc = () => mountDoc(FORM('  @input("S", bind=s)'));
  it('plain Enter submits once and cancels the native implicit submission', () => {
    const { inst } = doc(); const ev = key(screen.getByLabelText('S')); expect(st(inst).n).toBe(1); expect(ev.defaultPrevented).toBe(true);
  });
  it('isComposing=true (Chromium/Firefox): nothing runs', () => { const { inst } = doc(); key(screen.getByLabelText('S'), { isComposing: true }); expect(st(inst).n).toBe(0); });
  it('WebKit: isComposing=false + keyCode=229 (the Enter that confirms the composition): nothing runs', () => { const { inst } = doc(); key(screen.getByLabelText('S'), { isComposing: false, keyCode: 229 }); expect(st(inst).n).toBe(0); });
  it('after the composition the next real Enter (keyCode 13) submits exactly once', () => {
    const { inst } = doc(); const el = screen.getByLabelText('S');
    key(el, { keyCode: 229 }); expect(st(inst).n).toBe(0); key(el, { keyCode: 13 }); expect(st(inst).n).toBe(1);
  });
  it('compositionstart/compositionend events do not submit by themselves', () => {
    const { inst } = doc(); const el = screen.getByLabelText('S');
    fireEvent.compositionStart(el); fireEvent.compositionEnd(el, { data: 'あ' }); expect(st(inst).n).toBe(0);
  });
  it('combobox: an IME-confirming Enter does not pick an option; a plain Enter does, and never submits the form', () => {
    const { inst } = mountDoc(FORM('  @combobox("C", bind=pick, options=["a","b","c"])'));
    const el = screen.getByRole('combobox'); act(() => { el.focus(); }); fireEvent.click(el);
    fireEvent.keyDown(el, { key: 'ArrowDown' }); key(el, { isComposing: true }); key(el, { keyCode: 229 });
    expect(st(inst)).toMatchObject({ n: 0, pick: 'a' });
    key(el); expect(st(inst).n).toBe(0);
  });
});

describe('repeated keydown and handled events', () => {
  it('a held Enter (repeat=true) is one intent: 1 execution for 1 press + 5 repeats; the native submission is still cancelled', () => {
    const { inst } = mountDoc(FORM('  @input("S", bind=s)')); const el = screen.getByLabelText('S');
    key(el); for (let i = 0; i < 5; i++) expect(key(el, { repeat: true }).defaultPrevented).toBe(true); expect(st(inst).n).toBe(1);
  });
  it('separate presses are separate intents (3 presses = 3 runs)', () => {
    const { inst } = mountDoc(FORM('  @input("S", bind=s)')); const el = screen.getByLabelText('S'); key(el); key(el); key(el); expect(st(inst).n).toBe(3);
  });
  it('an already-handled event (defaultPrevented before the form sees it) does not submit', () => {
    const { inst, root } = mountDoc(FORM('  @input("S", bind=s)')); const el = screen.getByLabelText('S');
    root.addEventListener('keydown', (e) => e.preventDefault(), { capture: true }); key(el); expect(st(inst).n).toBe(0);
  });
  it('the action runs once even though the keydown bubbles through nested groups', () => {
    const { inst } = mountDoc(FORM('  @column {\n    @input("S", bind=s)\n  }')); key(screen.getByLabelText('S')); expect(st(inst).n).toBe(1);
  });
});

describe('Enter across controls inside a form (documented matrix)', () => {
  const run = (body: string, find: () => Element) => { const { inst } = mountDoc(FORM(body)); key(find()); return st(inst).n as number; };
  it.each([
    ['input text', '  @input("S", bind=s)', () => screen.getByLabelText('S'), 1],
    ['input email', '  @input("S", bind=s, type="email")', () => screen.getByLabelText('S'), 1],
    ['input password', '  @input("S", bind=s, type="password")', () => screen.getByLabelText('S'), 1],
    ['input number', '  @input("S", bind=s, type="number")', () => screen.getByLabelText('S'), 1],
    ['textarea', '  @textarea("S", bind=t)', () => screen.getByLabelText('S'), 0],
    ['slider (never, in every engine)', '  @slider("S", min=0, max=10, bind=v)', () => document.querySelector('input[type=range], [role=slider]')!, 0],
    ['combobox (closed)', '  @combobox("C", bind=pick, options=["a","b"])', () => screen.getByRole('combobox'), 0],
    ['select', '  @select("S", bind=pick, options=["a","b"])', () => (document.querySelector('select, [role=combobox], button[aria-haspopup]'))!, 0],
    ['switch', '  @switch("S", bind=on)', () => screen.getByRole('switch'), 0],
  ] as const)('%s → %i run(s)', (_n, body, find, want) => { expect(run(body, find)).toBe(want); });
  it('a button inside the form: Enter on it is the button’s own click, not an extra form submit', () => {
    const { inst } = mountDoc(FORM('  @button("B", click=s = "x")')); key(screen.getByRole('button', { name: 'B' })); expect(st(inst).n).toBe(0);
  });
});

describe('gates preserved', () => {
  it('valid=false, disabled and loading block Enter', () => {
    for (const extra of [', valid=false', ', disabled=true', ', loading=true']) { cleanup(); const { inst } = mountDoc(FORM('  @input("S", bind=s)', extra)); const el = screen.getByLabelText('S'); key(el); expect(st(inst).n).toBe(0); }
  });
  it('a nested form: Enter (and IME / repeat) reach ONLY the innermost submit, once', () => {
    const { inst } = mountDoc('@state o = 0\n@state i = 0\n@state a = ""\n@state b = ""\n@form(submit=o++, submitText="Outer") {\n  @input("A", bind=a)\n  @form(submit=i++, submitText="Inner") {\n    @input("B", bind=b)\n  }\n}\n');
    const B = screen.getByLabelText('B'); key(B, { keyCode: 229 }); key(B, { isComposing: true }); expect(st(inst)).toMatchObject({ o: 0, i: 0 });
    key(B); key(B, { repeat: true }); expect(st(inst)).toMatchObject({ o: 0, i: 1 });
    const A = screen.getByLabelText('A'); key(A, { keyCode: 229 }); expect(st(inst).o).toBe(0); key(A); expect(st(inst)).toMatchObject({ o: 1, i: 1 });
  });
});
