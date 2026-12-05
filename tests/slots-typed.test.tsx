// @vitest-environment happy-dom
// Phase 2.7.1: typed slots — named, required, accepts, max, fallback, scoped data, forwarding, recursion guard.
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';

function mount(source: string) {
  const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never);
  const { container } = render(createElement(NextMDView, { runtime: inst.runtime }));
  return { container, codes: [...inst.diagnostics, ...inst.runtime.render().diagnostics].map((d) => d.code), text: container.textContent ?? '' };
}
describe('typed slots', () => {
  it('fallback content, named fills, required slots', () => {
    const def = '@component Panel() {\n  @card {\n    @slot(header) {\n      Padrão\n    }\n    @slot(required=true)\n  }\n}\n';
    expect(mount(def + '@Panel {\n  corpo\n}').text).toContain('Padrão');
    expect(mount(def + '@Panel {\n  @fill(header) {\n    Meu\n  }\n  corpo\n}').text).toContain('Meu');
    expect(mount(def + '@Panel').codes).toContain('missing-slot');
  });
  it('accepts / max reject wrong or excess content with a diagnostic', () => {
    const def = '@component Row() {\n  @slot(accepts="badge", max=1)\n}\n';
    expect(mount(def + '@Row {\n  @badge("a")\n  @badge("b")\n}').codes).toContain('slot-too-many');
    expect(mount(def + '@Row {\n  @card {\n    x\n  }\n}').codes).toContain('slot-rejects-content');
  });
  it('scoped slot: the component passes data to the caller\'s content', () => {
    const src = '@component List(items) {\n  @for it in items key=it.id {\n    @slot(row, label=it.name, n=it.id)\n  }\n}\n@List(items=[{id: 1, name: "Ana"}, {id: 2, name: "Bia"}]) {\n  @fill(row, as=d) {\n    {{ d.n }}:{{ d.label }};\n  }\n}';
    const m = mount(src); expect(m.codes.filter((c) => c !== 'info')).toEqual([]); expect(m.text).toContain('1:Ana'); expect(m.text).toContain('2:Bia');
  });
  it('forwarding: a wrapper passes its own slot content down to the inner component', () => {
    const src = '@component Inner() {\n  @card {\n    @slot\n  }\n}\n@component Outer() {\n  @Inner {\n    @slot\n  }\n}\n@Outer {\n  encaminhado\n}';
    expect(mount(src).text).toContain('encaminhado');
  });
  it('recursion is bounded: a component that expands itself is reported, not an infinite loop', () => {
    const m = mount('@component Loop() {\n  @Loop\n}\n@Loop');
    expect(m.codes.length).toBeGreaterThan(0);
  });
});
