import { describe, expect, it } from 'vitest';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';
import { buildScene, sceneToSvg, type ShapeInput } from '@nextmd/canvas';
import type { RElement } from '@nextmd/core';
import { sanitizePath } from '../packages/canvas/src/geometry';

const registry = createDefaultRegistry();
function svg(src: string) {
  const c = compile(src, registry);
  const out = createRuntime(c.document, registry).render();
  const cv = out.nodes.find((n): n is RElement => n.type === 'element' && n.name === 'canvas')!;
  const s = buildScene(cv as unknown as ShapeInput);
  return { svg: sceneToSvg(s), diags: [...c.diagnostics, ...out.diagnostics, ...s.diagnostics].map((d) => (typeof d === 'string' ? d : d.message)) };
}

describe('geometry shapes', () => {
  it('renders star, ngon, triangle, diamond, arc, sector, ring, arrow', () => {
    const body = ['star(50,50,30)', 'ngon(50,50,20,sides=7)', 'triangle(50,50,20)', 'diamond(50,50,20)', 'arc(50,50,20,sweep=200)', 'sector(50,50,20)', 'ring(50,50,30,inner=10)', 'arrow(0,0,50,50)'].map((l) => `  @${l}`).join('\n');
    const r = svg(`@canvas(100,100)\n${body}`);
    expect(r.diags.filter((d) => /error|Invalid/i.test(d))).toEqual([]);
    expect((r.svg.match(/<polygon/g) ?? []).length).toBe(5);
    expect((r.svg.match(/<path/g) ?? []).length).toBe(3);
    expect(r.svg).not.toMatch(/NaN|Infinity/);
  });
  it('clamps hostile numbers', () => {
    const r = svg('@canvas(100,100)\n  @star(50,50,1e300,points=100000)');
    expect(r.svg).not.toMatch(/NaN|Infinity/);
  });
  it('path grammar rejects junk and non-finite', () => {
    expect(sanitizePath('M0 0 L10 10 Z')).toBe('M 0 0 L 10 10 Z');
    expect(sanitizePath('M0 0 L10')).toBeUndefined();
    expect(sanitizePath('M0 0 <script>')).toBeUndefined();
    expect(sanitizePath('M0 0 L1e999 4')).toBeUndefined();
    expect(sanitizePath('M0 0 Q1 1 2 2 3')).toBeUndefined();
    expect(sanitizePath('M0 0 ' + 'L1 1 '.repeat(3000))).toBeUndefined();
  });
});
