import { describe, expect, it } from 'vitest';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';

const reg = createDefaultRegistry();
const ev = (expr: string, state = '') => {
  const c = compile(`${state}\n@state out = null\n@button("x", click=out = ${expr})`, reg);
  const rt = createRuntime(c.document, reg);
  const find = (ns: any[]): any => { for (const n of ns) { if (n.name === 'button') return n; const r = find(n.children ?? []); if (r) return r; } };
  find(rt.render().nodes).props.click();
  return { v: rt.snapshot().state.out, diags: rt.render().diagnostics.filter((d) => d.severity === 'error').map((d) => d.code + ':' + d.message) };
};
const P = '@state ps = [{ id: 1, name: "Mouse", cat: "io", price: 50, tags: ["a"] }, { id: 2, name: "Teclado", cat: "io", price: 150, tags: ["b"] }, { id: 3, name: "Monitor", cat: "video", price: 900, tags: [] }]';

describe('list operations (declarative, no lambdas)', () => {
  it('where / find / some / every / count', () => {
    expect(ev('list.pluck(list.where(ps, "cat", "io"), "id")', P).v).toEqual([1, 2]);
    expect(ev('list.pluck(list.where(ps, "price", ">=", 150), "name")', P).v).toEqual(['Teclado', 'Monitor']);
    expect(ev('list.find(ps, "name", "Monitor").id', P).v).toBe(3);
    expect(ev('list.some(ps, "price", ">", 500)', P).v).toBe(true);
    expect(ev('list.every(ps, "price", ">", 100)', P).v).toBe(false);
    expect(ev('list.count(ps, "cat", "io")', P).v).toBe(2);
    expect(ev('list.count(ps)', P).v).toBe(3);
    expect(ev('list.count(ps, "cat", "!=", "io")', P).v).toBe(1);
    expect(ev('list.where(ps, "name", "contains", "MO")', P).v).toHaveLength(2);
    expect(ev('list.where(ps, "id", "in", [1, 3])', P).v).toHaveLength(2);
  });
  it('search / sortBy / unique / values', () => {
    expect(ev('list.pluck(list.search(ps, "tecl"), "id")', P).v).toEqual([2]);
    expect(ev('list.pluck(list.search(ps, "io", ["cat"]), "id")', P).v).toEqual([1, 2]);
    expect(ev('list.pluck(list.sortBy(ps, "price", "desc"), "id")', P).v).toEqual([3, 2, 1]);
    expect(ev('list.pluck(list.sortBy(ps, "name"), "name")', P).v).toEqual(['Monitor', 'Mouse', 'Teclado']);
    expect(ev('list.values(ps, "cat")', P).v).toEqual(['io', 'video']);
    expect(ev('list.pluck(list.unique(ps, "cat"), "id")', P).v).toEqual([1, 3]);
  });
  it('groupBy / countBy / sumBy / pairs feed charts', () => {
    expect(ev('list.countBy(ps, "cat")', P).v).toEqual({ io: 2, video: 1 });
    expect(ev('list.sumBy(ps, "price")', P).v).toBe(1100);
    expect(ev('list.avgBy(ps, "price")', P).v).toBeCloseTo(366.67, 1);
    expect(ev('list.maxBy(ps, "price")', P).v).toBe(900);
    expect(ev('list.pairs(list.countBy(ps, "cat"))', P).v).toEqual([{ label: 'io', value: 2 }, { label: 'video', value: 1 }]);
    expect(ev('list.pairs(list.groupBy(ps, "cat"))', P).v).toEqual([{ label: 'io', value: 2 }, { label: 'video', value: 1 }]);
  });
  it('immutable CRUD helpers', () => {
    expect(ev('list.pluck(list.update(ps, "id", 2, { price: 1 }), "price")', P).v).toEqual([50, 1, 900]);
    expect(ev('list.pluck(list.removeBy(ps, "id", 2), "id")', P).v).toEqual([1, 3]);
    expect(ev('list.toggle([1,2], 2)').v).toEqual([1]); expect(ev('list.toggle([1], 2)').v).toEqual([1, 2]);
    expect(ev('(list.maxBy(ps, "id") ?? 0) + 1', P).v).toBe(4);
  });
  it('safe: bad operators, prototype keys and non-lists are errors, not behavior', () => {
    expect(ev('list.where(ps, "id", "~~", 1)', P).diags[0]).toContain('unknown operator');
    expect(ev('list.update(ps, "id", 1, { __proto__: 1 })', P).diags.length).toBeGreaterThan(0);
    expect(ev('list.where(ps, "constructor", "==", 1)', P).v).toEqual([]);
    expect(ev('list.where(5, "a")').diags[0]).toContain('expected a list');
    expect(ev('list.sumBy(ps, "name")', P).diags[0]).toContain('expected a number');
  });
  it('dashboard-style pipeline in an expression: search → filter → sort → page', () => {
    const r = ev('list.pluck(list.slice(list.sortBy(list.where(list.search(ps, "o"), "price", "<", 1000), "price", "desc"), 0, 2), "name")', P);
    expect(r.v).toEqual(['Monitor', 'Teclado']);
  });
});
