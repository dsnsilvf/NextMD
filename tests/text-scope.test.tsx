// @vitest-environment happy-dom
// ADR-2.7.1-02: `@text` is contextual — flow text outside @canvas, drawing text inside it.
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';

function mount(source: string) {
  const host = createHost({ security: { profile: 'trusted' } } as never);
  const inst = host.create({ source } as never);
  const { container } = render(createElement(NextMDView, { runtime: inst.runtime }));
  return { container, codes: [...inst.diagnostics, ...inst.runtime.render().diagnostics].map((d) => d.code) };
}
describe('@text contextual resolution', () => {
  it('outside @canvas it is flow text (positional content, no diagnostics)', () => {
    const m = mount('@row {\n  @text("Total")\n  @text("42")\n}');
    expect(m.container.textContent).toContain('Total'); expect(m.container.textContent).toContain('42');
    expect(m.codes.filter((c) => c === 'unknown-component' || c === 'missing-arg')).toEqual([]);
  });
  it('inside @canvas it is the drawing text (x, y, content), also nested in a group', () => {
    const m = mount('@canvas(120, 60) {\n  @text(60, 30, "Olá")\n  @group {\n    @text(10, 10, "Aninhado")\n  }\n}');
    expect(m.container.querySelector('svg')).not.toBeNull();
    expect(m.container.textContent).toContain('Olá'); expect(m.container.textContent).toContain('Aninhado');
    expect(m.codes).not.toContain('unknown-component');
  });
  it('both coexist in one document without interfering', () => {
    const m = mount('@text("fora")\n@canvas(80, 40) {\n  @text(40, 20, "dentro")\n}\n@text("depois")');
    for (const t of ['fora', 'dentro', 'depois']) expect(m.container.textContent).toContain(t);
  });
});
