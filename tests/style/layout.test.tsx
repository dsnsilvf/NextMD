// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { fireEvent } from '@testing-library/react';
import { createHost } from '@nextmd/host';
import { act, cleanup, mountDoc } from '../helpers/dom';

afterEach(cleanup);
const APP = '@state page = "dashboard"\n@state note = ""\n@page(dashboard) {\n  # Dashboard\n  @input("Nota", bind=note)\n}\n@page(settings) {\n  # Config\n}\n@shell {\n  @sidebar(w=200) {\n    @navigation {\n      @navitem("Dashboard", active=page == "dashboard", click=page = "dashboard")\n      @navitem("Config", active=page == "settings", click=page = "settings")\n    }\n  }\n  @main {\n    @header {\n      # {{ page }}\n    }\n    @outlet(page=page)\n  }\n}';

describe('layouts and internal navigation', () => {
  it('shell + sidebar + outlet: pages switch, state survives page changes, nothing touches the host location', async () => {
    const before = window.location.href;
    const m = mountDoc(APP, { security: { profile: 'trusted' } });
    const u = userEvent.setup();
    await act(async () => { await u.type(m.container.querySelector('input')!, 'abc'); });
    await act(async () => { await u.click(m.getByText('Config', { selector: 'button' })); });
    expect(m.container.textContent).toContain('Config'); expect(m.container.querySelector('input')).toBeNull();
    expect(m.container.querySelector('[aria-current="page"]')!.textContent).toBe('Config');
    await act(async () => { await u.click(m.getByText('Dashboard', { selector: 'button' })); });
    expect((m.container.querySelector('input') as HTMLInputElement).value).toBe('abc');
    expect(window.location.href).toBe(before);
  });
  it('an unknown page is a diagnostic; capabilities decide which layouts exist (inline surfaces have no sidebar or navigation)', () => {
    const host = createHost();
    const inline = host.create({ source: APP, surface: host.createSurface({ type: 'inline' }) });
    expect(inline.diagnostics.some((d) => d.code === 'capability-denied')).toBe(true);
    const app = host.create({ source: APP, surface: host.createSurface({ type: 'application' }) });
    expect(app.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const noSide = host.create({ source: APP, surface: host.createSurface({ type: 'application', capabilities: { sidebar: false } }) });
    expect(noSide.diagnostics.some((d) => d.code === 'capability-denied')).toBe(true);
    const bad = mountDoc('@page(a) {\n  x\n}\n@outlet(page="zzz")', { security: { profile: 'trusted' } });
    expect(bad.inst.diagnostics.some((d) => d.code === 'unknown-page')).toBe(true);
  });
  it('a document cannot widen its surface: asking for capabilities in options or content changes nothing', () => {
    const host = createHost();
    const s = host.createSurface({ type: 'inline' });
    const inst = host.create({ source: '@permissions {\n  overlay.viewport\n}\n@shell {\n  @main {\n    x\n  }\n}', capabilities: 'full', surface: s });
    expect(inst.capabilities.features.has('navigation')).toBe(false);
    expect(inst.capabilities.features.has('sidebar')).toBe(false);
  });
  it('splitpane: keyboard resizes within min/max and writes the bound value; surface size reaches documents, rate limited', async () => {
    const m = mountDoc('@state sz = 40\n@splitpane(bind=sz, min=20, max=70) {\n  A\n  B\n}', { security: { profile: 'trusted' } });
    const sep = m.container.querySelector('[role=separator]') as HTMLElement;
    for (let i = 0; i < 40; i++) act(() => { fireEvent.keyDown(sep, { key: 'ArrowRight' }); });
    expect(m.inst.runtime.snapshot().state.sz).toBe(70);
    act(() => { fireEvent.keyDown(sep, { key: 'Home' }); });
    expect(m.inst.runtime.snapshot().state.sz).toBe(20);
    const host = createHost();
    const inst = host.create({ source: '@grid(cols=surface.width < 500 ? 1 : 3) {\n  a\n  b\n}', surface: host.createSurface({ type: 'inline' }) });
    inst.runtime.setSurface({ width: 300 });
    const cols = () => (inst.runtime.render().nodes.find((n) => n.type === 'element' && n.name === 'grid') as unknown as { props: { cols: number } }).props.cols;
    expect(cols()).toBe(1);
    inst.runtime.setSurface({ width: 900 });
    expect(cols()).toBe(3);
    for (let i = 0; i < 40; i++) inst.runtime.setSurface({ width: 100 + i * 16 });
    expect(inst.runtime.render().diagnostics.some((d) => d.code === 'surface-rate')).toBe(true);
  });
  it('surface limits only narrow the host\'s limits', () => {
    const host = createHost({ limits: { maxNodes: 100 } });
    const s = host.createSurface({ type: 'application', limits: { maxNodes: 5000 } });
    const many = Array.from({ length: 150 }, (_, i) => `@badge("b${i}")`).join('\n');
    const inst = host.create({ source: many, surface: s });
    expect(inst.runtime.render().nodes.length).toBeLessThanOrEqual(101);          // the surface asked for 5000, the host allows 100: the smaller wins
  });
});
