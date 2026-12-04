// @vitest-environment happy-dom
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { cleanup } from '../helpers/dom';

afterEach(cleanup);
const dir = join(process.cwd(), 'examples', 'style');
describe('styling examples (single-file, no host JS)', () => {
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.mdx2'))) {
    it(`${f} compiles without errors and renders`, () => {
      const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source: readFileSync(join(dir, f), 'utf8') });
      const r = inst.runtime.render();
      expect(r.diagnostics.filter((d) => d.severity !== 'info').map((d) => `${d.severity}: ${d.message}`)).toEqual([]);
      const { container } = render(createElement(NextMDView, { runtime: inst.runtime }));
      expect(container.textContent?.length).toBeGreaterThan(0);
      // Non-vacuous: styling examples must actually produce generated rules; others must render their key element.
      if (/^0[23]/.test(f)) expect(container.querySelector('style[data-nmd-styles]')?.textContent ?? '').toMatch(/\{[^}]+\}/);
      if (f.startsWith('01')) expect(container.innerHTML).toContain('#4f46e5');
      if (f.startsWith('04')) expect(container.innerHTML).toContain('#059669');
      if (f.startsWith('05')) expect(container.querySelector('nav, [class*="nmd-shell"]')).not.toBeNull();
      if (f.startsWith('06')) expect(container.querySelectorAll('polygon').length + container.querySelectorAll('path').length).toBeGreaterThanOrEqual(4);
    });
  }
});
