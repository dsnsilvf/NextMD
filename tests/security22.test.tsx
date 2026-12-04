// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cleanup, mountDoc } from './helpers/dom';

afterEach(cleanup);

describe('Phase 2.2 security surface', () => {
  it('universal color/size props reject CSS injection', () => {
    const { root, inst } = mountDoc('@card("x", bg="red; background:url(https://evil.test/x)", border="expression(alert(1))", w="100px; position:fixed")');
    const style = ((root.querySelector('[data-nmd-deco]') as HTMLElement | null)?.getAttribute('style') ?? '') + (root.querySelector('style')?.textContent ?? '');
    expect(style).not.toContain('evil'); expect(style).not.toContain('expression'); expect(style).not.toContain('position');
    expect(inst.diagnostics.some((d) => d.code === 'bad-style-value' || d.code === 'bad-prop' || d.code === 'invalid-color')).toBe(true);
  });
  it('tooltip, labels, options and errors are text, never HTML', async () => {
    const { root } = mountDoc('@state o = [{ label: "<img src=x onerror=alert(1)>", value: 1 }]\n@button("<b>x</b>", tooltip="<script>alert(1)</script>")\n@select("<i>s</i>", options=o, bind=v, error="<u>bad</u>")\n@state v = 1');
    expect(root.querySelector('script')).toBeNull(); expect(root.querySelector('img')).toBeNull(); expect(root.querySelector('b')).toBeNull(); expect(root.querySelector('u')).toBeNull();
    expect(root.textContent).toContain('<b>x</b>');
  });
  it('prototype-polluting keys never reach lists, groups or updates', () => {
    const { inst } = mountDoc('@state xs = [{ id: 1 }]\n@state out = null\n@button("a", click=out = list.groupBy(xs, "__proto__"))\n@button("b", click=out = list.update(xs, "id", 1, { constructor: 1 }))');
    const btns = screen.getAllByRole('button');
    btns[0]!.click(); btns[1]!.click();
    expect(({} as any).polluted).toBeUndefined();
    expect(inst.diagnostics.some((d) => d.severity === 'error')).toBe(true);
  });
  it('a binding parameter can only reach @state of the same document, never a value or loop variable', () => {
    const a = mountDoc('@component C(v: binding) {\n  @button("x", click=v = 1)\n}\n@for x in [1, 2] {\n  @C(x)\n}');
    expect(a.inst.diagnostics.some((d) => d.code === 'bad-binding')).toBe(true);
  });
  it('an action parameter cannot smuggle an external action past a disabled button', async () => {
    const { events } = mountDoc('@component Go(a: action) {\n  @button("go", click=a, disabled=true)\n}\n@state r = idle()\n@Go(emit("x", 1, "r"))');
    await userEvent.click(screen.getByRole('button', { name: 'go' }));
    expect(events).toHaveLength(0);
  });
  it('emit options are validated: unknown keys, bad policy and huge timeouts are rejected', () => {
    for (const bad of ['{ policy: "x" }', '{ timeout: 99999999 }', '{ other: 1 }', '5']) {
      const { events, inst } = mountDoc(`@state r = idle()\n@button("go", click=emit("a", 1, "r", ${bad}))`);
      screen.getByRole('button', { name: 'go' }).click();
      expect(events).toHaveLength(0); expect(inst.diagnostics.some((d) => d.code === 'bad-event')).toBe(true);
      cleanup();
    }
  });
  it('capabilities still apply to the new components (basic profile degrades interactive ones)', () => {
    const { root } = mountDoc('@state o = ["a"]\n@multiselect("x", bind=o, options=["a"])\n@dropdown("m") {\n  @item("i")\n}', { capabilities: 'basic' });
    expect(root.querySelector('[role=combobox]')).toBeNull(); expect(root.querySelector('[aria-haspopup]')).toBeNull();
  });
  it('rate limiting and payload sanitization still protect the host from controls that emit', async () => {
    const { events } = mountDoc('@state n = 0\n@button("go", click=emit("a", { big: n }))', { maxEventsPerSecond: 3 });
    for (let i = 0; i < 10; i++) await userEvent.click(screen.getByRole('button', { name: 'go' }));
    expect(events.length).toBeLessThanOrEqual(3);
  });
});
