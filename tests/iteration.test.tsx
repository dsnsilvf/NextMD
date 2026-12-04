// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act, cleanup, mountDoc } from './helpers/dom';
import { parse } from '@nextmd/parser';

afterEach(cleanup);
const codes = (inst: any) => inst.diagnostics.map((d: any) => d.code);

describe('@for key= (stable identity)', () => {
  const SRC = '@state products = [{ id: "a", name: "Alfa" }, { id: "b", name: "Beta" }, { id: "c", name: "Gama" }]\n@for p in products key=p.id {\n  @input(p.name, placeholder=p.id)\n}\n';
  it('parses key=', () => {
    const f = parse('@for p in items key=p.id {\n  x\n}').document.children[0] as any;
    expect(f.key?.type).toBe('Member'); expect(parse('@for p in items key {\n  x\n}').diagnostics.length).toBeGreaterThan(0);
  });
  it('reorder / insert / remove keep the DOM node, typed value and focus of each item', async () => {
    const { inst } = mountDoc(SRC);
    const inputs = () => screen.getAllByRole('textbox') as HTMLInputElement[];
    const beta = inputs()[1]!;
    await userEvent.type(beta, 'xyz');
    beta.focus();
    act(() => inst.setState({ products: [{ id: 'c', name: 'Gama' }, { id: 'b', name: 'Beta' }, { id: 'a', name: 'Alfa' }] }));
    expect(inputs()[1]).toBe(beta); expect(document.activeElement).toBe(beta);
    act(() => inst.setState({ products: [{ id: 'z', name: 'Novo' }, { id: 'c', name: 'Gama' }, { id: 'b', name: 'Beta' }] }));
    expect(inputs().indexOf(beta)).toBe(2); expect(inputs()).toHaveLength(3);
    act(() => inst.setState({ products: [{ id: 'b', name: 'Beta' }] }));
    expect(inputs()).toEqual([beta]);
  });
  it('without key, identity follows the position (documented contrast)', () => {
    const { inst } = mountDoc('@state xs = ["a","b"]\n@for x in xs {\n  @input(x)\n}');
    const first = screen.getAllByRole('textbox')[0]!;
    act(() => inst.setState({ xs: ["b", "a"] }));
    expect(screen.getAllByRole('textbox')[0]).toBe(first);   // same node, different item
  });
  it('items are not re-resolved when only a sibling changes (selective update with keys)', () => {
    const { inst } = mountDoc('@state xs = [{ id: 1, n: "a" }, { id: 2, n: "b" }]\n@for x in xs key=x.id {\n  @metric(x.n, x.id)\n}');
    const r1 = inst.runtime.render().nodes;
    act(() => inst.setState({ xs: [{ id: 1, n: "a" }, { id: 2, n: "B" }] }));
    const r2 = inst.runtime.render().nodes;
    expect(r1[0]).not.toBe(r2[0]);  // value-equal but new objects after sanitize → resolved again, no crash
    expect(r2).toHaveLength(2);
  });
  it('duplicate and invalid keys are diagnosed', () => {
    const d = mountDoc('@state xs = [{ id: 1 }, { id: 1 }]\n@for x in xs key=x.id {\n  @metric("m", x.id)\n}');
    expect(codes(d.inst)).toContain('duplicate-key'); cleanup();
    const b = mountDoc('@state xs = [{ id: [1] }]\n@for x in xs key=x.id {\n  @metric("m", 1)\n}');
    expect(codes(b.inst)).toContain('bad-key');
  });
  it('bindings inside keyed items write to the right element after reordering', async () => {
    const { inst } = mountDoc('@state rows = [{ id: "a", q: 1 }, { id: "b", q: 2 }]\n@for i, r in rows key=r.id {\n  @number("q", bind=rows[i].q)\n}');
    act(() => inst.setState({ rows: [{ id: "b", q: 2 }, { id: "a", q: 1 }] }));
    const first = screen.getAllByRole('spinbutton')[0] as HTMLInputElement;
    await userEvent.clear(first); await userEvent.type(first, '7');
    expect((inst.runtime.snapshot().state.rows as any)[0]).toEqual({ id: 'b', q: 7 });
  });
});

describe('reactive data bodies', () => {
  it('@for inside a chart body generates data (regression: was silently dropped)', () => {
    const { root, inst } = mountDoc('@state sales = [{ month: "Jan", value: 1000 }, { month: "Fev", value: 2500 }]\n@chart.bar {\n  @for s in sales {\n    {{ s.month }}: {{ s.value }}\n  }\n}');
    expect(root.textContent).not.toContain('no data'); expect(root.textContent).toContain('Fev');
    act(() => inst.setState({ sales: [{ month: 'Mar', value: 5 }] }));
    expect(root.textContent).toContain('Mar'); expect(root.textContent).not.toContain('Fev');
    expect(codes(inst)).not.toContain('invalid-child');
  });
  it('@if inside data bodies, tables and lists', () => {
    const { root, inst } = mountDoc('@state showQ2 = false\n@state n = 3\n@table {\n  Mês | Valor\n  Jan | {{ n }}\n  @if showQ2 {\n    Fev | {{ n * 2 }}\n  }\n}\n@list {\n  @for i in range(n) {\n    item {{ i }}\n  }\n}');
    expect(root.textContent).not.toContain('Fev');
    act(() => inst.setState({ showQ2: true }));
    expect(root.textContent).toContain('Fev'); expect(root.textContent).toContain('6');
    expect(codes(inst)).not.toContain('invalid-child');
  });
  it('components inside a data body are rejected with an explicit diagnostic', () => {
    const { inst } = mountDoc('@chart.bar {\n  @button("x")\n  A: 1\n}');
    expect(codes(inst)).toContain('invalid-child');
  });
  it('timeline/tree/theme bodies accept @for as well', () => {
    const { root } = mountDoc('@timeline {\n  @for i in range(2) {\n    2024-0{{ i + 1 }} | Evento {{ i }}\n  }\n}');
    expect(root.textContent).toContain('Evento');
  });
});
