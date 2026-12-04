// @vitest-environment happy-dom
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { createDefaultRegistry } from '@nextmd/components';
import { parseThemeFile } from '@nextmd/runtime';
import { NextMDView } from '@nextmd/renderer-react';
import { cleanup } from '../helpers/dom';

afterEach(cleanup);
const dir = join(process.cwd(), 'examples', 'style');
describe('theme-file examples (external, host-registered)', () => {
  const reg = createDefaultRegistry();
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.nmdtheme'))) {
    it(`${f} parses statically (values only) and registers`, () => {
      const r = parseThemeFile(readFileSync(join(dir, f), 'utf8'), reg) as unknown as { themes?: Record<string, unknown>; diagnostics?: { severity: string; message: string }[] };
      expect((r.diagnostics ?? []).filter((d) => d.severity === 'error')).toEqual([]);
      expect(Object.keys(r.themes ?? r)).not.toHaveLength(0);
    });
  }
  it('usa-tema-externo.mdx2 selects a library theme only when the host allows external themes', () => {
    const lib = parseThemeFile(readFileSync(join(dir, 'tema-externo-corporativo.nmdtheme'), 'utf8'), reg);
    const src = readFileSync(join(dir, 'usa-tema-externo.mdx2'), 'utf8');
    const on = createHost({ security: { profile: 'trusted' } } as never).create({ source: src, styling: { allowExternalThemes: true, library: (lib as unknown as { themes: Record<string, never> }).themes } as never });
    const off = createHost({ security: { profile: 'trusted' } } as never).create({ source: src });
    const html = (i: typeof on) => render(createElement(NextMDView, { runtime: i.runtime })).container.innerHTML;
    expect(html(on)).toContain('#0f766e');
    cleanup(); expect(html(off)).not.toContain('#0f766e');
  });
});
describe('styling examples (single-file, no host JS)', () => {
  for (const f of readdirSync(dir).filter((x) => /^\d\d-.*\.mdx2$/.test(x))) {
    it(`${f} compiles without errors and renders`, () => {
      const h = createHost({ security: { profile: 'trusted' } } as never);
      const inst = h.create({ source: readFileSync(join(dir, f), 'utf8'), surface: h.createSurface({ type: 'application' }) });
      inst.runtime.setSurface({ width: 900, height: 600 } as never);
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
