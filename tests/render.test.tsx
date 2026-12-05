import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';
import { NextMDView } from '@nextmd/renderer-react';

const registry = createDefaultRegistry();
const html = (src: string, resources = {}) => {
  const c = compile(src, registry);
  const rt = createRuntime(c.document, registry, { resources });
  return { html: renderToStaticMarkup(<NextMDView runtime={rt} />), c, rt };
};
const dir = join(import.meta.dirname, '../examples');
const examples = readdirSync(dir).filter((f) => f.endsWith('.mdx2'));

describe('examples render through the real pipeline', () => {
  for (const f of examples.filter((x) => x !== 'streaming.mdx2')) {
    const src = readFileSync(join(dir, f), 'utf8');
    const expectedErrors = f === 'errors.mdx2' || f === 'strict-tolerant.mdx2';
    it(f, () => {
      const r = html(src);
      const errs = r.c.diagnostics.filter((d) => d.severity === 'error');
      if (expectedErrors) expect(errs.length).toBeGreaterThan(f === 'errors.mdx2' ? 5 : 0); else expect(errs).toEqual([]);
      expect(r.html.length).toBeGreaterThan(50);
      expect(r.rt.render().diagnostics.filter((d) => d.severity === 'error' && !expectedErrors)).toEqual([]);
    });
  }
  it('dashboard has metrics and charts', () => {
    const h = html(readFileSync(join(dir, 'dashboard.mdx2'), 'utf8')).html;
    expect(h).toContain('R$ 24.580'); expect(h).toContain('<svg'); expect(h).toContain('Faturamento'); expect(h).toContain('<table');
  });
  it('calculator is reactive end-to-end', () => {
    const r = html(readFileSync(join(dir, 'calculator.mdx2'), 'utf8'));
    expect(r.html).toContain('249,50');
    r.rt.store.set('quantity', 20);
    const h2 = renderToStaticMarkup(<NextMDView runtime={r.rt} />);
    expect(h2).toContain('998,00'); expect(h2).toContain('Frete grátis!');
  });
  it('diagram produces svg with connectors', () => {
    const h = html(readFileSync(join(dir, 'diagram.mdx2'), 'utf8')).html;
    expect(h).toContain('Autenticado?'); expect(h).toContain('<polygon');
  });
  it('markdown mix: code fences are literal, interpolation works', () => {
    const h = html(readFileSync(join(dir, 'markdown-mix.mdx2'), 'utf8')).html;
    expect(h).toContain('@isto não é um componente'); expect(h).toContain('MUNDO'); expect(h).toContain('<table');
  });
  it('streaming document renders the complete part', () => {
    const src = readFileSync(join(dir, 'streaming.mdx2'), 'utf8');
    const c = compile(src, registry, { streaming: true });
    expect(c.diagnostics.some((d) => d.severity === 'error')).toBe(false);
    const rt = createRuntime(c.document, registry);
    expect(renderToStaticMarkup(<NextMDView runtime={rt} />)).toContain('R$ 10');
  });
});

describe('security', () => {
  it('escapes raw HTML in markdown and interpolations', () => {
    const h = html('@state x = "<img src=x onerror=alert(1)>"\n<script>alert(1)</script>\n\n{{ x }}').html;
    expect(h).not.toContain('<script>'); expect(h).not.toContain('<img src=x');
  });
  it('blocks javascript: links and external images by default', () => {
    const h = html('[x](javascript:alert(1))\n\n![a](https://evil.test/p.png)').html;
    expect(h).not.toContain('href="javascript'); expect(h).not.toContain('<a '); expect(h).not.toContain('src="https://evil.test');
  });
  it('allows external images only for allowed hosts', () => {
    expect(html('![a](https://cdn.ok/p.png)', { allowedHosts: ['cdn.ok'] }).html).toContain('https://cdn.ok/p.png');
    expect(html('@image("https://evil.test/a.png")').html).toContain('unavailable');
  });
  it('escapes text in component props and svg', () => {
    const h = html('@badge("<b onmouseover=x>")\n@canvas(50,50) {\n  @text(1,1,"</text><script>x</script>")\n}').html;
    expect(h).not.toContain('<b onmouse'); expect(h).not.toContain('<script>');
  });
  it('rejects css/color injection', () => {
    const r = html('@badge("x", color="red;background:url(//evil)")');
    expect(r.c.diagnostics.some((d) => d.code === 'invalid-color')).toBe(true);
    expect(r.html).not.toContain('evil');
  });
});

describe('regressions', () => {
  it('slider label renders as text, not serialized JSX', () => {
    const h = html('@state q = 1\n@slider("Quantidade", bind=q, min=1, max=9)').html;
    expect(h).toContain('Quantidade'); expect(h).not.toContain('$$typeof'); expect(h).not.toContain('&quot;props&quot;');
  });
});
