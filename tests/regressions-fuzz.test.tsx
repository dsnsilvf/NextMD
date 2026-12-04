// @vitest-environment happy-dom
// Regressions found by the fuzzers (seed 20261204 / 1500 runs). Each documents the original failure.
import { afterEach, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { cleanup } from './helpers/dom';
afterEach(cleanup);
describe('fuzz regressions', () => {
  const h = createHost({ security: { profile: 'untrusted' } } as never);
  const props = ['ease', 'dx', 'dy', 'scale', 'rotate', 'transition', 'animate', 'variant', 'gap', 'pad', 'bg', 'fg', 'href', 'src'];
  const hostile = ['{ toString: false }', '{ valueOf: 1, toString: 2 }', '{ k: { toString: false } }', '[{ toString: false }]'];
  it('object values with a hostile toString never throw while resolving or rendering any universal/style prop', () => {
    let rendered = 0;
    for (const p of props) for (const v of hostile) {
      const inst = h.create({ source: `@card(${p}=${v}) {\n  marker\n}` });
      const { container } = render(createElement(NextMDView, { runtime: inst.runtime, allowUnisolated: true } as never));
      expect(container.textContent, `${p}=${v}`).toContain('marker'); rendered++; cleanup();
    }
    expect(rendered).toBe(props.length * hostile.length);       // control: every combination really rendered
  });
});
