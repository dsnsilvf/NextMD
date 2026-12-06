// @vitest-environment happy-dom
/** Phase 2.7.6.3.2 (D10): @scrollarea.direction is an enum y | x | both — schema, validator, renderer and documentation agree; an unsupported value is diagnosed instead of silently meaning "y". */
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { act, cleanup, mountDoc } from './helpers/dom';
import { createDefaultRegistry } from '@nextmd/components';

afterEach(cleanup);
const area = (root: HTMLElement) => root.querySelector('[role=region]') as HTMLElement;
const all = (inst: any) => [...inst.diagnostics, ...inst.runtime.render().diagnostics];
const mount = (dir: string, pre = '') => mountDoc(`${pre}@scrollarea(${dir}height=100) {\n  A\n}`);
const overflow = (el: HTMLElement) => el.className.match(/overflow-[a-z-]+/)![0];

describe('schema and documentation', () => {
  it('direction is an enum with exactly the values the renderer implements, default y', () => {
    const p = createDefaultRegistry().get('scrollarea')!.props.find((x: any) => x.name === 'direction')!;
    expect(p.type).toBe('enum'); expect(p.values).toEqual(['y', 'x', 'both']); expect(p.default).toBe('y');
  });
  it('generated docs list the accepted values', () => {
    for (const f of ['docs/ai/v2/core.txt', 'docs/ai/v2/complete.txt']) expect(readFileSync(f, 'utf8'), f).toContain('@scrollarea(height=number?, direction=y|x|both(="y"), id=)');
    expect(readFileSync('docs/components.md', 'utf8')).toMatch(/\| `direction` \*\(named\)\* \| y \\\| x \\\| both \| `"y"` \|/);
  });
});

describe('rendering', () => {
  it.each([['"y"', 'overflow-y-auto'], ['"x"', 'overflow-x-auto'], ['"both"', 'overflow-auto'], ['x', 'overflow-x-auto'], ['both', 'overflow-auto'], ['', 'overflow-y-auto']])('direction=%s → %s, no diagnostics', (v, cls) => {
    const { inst, root } = mount(v ? `direction=${v}, ` : '');
    expect(overflow(area(root))).toBe(cls); expect(all(inst).filter((d: any) => d.severity !== 'info')).toEqual([]);
  });
});

describe('invalid values are diagnosed (they used to pass silently and mean y)', () => {
  it.each(['"z"', 'z', '"X"', '""', '7', '"horizontal"'])('direction=%s → invalid-value error with the accepted values as the fix; the area still renders as y', (v) => {
    const { inst, root } = mount(`direction=${v}, `);
    const d = all(inst).find((x: any) => x.code === 'invalid-value'); expect(d, v).toBeTruthy(); expect(d.severity).toBe('error'); expect(d.message).toContain('y, x, both'); expect(`${d.message} ${d.hint ?? ''}`).toMatch(/y, x, both/);
    expect(overflow(area(root))).toBe('overflow-y-auto');
  });
});

describe('dynamic expressions', () => {
  it('a state / ternary yielding a valid value works and follows state changes', () => {
    const { inst, root } = mountDoc('@state d = "x"\n@button("flip", click=d = "both")\n@scrollarea(direction=d, height=100) {\n  A\n}');
    expect(overflow(area(root))).toBe('overflow-x-auto'); expect(all(inst).filter((x: any) => x.severity !== 'info')).toEqual([]);
    act(() => { (root.querySelector('button') as HTMLButtonElement).click(); }); expect(overflow(area(root))).toBe('overflow-auto');
    cleanup(); const t = mount('direction=w ? "x" : "y", ', '@state w = true\n'); expect(overflow(area(t.root))).toBe('overflow-x-auto'); expect(all(t.inst).filter((x: any) => x.severity !== 'info')).toEqual([]);
  });
  it('a state holding an unsupported value is reported at render time (bad-prop with the fix) and renders as y', () => {
    const { inst, root } = mount('direction=d, ', '@state d = "z"\n');
    expect(all(inst).some((x: any) => x.code === 'bad-prop' && /y|x|both/.test(x.hint ?? x.message))).toBe(true); expect(overflow(area(root))).toBe('overflow-y-auto');
  });
});
