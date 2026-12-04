// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { createHost } from '@nextmd/host';
describe('R17 inspectStyle: reactive dependencies and budget consumption', () => {
  const h = createHost({ security: { profile: 'trusted' } } as never);
  const src = '@state a = 1\n@state b = 2\n@computed c = a * 10\n@card(id=x) {\n  {{ c }}\n}\n@card(id=y) {\n  static\n}\n@card(id=z, gap=b) {\n  {{ a + b }}\n}';
  it('reports the state/computed names a node reads, and they change with the document', () => {
    const i = h.create({ source: src });
    const x = i.inspectStyle('x'), y = i.inspectStyle('y'), z = i.inspectStyle('z');
    expect(x.reactive?.dependsOn).toEqual(['a']);                       // a computed is tracked through the state it reads
    expect(y.reactive?.dependsOn).toEqual([]);                        // negative control: a static node depends on nothing
    expect(z.reactive?.dependsOn).toEqual(expect.arrayContaining(['a', 'b']));
  });
  it('reports consumed steps/nodes against the document limits; a heavier node costs more', () => {
    const i = h.create({ source: '@state n = 5\n@card(id=light) {\n  hi\n}\n@card(id=heavy) {\n  @for k in range(50) key=k {\n    {{ k * n + 1 }}\n  }\n}' });
    const l = i.inspectStyle('light').reactive!, hv = i.inspectStyle('heavy').reactive!;
    expect(hv.budget.steps).toBeGreaterThan(l.budget.steps); expect(hv.budget.nodes).toBeGreaterThan(l.budget.nodes);
    expect(hv.budget.limits.maxSteps).toBeGreaterThan(hv.budget.steps);
    expect(i.inspectStyle('does-not-exist').reactive).toBeUndefined();
  });
  it('dependencies stay accurate after a state change (not stale)', () => {
    const i = h.create({ source: '@state show = true\n@state p = 1\n@state q = 2\n@card(id=t) {\n  @if show {\n    {{ p }}\n  } @else {\n    {{ q }}\n  }\n}' });
    expect(i.inspectStyle('t').reactive!.dependsOn).toEqual(expect.arrayContaining(['show', 'p'])); 
    expect(i.inspectStyle('t').reactive!.dependsOn).not.toContain('q');
    i.setState({ show: false });
    expect(i.inspectStyle('t').reactive!.dependsOn).toEqual(expect.arrayContaining(['show', 'q']));
  });
});
