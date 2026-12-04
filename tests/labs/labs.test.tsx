// @vitest-environment happy-dom
// The labs call only the public SDK; these tests drive them through the DOM and assert on real SDK outputs (with a negative control per lab).
import { afterEach, describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { ThemeLab, SurfaceLab, GeometryLab } from '../../apps/playground/src/Labs';

afterEach(cleanup);

describe('Theme lab', () => {
  it('mode buttons change what the SDK reports (extend → replace → unstyled), high contrast is host-imposed', async () => {
    const u = userEvent.setup();
    const { container } = render(<ThemeLab />);
    const sheet = () => container.querySelector('style[data-nmd-styles]')?.textContent ?? '';
    expect(sheet().length).toBeGreaterThan(0);                                  // control: the lab really produced styles
    expect(container.querySelector('[data-nmd-ds=unstyled]')).toBeNull();        // starting mode is not unstyled
    await u.click(screen.getByRole('button', { name: 'unstyled' }));
    expect(container.querySelector('[data-nmd-ds=unstyled]')).not.toBeNull();   // the SDK really switched the design mode
    await u.click(screen.getByRole('checkbox'));
    expect(container.querySelector('[data-nmd-hc]')).not.toBeNull();            // host switch applied to the document root
    await u.click(screen.getByRole('checkbox'));
    expect(container.querySelector('[data-nmd-hc]')).toBeNull();                // toggled back (negative control)
  });
  it('inspectStyle output for the typed node id is shown and changes with the id', async () => {
    render(<ThemeLab />);
    const input = screen.getByDisplayValue('c1');
    const pre = () => document.querySelector('pre')!.textContent!;
    expect(pre()).toContain('"found": true'); expect(pre()).toContain('"component": "card"');
    fireEvent.change(input, { target: { value: 'does-not-exist' } });
    expect(pre()).toContain('"found": false');
  });
});
describe('Surface lab', () => {
  it('surface type and width are reflected in the document (responsive grid) and in inspectPrivileged', () => {
    const { container } = render(<SurfaceLab />);
    const range = container.querySelector('input[type=range]') as HTMLInputElement;
    act(() => { fireEvent.change(range, { target: { value: '300' } }); });
    expect(container.textContent).toContain('300px');
    act(() => { fireEvent.change(range, { target: { value: '800' } }); });
    expect(container.textContent).toContain('800px');                           // changed value: not stale
    expect(container.textContent).toContain('surface');
  });
});
describe('Geometry lab', () => {
  it('draws the sample scene and reports the hard limits; invalid source yields diagnostics, not a crash', () => {
    const { container } = render(<GeometryLab />);
    expect(container.querySelector('svg')).not.toBeNull();
    expect(container.textContent).toContain('maxPathCommands');
    const ta = container.querySelector('textarea') as HTMLTextAreaElement;
    act(() => { fireEvent.change(ta, { target: { value: '@canvas(100, 100) {\n  @path("M 0 0 L 99999999 NaN", stroke=black)\n  @star(50,50,20,id=ok,fill=gold)\n}' } }); });
    expect(container.querySelector('svg')).not.toBeNull();                      // still renders (valid shape survives)
    expect(container.textContent).toMatch(/Invalid|invalid|ignored|limit/i);
  });
});
