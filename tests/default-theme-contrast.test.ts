import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHost } from '@nextmd/host';
// 2.7.2. NOTE (limit found while writing this): the host's `accessibilityReport()` SKIPS colours that come from CSS variables (the default theme), so it
// reports 0 checked pairs for default-theme documents. Contrast of the default tokens is therefore verified here directly from theme.css (WCAG 2.x ratios).
const CSS = readFileSync(join(import.meta.dirname, '../packages/renderer-react/src/theme.css'), 'utf8');
const block = (sel: RegExp) => { const m = sel.exec(CSS)!; return Object.fromEntries([...CSS.slice(m.index).split('}')[0]!.matchAll(/--nmd-([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((x) => [x[1]!, x[2]!])) as Record<string, string>; };
const lum = (h: string) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!; };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
const SCHEMES = { light: block(/:root, \.nmd-root\.nmd-light/), dark: block(/\.dark, \.nmd-root\.nmd-dark/) };
// [foreground token, background token, minimum ratio]: 4.5 normal text, 3 for large text / UI components.
const PAIRS: [string, string, number][] = [['fg', 'bg', 4.5], ['fg', 'surface', 4.5], ['fg', 'surface2', 4.5], ['muted', 'bg', 4.5], ['muted', 'surface', 4.5], ['muted', 'surface2', 4.5], ['accent-fg', 'accent', 4.5], ['accent', 'bg', 4.5], ['accent', 'surface', 4.5], ['ok', 'bg', 4.5], ['warn', 'bg', 4.5], ['err', 'bg', 4.5], ['info', 'bg', 4.5], ['input', 'bg', 3], ['input', 'surface', 3]];
for (const mode of ['light', 'dark'] as const) describe(`default theme tokens (${mode})`, () => {
  for (const [f, b, min] of PAIRS) it(`${f} on ${b} ≥ ${min}`, () => { const t = SCHEMES[mode]; expect(t[f] && t[b], `${f}/${b} must be literal hex in theme.css`).toBeTruthy(); expect(ratio(t[f]!, t[b]!)).toBeGreaterThanOrEqual(min); });
});
describe('reference interfaces pass the host a11y audit (labels etc.)', () => {
  const DIR = join(import.meta.dirname, '../benchmarks/visual/interfaces/default');
  for (const f of readdirSync(DIR).filter((x) => x.endsWith('.mdx2'))) it(f, () => {
    const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source: readFileSync(join(DIR, f), 'utf8') } as never);
    expect(inst.accessibilityReport().issues.filter((i: { severity?: string }) => i.severity === 'error')).toEqual([]);
  });
});
