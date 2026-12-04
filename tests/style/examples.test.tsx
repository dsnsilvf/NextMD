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
      const inst = createHost().create({ source: readFileSync(join(dir, f), 'utf8') });
      const r = inst.runtime.render();
      expect(r.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message)).toEqual([]);
      const { container } = render(createElement(NextMDView, { runtime: inst.runtime }));
      expect(container.textContent?.length).toBeGreaterThan(0);
    });
  }
});
