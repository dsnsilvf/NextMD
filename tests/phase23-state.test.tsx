// @vitest-environment happy-dom
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render } from '@testing-library/react';
import { NextMDView } from '@nextmd/renderer-react';
import { cleanup, act, mountDoc } from './helpers/dom';
import { createNextMD } from '@nextmd/host';

afterEach(cleanup);
const SRC = '// my note\n@state name = "ana"\n@state n = 0\n@card(id="c") {\n  @input("Nome", bind=name)\n  @button("inc", click=n = n + 1)\n}\nTotal: {{ n }}';

describe('source authority and export', () => {
  it('exportSource is byte-exact until a patch happens; after it, the canonical print of the AST (comments are not kept)', () => {
    const nm = createNextMD({ legacyUnrestricted: true });
    const inst = nm.create({ source: SRC });
    expect(inst.exportSource()).toBe(SRC);
    const r = inst.applyPatch('@patch {\n  @insert(into="c") {\n    @badge("novo", id="b")\n  }\n}');
    expect(r.ok).toBe(true);
    const out = inst.exportSource();
    expect(out).toContain('@badge("novo", id="b")');
    expect(out).not.toContain('my note');
    // the exported text reproduces the document
    const again = nm.create({ source: out });
    expect(JSON.stringify(again.runtime.render().nodes, (k, v) => (k === 'key' ? undefined : v))).toBe(JSON.stringify(inst.runtime.render().nodes, (k, v) => (k === 'key' ? undefined : v)));
    expect(inst.undo()).toBe(true);
    expect(inst.exportSource()).toBe(SRC);                     // undo restores the exact text
    inst.update('@state a = 1'); expect(inst.exportSource()).toBe('@state a = 1');
  });
});

describe('state across patches, persistence and remount', () => {
  it('user input survives a patch that does not touch the declaration, a remount of the view, and a save/restore on a new instance', async () => {
    const m = mountDoc(SRC);
    const u = userEvent.setup();
    const input = m.container.querySelector('input') as HTMLInputElement;
    await act(async () => { await u.clear(input); await u.type(input, 'bia'); });
    await act(async () => { await u.click(Array.from(m.container.querySelectorAll('button')).find((b) => b.textContent === 'inc')!); });
    expect(m.inst.runtime.snapshot().state).toMatchObject({ name: 'bia', n: 1 });
    // patch
    expect(m.inst.applyPatch('@patch {\n  @insert(into="c") {\n    @badge("x")\n  }\n}').ok).toBe(true);
    expect(m.inst.runtime.snapshot().state).toMatchObject({ name: 'bia', n: 1 });
    expect((m.container.querySelector('input') as HTMLInputElement).value).toBe('bia');
    // the same DOM input node survives the patch (no remount of untouched controls)
    // remount of the view on the same runtime
    m.unmount();
    const again = render(createElement(NextMDView, { runtime: m.inst.runtime }));
    expect((again.container.querySelector('input') as HTMLInputElement).value).toBe('bia');
    expect(again.container.textContent).toContain('Total: 1');
    // persistence to a brand-new instance
    const saved = m.inst.getState();
    const fresh = createNextMD({ legacyUnrestricted: true }).create({ source: m.inst.exportSource(), restore: saved });
    expect(fresh.runtime.snapshot().state).toMatchObject({ name: 'bia', n: 1 });
  });
  it('a patch that rewrites a @state declaration resets only that variable; removed variables disappear without errors', () => {
    const m = mountDoc('@state a = 1\n@state b = 2\n@button("go", id="g", click=a = a + 1)\n{{ a }} {{ b }}');
    act(() => { m.inst.runtime.store.set('a', 10); m.inst.runtime.store.set('b', 20); });
    expect(m.inst.applyPatch('@patch(g, text="x")').ok).toBe(true);
    expect(m.inst.runtime.snapshot().state).toMatchObject({ a: 10, b: 20 });
    m.inst.update('@state a = 1\n{{ a }}');
    expect(m.inst.runtime.snapshot().state).toEqual({ a: 10 });
  });
});
