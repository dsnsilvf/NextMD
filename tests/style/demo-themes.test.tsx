// @vitest-environment happy-dom
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createDefaultRegistry } from '@nextmd/components';
import { parseThemeFile } from '@nextmd/runtime';

const DIR = process.cwd() + '/themes/';
const files = readdirSync(DIR).filter((f) => f.endsWith('.nmdtheme')).sort();
const lum = (hex: string) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!; };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
const hex = (src: string, re: RegExp) => re.exec(src)?.[1];

describe('§17 demonstration themes: public styling only, no renderer code per theme', () => {
  it('there are five themes with distinct personalities', () => {
    expect(files).toEqual(['devtools.nmdtheme', 'editorial.nmdtheme', 'enterprise.nmdtheme', 'mono.nmdtheme', 'saas.nmdtheme']);
  });
  it.each(files)('%s parses cleanly through the SAME theme-file reader as any user theme (data only)', (f) => {
    const t = parseThemeFile(readFileSync(DIR + f, 'utf8'), createDefaultRegistry());
    expect(t.diagnostics.filter((d) => d.severity !== 'info'), JSON.stringify(t.diagnostics)).toEqual([]);
    expect(t.ok).toBe(true); expect(Object.keys(t.themes).length).toBe(1);
  });
  it.each(files)('%s meets WCAG AA text contrast (4.5:1) for text/background, text/surface, muted/background and button fg/bg', (f) => {
    const s = readFileSync(DIR + f, 'utf8'), g = (k: string) => hex(s, new RegExp(`\\n  ${k}: "(#[0-9a-fA-F]{6})"`))!;
    expect(ratio(g('text'), g('background'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(g('text'), g('surface'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(g('muted'), g('background'))).toBeGreaterThanOrEqual(4.5);
    const btn = /@style\(button\) \{\s*bg: "(#[0-9a-f]{6})"\s*fg: "(#[0-9a-f]{6})"/i.exec(s)!;
    expect(ratio(btn[1]!, btn[2]!)).toBeGreaterThanOrEqual(4.5);
  });
  it('themes differ materially (not one palette renamed)', () => {
    const prim = files.map((f) => hex(readFileSync(DIR + f, 'utf8'), /primary: "(#[0-9a-f]{6})"/i));
    expect(new Set(prim).size).toBe(5);
  });
  it('no renderer/runtime/core source mentions any demo theme name (themes are data, not code)', () => {
    const { execSync } = require('node:child_process') as typeof import('node:child_process');
    const out = execSync(`grep -rEl "@theme\((saas|mono|devtools|editorial|enterprise)\)" packages/*/src || true`, { cwd: process.cwd() }).toString().trim();
    expect(out).toBe('');
  });
});
