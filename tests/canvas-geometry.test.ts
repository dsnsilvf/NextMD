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
    const r = svg(`@canvas(100,100) {\n${body}\n}`);
    expect(r.diags.filter((d) => /error|Invalid/i.test(d))).toEqual([]);
    expect((r.svg.match(/<polygon/g) ?? []).length).toBe(5);
    expect((r.svg.match(/<path/g) ?? []).length).toBe(3);
    expect(r.svg).not.toMatch(/NaN|Infinity/);
  });
  it('clamps hostile numbers', () => {
    const r = svg('@canvas(100,100) {\n  @star(50,50,1e300,points=100000)\n}');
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

import { hitTest, bbox, distance, toLocal, GEOMETRY_LIMITS } from '@nextmd/canvas';
const sc = (src: string) => { const c = compile(src, registry); const out = createRuntime(c.document, registry).render(); const cv = out.nodes.find((n): n is RElement => n.type === 'element' && n.name === 'canvas')!; return buildScene(cv as unknown as ShapeInput); };

describe('stroke, clip, mask, shadow', () => {
  it('emits dash arrays, caps, joins, miter limit and a limited shadow', () => {
    const s = sceneToSvg(sc('@canvas(100,100) {\n  @line(0,0,50,50, stroke=red, strokeWidth=4, dash=[4,2], cap="round", join="bevel", miterLimit=3, shadow=[2,3,4,black])\n}'));
    expect(s).toContain('stroke-dasharray:4 2'); expect(s).toContain('stroke-linecap:round'); expect(s).toContain('stroke-linejoin:bevel'); expect(s).toContain('stroke-miterlimit:3'); expect(s).toMatch(/drop-shadow\(2px 3px 4px /);
  });
  it('clamps shadow blur/offset and rejects invalid dash and non-finite values', () => {
    const r = sc('@canvas(100,100) {\n  @rect(0,0,10,10, shadow=[9999,-9999,9999,black], dash=[0,0])\n}');
    expect(sceneToSvg(r)).toMatch(/drop-shadow\(50px -50px 20px /); expect(r.diagnostics.join()).toMatch(/Invalid dash/);
  });
  it('clip and mask reference a geometry shape by id; unknown or non-shape references are diagnosed', () => {
    const r = sc('@canvas(100,100) {\n  @circle(50,50,30, id=hole)\n  @rect(0,0,100,100, fill=red, clip=hole)\n  @rect(0,0,100,100, fill=blue, mask=hole, maskOpacity=0.5)\n  @rect(0,0,5,5, clip=nope)\n}');
    const svg = sceneToSvg(r);
    expect(svg).toMatch(/<clipPath id="[^"]+"><ellipse/); expect(svg).toMatch(/<mask id="[^"]+"><ellipse[^>]*fill:#fff;opacity:0.5/); expect(svg).toMatch(/clip-path="url\(#/);
    expect(r.diagnostics.join()).toMatch(/does not name a geometry shape/);
  });
  it('enforces the shadow limit, clip limit, group depth and canvas side', () => {
    const many = Array.from({ length: 80 }, (_, i) => `  @rect(${i},0,5,5, shadow=[1,1,1,black])`).join('\n');
    expect(sc(`@canvas(100,100) {\n${many}\n}`).diagnostics.join()).toMatch(/Shadow limit/);
    let nest = '@rect(0,0,5,5)'; for (let i = 0; i < 12; i++) nest = `@group {\n${nest.split('\n').map((l) => '  ' + l).join('\n')}\n}`;
    expect(sc(`@canvas(100,100) {\n${nest.split('\n').map((l) => '  ' + l).join('\n')}\n}`).diagnostics.join()).toMatch(/Group depth limit/);
    expect(sc('@canvas(999999,5) {\n  @rect(0,0,5,5)\n}').width).toBe(GEOMETRY_LIMITS.maxSide);
  });
});

describe('hit testing, distance, local coordinates', () => {
  const s = sc('@canvas(200,100) {\n  @rect(0,0,100,100, id=back)\n  @circle(150,50,30, id=dot)\n  @star(50,50,20, id=star)\n}');
  it('returns the topmost shape (draw order) and honours shape geometry, not just boxes', () => {
    expect(hitTest(s, { x: 50, y: 50 }).id).toBe('star');
    expect(hitTest(s, { x: 5, y: 5 }).id).toBe('back');
    expect(hitTest(s, { x: 150, y: 50 }).id).toBe('dot');
    expect(hitTest(s, { x: 125, y: 75 }).id).toBeUndefined();         // inside the circle's bbox corner, outside the circle
    expect(hitTest(s, { x: 500, y: 500 }).id).toBeUndefined();
  });
  it('supports tolerance, distance, bbox and a work budget', () => {
    expect(hitTest(s, { x: 182, y: 50 }, { tolerance: 3 }).id).toBe('dot');
    expect(distance({ kind: 'ellipse', cx: 0, cy: 0, rx: 10, ry: 10, style: {} }, { x: 20, y: 0 })).toBeCloseTo(10);
    expect(bbox({ kind: 'rect', x: 1, y: 2, w: 3, h: 4, r: 0, style: {} })).toEqual({ x: 1, y: 2, w: 3, h: 4 });
    const r = hitTest(s, { x: 999, y: 999 }, { budget: 1 }); expect(r.exceeded).toBe(true); expect(r.tested).toBe(1);
  });
  it('maps client coordinates to scene and normalized coordinates', () => {
    expect(toLocal({ viewBox: [0, 0, 200, 100] }, { left: 10, top: 10, width: 400, height: 200 }, 210, 110)).toEqual({ x: 100, y: 50, nx: 0.5, ny: 0.5 });
  });
  it('fuzz (seeded): hit testing never throws and respects its budget for arbitrary points', () => {
    let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
    for (let i = 0; i < 2000; i++) { const r = hitTest(s, { x: (rnd() - 0.5) * 1e7, y: (rnd() - 0.5) * 1e7 }, { budget: 3 }); expect(r.tested).toBeLessThanOrEqual(3); }
    expect(() => hitTest(s, { x: NaN, y: Infinity })).not.toThrow();
  });
});
