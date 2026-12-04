// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { cleanup } from '../helpers/dom';

afterEach(cleanup);
const show = (source: string, opts: object = {}) => {
  const inst = createHost().create({ source, ...opts });
  const { container } = render(createElement(NextMDView, { runtime: inst.runtime }));
  const css = Array.from(container.querySelectorAll('style')).map((s) => s.textContent).join('\n');
  return { container, css, html: container.innerHTML };
};
const BAD = /url\(|@import|expression\(|javascript:|<\/style|;\s*}|\\00|behavior:/i;

describe('style injection', () => {
  const payloads = ['red;} body{display:none} .x{', 'url(https://evil.test/x)', 'expression(alert(1))', '</style><script>alert(1)</script>', 'red\\00;', '@import "x"'];
  for (const pl of payloads) {
    it(`never reaches generated CSS: ${pl.slice(0, 24)}`, () => {
      const lit = JSON.stringify(pl);
      const r = show(`@theme(t) {\n  primary: ${lit}\n  radius: ${lit}\n}\n@style(s) {\n  bg: ${lit}\n  border: ${lit}\n  @hover {\n    bg: ${lit}\n  }\n}\n@style(ok) {\n  bg: "#112233"\n}\n@card(style=s, bg=${lit}, color=${lit}, shadow=${lit}, pad=${lit}) {\n  x\n}\n@card(style=ok) {\n  y\n}`);
      expect(r.css).toContain('#112233');   // positive control: the stylesheet exists and the benign rule was emitted
      expect(r.css).not.toMatch(BAD);
      expect(r.html).not.toContain('<script');
      expect(r.container.querySelector('script')).toBeNull();
    });
  }
  it('document cannot override protected tokens when the host forbids it', () => {
    const host = createHost({ styling: { protectedTokens: ['color.danger'] } } as never);
    const inst = host.create({ source: '@theme(x) {\n  color.danger: "#00ff00"\n  color.brand: "#123456"\n}\n@useTheme(x)\n@card {\n  hi\n}' });
    const { container } = render(createElement(NextMDView, { runtime: inst.runtime }));
    expect(container.innerHTML).toContain('#123456');   // positive control: the document theme applies
    expect(container.innerHTML).not.toContain('#00ff00');
  });
  it('geometry bomb above the item limit draws nothing (diagnosed)', () => {
    const many = Array.from({ length: 6000 }, (_, i) => `  @star(${i % 90}, 50, 10)`).join('\n');
    const r = show(`@canvas(100,100) {\n${many}\n}`);
    expect(r.container.querySelectorAll('polygon').length).toBe(0);
  });
});
