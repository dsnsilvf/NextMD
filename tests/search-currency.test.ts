/** Phase 2.7.6.13 — list.search with the arguments in the wrong order is an error instead of a silent empty list; the locale default of format.currency is documented. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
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
const P = '@state q = "Mou"\n@state ps = [{ id: 1, name: "Mouse", cat: "io" }, { id: 2, name: "Teclado", cat: "io" }]';

describe('list.search argument order', () => {
  it('correct order still works (query second, fields third)', () => {
    expect(ev('list.pluck(list.search(ps, q, ["name"]), "id")', P).v).toEqual([1]);
    expect(ev('list.pluck(list.search(ps, "io", ["cat"]), "id")', P).v).toEqual([1, 2]);
    expect(ev('list.pluck(list.search(ps, "tecl"), "id")', P).v).toEqual([2]);
  });
  it('field name first (the mistake two models made) is now an error that explains the order, not a silent empty list', () => {
    const c = compile(`${P}\n@computed bad = list.search(ps, "name", q)\n@text(string(len(bad)))`, reg);
    const rt = createRuntime(c.document, reg);
    const diags = [...c.diagnostics, ...rt.render().diagnostics].map((d) => d.code + ': ' + d.message);
    expect(diags.join(' ')).toMatch(/list\.search: no item has the field "Mou".*list\.search\(list, query, \["field"\]\)/);
  });
  it('a field that exists in some items, or an empty list, is not an error', () => {
    expect(ev('list.search(ps, "x", ["nothing", "name"])', P).diags).toEqual([]);
    expect(ev('list.search(list.where(ps, "id", 99), "x", ["name"])', P).diags).toEqual([]);
  });
});

describe('docs', () => {
  it('the expressions module states the search order and the pt-BR default of format.*', () => {
    const t = readFileSync('docs/ai/v2/modules/expressions.txt', 'utf8');
    expect(t).toContain('list.search(rows, query, ["name"])');
    expect(t).toContain('pt-BR');
    expect(t).toContain('"en-US"');
  });
});
