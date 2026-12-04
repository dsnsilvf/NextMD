// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { createHost } from '@nextmd/host';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { NextMDView } from '@nextmd/renderer-react';

const mount = (source: string) => {
  const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source });
  const { container } = render(createElement(NextMDView, { runtime: inst.runtime }));
  return { container, codes: [...inst.diagnostics, ...inst.runtime.render().diagnostics] };
};
const RICH = `@state rows = [{ n: "Ana", s: "Paid" }, { n: "Bia", s: "Late" }]
@table {
  @thead {
    @tr {
      @th("Customer")
      @th("Status", align=center)
      @th("Actions", align=right)
    }
  }
  @tbody {
    @for r in rows key=r.n {
      @tr {
        @td {
          @row {
            @avatar(r.n)
            {{ r.n }}
          }
        }
        @td(align=center) {
          @badge(r.s, color=green)
        }
        @td(align=right) {
          @button("Details")
        }
      }
    }
  }
}`;

describe('rich semantic tables', () => {
  it('cells hold components; the DOM is a real table with thead/tbody/tr/th/td (not divs)', () => {
    const m = mount(RICH);
    const t = m.container.querySelector('table')!;
    expect(t).not.toBeNull();
    expect(t.querySelectorAll('thead > tr > th').length).toBe(3);
    expect(t.querySelectorAll('tbody > tr').length).toBe(2);
    expect(t.querySelectorAll('tbody > tr > td').length).toBe(6);
    expect(t.querySelectorAll('tbody td button').length).toBe(2);        // interactive content inside cells
    expect(t.querySelectorAll('tbody td span').length).toBeGreaterThan(0); // badge
    expect(t.querySelectorAll('div').length).toBeGreaterThan(0);         // @row inside a cell is allowed…
    expect(t.querySelector('tbody > div, tr > div, thead > div')).toBeNull(); // …but no wrapper ever sits between table parts
    expect(m.codes.filter((d) => d.severity === 'error')).toEqual([]);
    expect(t.querySelector('th[scope=col]')).not.toBeNull();
    expect((t.querySelectorAll('tbody tr:first-child td')[2] as HTMLElement).className).toContain('text-right');
  });
  it('positive control: the compact text table still works and renders a header row', () => {
    const m = mount('@table {\n  A | B\n  1 | 2\n}');
    expect(m.container.querySelectorAll('thead th').length).toBe(2);
    expect(m.container.querySelectorAll('tbody td').length).toBe(2);
  });
  it('adversarial: components cannot be nested in the text table; visual props on table parts are rejected with a diagnostic, not silently ignored', () => {
    const bad = mount('@table {\n  A | B\n  @badge("x")\n}');
    expect(bad.codes.some((d) => d.code === 'invalid-child')).toBe(true);
    const styled = mount('@table {\n  @tbody {\n    @tr(bg="red") {\n      @td("x")\n    }\n  }\n}');
    expect(styled.codes.some((d) => d.code === 'unsupported-prop')).toBe(true);
    expect(styled.container.querySelector('tbody > div')).toBeNull();
  });
  it('a @td outside a @tr is diagnosed (invalid structure)', () => {
    const m = mount('@table {\n  @tbody {\n    @td("x")\n  }\n}');
    expect(m.codes.some((d) => d.code === 'invalid-child')).toBe(true);
  });
});
