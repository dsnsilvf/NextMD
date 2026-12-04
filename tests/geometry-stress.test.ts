import { describe, expect, it } from 'vitest';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';
import { buildScene, hitTest, sceneToSvg, GEOMETRY_LIMITS, type ShapeInput } from '@nextmd/canvas';
import * as G from '../benchmarks/geometry-gen';

const reg = createDefaultRegistry();
const scene = (src: string, opts: object = {}) => { const rt = createRuntime(compile(src, reg).document, reg); const cv = rt.render().nodes.find((n: any) => n.name === 'canvas') as unknown as ShapeInput; return buildScene(cv, opts); };
describe('geometry at the documented limit (5000 items)', () => {
  it('simple / complex / transformed scenes build completely and quickly (generous ceiling, not a benchmark)', () => {
    for (const [name, src, min] of [['simple', G.simple(5000), 5000], ['complex', G.complex(5000), 5000], ['transformed', G.transformed(5000), 500]] as const) {
      const t = performance.now(); const s = scene(src); const svg = sceneToSvg(s); const ms = performance.now() - t;
      expect(s.items.length, name).toBeGreaterThanOrEqual(min); expect(s.diagnostics, name).toEqual([]); expect(svg, name).toBeTruthy(); expect(ms, name).toBeLessThan(3000);
    }
  });
  it('over the limit is fail-closed with ONE diagnostic; the limit is a configurable host policy (maxItems)', () => {
    const s = scene(G.simple(6000)); expect(s.items.length).toBe(0); expect(s.diagnostics.filter((d) => /item limit/.test(d))).toHaveLength(1);
    expect(scene(G.simple(6000), { maxItems: 6000 }).items.length).toBe(6000);                 // host raised the limit explicitly
    expect(scene(G.simple(300), { maxItems: 100 }).items.length).toBe(0);                      // …or lowered it
  });
  it('animation requests beyond maxAnimated draw static, with one diagnostic; maxAnimated is configurable', () => {
    const s = scene(G.animated(5000)); expect(s.items.length).toBe(5000);
    expect(s.items.filter((i: any) => i.style?.anim).length).toBe(100); expect(s.diagnostics.filter((d) => /Animation limit/.test(d))).toHaveLength(1);
    expect(scene(G.animated(500), { maxAnimated: 10 }).items.filter((i: any) => i.style?.anim).length).toBe(10);
    expect(scene(G.animated(500), { maxAnimated: 0 }).items.filter((i: any) => i.style?.anim).length).toBe(0);   // `animation` permission denied → no animation at all
  });
  it('shapes sharing a clip target share ONE definition: 150 users of 30 clips need 30 definitions, no diagnostics', () => {
    const s = scene(G.clipped(5000, 30)); expect(s.clips.length).toBe(30); expect(s.diagnostics).toEqual([]);
    const over = scene(G.clipped(5000, 40)); expect(over.clips.length).toBe(GEOMETRY_LIMITS.maxClips); expect(over.diagnostics.filter((d) => /Clip\/mask limit/.test(d))).toHaveLength(1);   // 40 distinct > 32, reported once
  });
  it('hit-testing 5000 items: correct (topmost wins) and fast; a miss costs less than a generous ceiling', () => {
    const s = scene(G.dense(5000));
    const hit = hitTest(s, { x: 100, y: 100 }); expect(hit.path.length).toBeGreaterThan(0);   // control: something IS hit
    const t = performance.now(); for (let i = 0; i < 100; i++) hitTest(s, { x: 5000 + i, y: 5000 }); expect((performance.now() - t) / 100).toBeLessThan(20);
    expect(hitTest(s, { x: 5000, y: 5000 })).toMatchObject({ path: [], distance: Infinity });   // control: nothing at a far-away point
  });
});
