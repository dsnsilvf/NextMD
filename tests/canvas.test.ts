import { describe, expect, it } from 'vitest';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';
import { buildScene, sceneToSvg, type ShapeInput } from '@nextmd/canvas';
import type { RElement } from '@nextmd/core';

const registry = createDefaultRegistry();
function scene(src: string) {
  const c = compile(src, registry);
  const out = createRuntime(c.document, registry).render();
  const cv = out.nodes.find((n): n is RElement => n.type === 'element' && n.name === 'canvas')!;
  return { scene: buildScene(cv as unknown as ShapeInput), diags: [...c.diagnostics, ...out.diagnostics] };
}

describe('canvas engine', () => {
  it('draws the spec example', () => {
    const { scene: s, diags } = scene(`@canvas(400, 200) {
  @rect(20, 50, 100, 100, fill=blue, radius=12)
  @circle(200, 100, 45, fill=purple)
  @line(120, 100, 155, 100, arrow=true)
  @text(70, 100, "Cliente", color=white)
}`);
    expect(diags.filter((d) => d.severity === 'error')).toEqual([]);
    expect(s.viewBox).toEqual([0, 0, 400, 200]);
    const svg = sceneToSvg(s);
    expect(svg).toContain('<rect'); expect(svg).toContain('<ellipse'); expect(svg).toContain('Cliente'); expect(svg).toContain('<polygon');
  });
  it('places relative nodes and connects them by id', () => {
    const { scene: s } = scene(`@canvas {
  @node("A", id=a)
  @node("B", id=b, rightOf=a, gap=50)
  @node("C", id=c, below=b)
  @connect(a, b)
  @connect(b, c, curve=true, label="x")
}`);
    const { a, b, c } = s.boxes as Record<string, { x: number; y: number; w: number; h: number }>;
    expect(b!.x).toBeCloseTo(a!.x + a!.w + 50);
    expect(c!.y).toBeGreaterThan(b!.y + b!.h);
    expect(s.items.filter((i) => i.kind === 'path').length).toBe(2);
    expect(s.diagnostics).toEqual([]);
  });
  it('auto-flows nodes, flow containers and groups', () => {
    const { scene: s } = scene(`@canvas {
  @flow(direction=column, gap=10) {
    @node("A", id=a)
    @node("B", id=b)
  }
  @group(300, 0) {
    @node("C", id=c, x=0, y=0)
  }
}`);
    const { a, b, c } = s.boxes as Record<string, { x: number; y: number; w: number; h: number }>;
    expect(b!.y).toBeCloseTo(a!.y + a!.h + 10);
    expect(c!.x).toBe(300);
  });
  it('reports unknown ids and cycles without crashing', () => {
    expect(scene(`@canvas {
  @node("A", id=a, rightOf=zzz)
  @connect(a, nope)
}`).scene.diagnostics.length).toBe(2);
    expect(scene(`@canvas {
  @node("A", id=a, rightOf=b)
  @node("B", id=b, rightOf=a)
}`).scene.diagnostics.join()).toContain('Circular');
  });
  it('supports gradients and escapes text', () => {
    const { scene: s } = scene(`@canvas(100, 100) {
  @rect(0, 0, 50, 50, fill=gradient("#f00", "blue", 45))
  @text(10, 10, "<script>alert(1)</script>")
}`);
    const svg = sceneToSvg(s);
    expect(svg).toContain('linearGradient'); expect(svg).not.toContain('<script>'); expect(svg).toContain('&lt;script&gt;');
  });
});
