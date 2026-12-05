// @vitest-environment happy-dom
// Phase 2.7.1: every chart has a text representation (hidden data table) next to the picture.
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';

const mount = (source: string) => { const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never); return render(createElement(NextMDView, { runtime: inst.runtime })).container; };
describe('chart text alternative', () => {
  for (const kind of ['bar', 'line', 'area']) {
    it(`chart.${kind}: svg is an image with a name and the data is available as a table`, () => {
      const c = mount(`@chart.${kind}("Vendas") {\n  Jan: 10\n  Fev: 25\n}`);
      expect(c.querySelector('svg[role=img]')!.getAttribute('aria-label')).toBe('Vendas');
      const t = c.querySelector('table.sr-only')!; expect(t).not.toBeNull();
      expect(t.textContent).toContain('Jan'); expect(t.textContent).toContain('25'); expect(t.querySelector('caption')!.textContent).toBe('Vendas');
    });
  }
  it('control: no data → no table, only the empty notice', () => { expect(mount('@chart.bar("x")').querySelector('table')).toBeNull(); });
});
