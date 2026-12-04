// @vitest-environment happy-dom
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';
import { buildScene, sceneToSvg, hitTest, type ShapeInput } from '@nextmd/canvas';
import { sanitizePath } from '../../packages/canvas/src/geometry';
import type { RElement } from '@nextmd/core';
import { cleanup } from '../helpers/dom';
import { params, RUNS } from './gen';

afterEach(cleanup);
const registry = createDefaultRegistry();
// Hostile value pool for style/theme/token fuzzing (reproducible via FUZZ_SEED; failures print the seed and a shrunk counterexample).
const evil = fc.constantFrom('red', '#fff', '#12345', 'url(https://e.test/x)', 'expression(1)', '</style><script>1</script>', '1e999', '-1e999', 'calc(1px', ';}body{x:y', '\\00 ', '@import "x"', 'var(--x)', 'javascript:1', 'color.nope', 'color.a', 'primary', '12', '-5', '"', "'", '{{x}}', '', ' ', '\n', 'inherit', 'gold');
const key = fc.constantFrom('bg', 'fg', 'rounded', 'pad', 'border', 'shadow', 'opacity', 'w', 'h', 'gap', 'font', 'size', 'rotate', 'scale', 'z', 'primary', 'color.a', 'color.b', 'spacing.md', 'radius.md');
const BAD = /url\(|@import|expression\(|javascript:|<\/style|<script|;\s*}|\\00|behavior:|NaN|Infinity/i;

describe('fuzz: style engine, tokens, themes, variants never leak unsafe CSS', () => {
  it('arbitrary theme/style/variant/property documents never throw and never emit forbidden output', () => {
    fc.assert(fc.property(fc.array(fc.tuple(key, evil), { minLength: 1, maxLength: 6 }), fc.array(fc.tuple(key, evil), { maxLength: 4 }), fc.array(fc.tuple(key, evil), { maxLength: 4 }), (theme, style, props) => {
      const q = (v: string) => JSON.stringify(v);
      const src = `@theme(t) {\n${theme.map(([k, v]) => `  ${k}: ${q(v)}`).join('\n')}\n}\n@style(s) {\n${style.map(([k, v]) => `  ${k}: ${q(v)}`).join('\n') || '  bg: "red"'}\n  @hover {\n    bg: ${q('red')}\n  }\n}\n@variant(button.v) {\n  bg: "#abcdef"\n}\n@useTheme(t)\n@card(style=s, ${props.map(([k, v]) => `${k}=${q(v)}`).join(', ') || 'pad=1'}) {\n  @button("x", variant="v")\n}`;
      const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source: src });
      const { container } = render(createElement(NextMDView, { runtime: inst.runtime }));
      const css = Array.from(container.querySelectorAll('style')).map((s) => s.textContent).join('\n') + Array.from(container.querySelectorAll('[style]')).map((e) => e.getAttribute('style')).join('\n');
      expect(css).not.toMatch(BAD); expect(container.querySelector('script')).toBeNull();
      cleanup();
    }), params(RUNS));
  });
});

describe('fuzz: geometry', () => {
  const n = fc.oneof(fc.double({ noNaN: false, noDefaultInfinity: false }), fc.integer({ min: -1e9, max: 1e9 }), fc.constantFrom(0, -0, 1e308, -1e308, 5e-324, NaN, Infinity));
  const shapes = ['star', 'ngon', 'triangle', 'diamond', 'arc', 'sector', 'ring', 'arrow', 'rect', 'circle', 'ellipse', 'line'];
  it('arbitrary numbers in any shape: no throw, no NaN/Infinity in the SVG, hit testing stays within its budget', () => {
    fc.assert(fc.property(fc.array(fc.tuple(fc.constantFrom(...shapes), fc.array(n, { minLength: 0, maxLength: 5 })), { minLength: 1, maxLength: 12 }), (list) => {
      const lit = (v: number) => (Number.isNaN(v) ? '0/0' : v === Infinity ? '1e999' : v === -Infinity ? '-1e999' : String(v));
      const src = `@canvas(120,120)\n${list.map(([s, a]) => `  @${s}(${a.map(lit).join(', ')})`).join('\n')}`;
      const c = compile(src, registry); const out = createRuntime(c.document, registry).render();
      const cv = out.nodes.find((x): x is RElement => x.type === 'element' && x.name === 'canvas'); if (!cv) return;
      const scene = buildScene(cv as unknown as ShapeInput);
      expect(sceneToSvg(scene)).not.toMatch(/NaN|Infinity/);
      const r = hitTest(scene, { x: 10, y: 10 }, { budget: 7 }); expect(r.tested).toBeLessThanOrEqual(7);
    }), params(RUNS));
  });
  it('path grammar: whatever sanitizePath accepts contains only grammar characters and finite numbers', () => {
    const tok = fc.oneof(fc.constantFrom('M', 'L', 'H', 'V', 'C', 'S', 'Q', 'T', 'A', 'Z', 'm', 'z', ' ', ',', '-', '.', 'e', '<', '>', ';', 'url(', '\\'), fc.integer({ min: -9999, max: 9999 }).map(String), fc.constantFrom('1e999', '0.5', '.5', '1e5', 'NaN'));
    fc.assert(fc.property(fc.array(tok, { maxLength: 40 }), (parts) => {
      const r = sanitizePath(parts.join(' '));
      if (r !== undefined) { expect(r).toMatch(/^[MmLlHhVvCcSsQqTtAaZz0-9eE.\s+-]+$/); for (const t of r.match(/-?[\d.]+(?:e[+-]?\d+)?/gi) ?? []) expect(Number.isFinite(Number(t))).toBe(true); }
    }), params(RUNS * 3));
  });
});
