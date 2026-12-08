/** Phase 2.7.6.9 (Task B) — weak-model friction diagnostics & docs (Neon low, Hydrogen, Sonnet B07). Offline only. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHost } from '@nextmd/host';
import { TOKEN_DEFS } from '@nextmd/core';
import { warningsOf } from '../benchmarks/ai-harness/run';

const readRun = (file: string) =>
  JSON.parse(readFileSync(`benchmarks/ai-harness/results/${file}`, 'utf8')) as {
    cells: { scenario: string; sample: number; firstErrors: string[]; outputs: string[] }[];
  };
const cellOf = (file: string, scenario: string, sample = 0) =>
  readRun(file).cells.find((c) => c.scenario === scenario && c.sample === sample)!;

function diagsOf(source: string) {
  const host = createHost({ security: { profile: 'trusted' } } as never);
  const inst = host.create({ source } as never);
  inst.runtime.setSurface({ width: 1200 });
  const r = inst.runtime.render();
  const ds = [...inst.diagnostics, ...r.diagnostics];
  inst.runtime.destroy?.();
  return ds;
}

describe('Task B.1 — Unknown theme token "bg" points to canonical "background"', () => {
  it('reproduces unknown-token on bg and suggests canonical token "background" (verified in TOKEN_DEFS)', () => {
    expect(TOKEN_DEFS.some((d) => d.name === 'background')).toBe(true);
    expect(TOKEN_DEFS.some((d) => d.name === 'bg')).toBe(false);

    const bad = '@theme(t) {\n  bg: "#0b1020"\n}\n@useTheme("t")\n@text("hi")\n';
    const d = diagsOf(bad).find((x) => x.code === 'unknown-token');
    expect(d).toBeDefined();
    expect(d!.message).toBe('Unknown theme token "bg"');
    expect(d!.hint).toContain('"background"');
    expect(d!.hint).toContain('@style');

    // Applying the hint compiles clean
    expect(warningsOf(bad.replace('bg:', 'background:'))).toEqual([]);

    // Other unknown tokens get nearest suggestion or token list
    const typo = diagsOf('@theme(t) {\n  primry: "#000"\n}\n@useTheme("t")\n').find((x) => x.code === 'unknown-token');
    expect(typo?.hint).toBe('Did you mean "primary"?');
    const unk = diagsOf('@theme(t) {\n  zzz: "#000"\n}\n@useTheme("t")\n').find((x) => x.code === 'unknown-token');
    expect(unk?.hint).toContain('background');
  });

  it('real Neon low, Hydrogen, and Neon medium#0 B03 round-1 outputs now carry the background hint', () => {
    for (const file of ['run-1796741391174.json', 'run-1796743568797.json', 'run-1796740551332.json']) {
      const c = cellOf(file, 'B03', 0);
      expect(c.firstErrors[0]).toBe('warning:unknown-token: Unknown theme token "bg"');
      const now = warningsOf(c.outputs[0]!).join('\n');
      expect(now, file).toContain('Unknown theme token "bg"');
      expect(now, file).toContain('Use "background" in @theme ("bg" is for @style blocks and component props)');
    }
  });

  it('core.txt and modules/themes.txt explain background vs bg', () => {
    expect(readFileSync('docs/ai/v2/core.txt', 'utf8')).toContain('Theme tokens use `background` (not `bg`');
    expect(readFileSync('docs/ai/v2/modules/themes.txt', 'utf8')).toContain('Use `background` for the page background token (`bg` is for style blocks and component props');
  });
});

describe('Task B.2 — @row(align=baseline) points to real alternative prop items=baseline', () => {
  it('both static invalid-value and runtime bad-prop suggest items=baseline, and items=baseline compiles clean', () => {
    const bad = '@row(gap=1, align=baseline) {\n  @text("$29")\n  @text("/mo")\n}\n';
    const ds = diagsOf(bad);
    const inv = ds.find((x) => x.code === 'invalid-value');
    const bp = ds.find((x) => x.code === 'bad-prop');
    expect(inv?.hint).toBe('Use items=baseline on @row');
    expect(bp?.hint).toBe('Use items=baseline on @row');

    // Applying the suggested fix compiles with zero diagnostics
    expect(warningsOf(bad.replace('align=baseline', 'items=baseline'))).toEqual([]);

    // Typo still suggests nearest value on the same prop (does not regress)
    const typo = diagsOf('@row(align=cente) {\n  @text("x")\n}\n').find((x) => x.code === 'invalid-value');
    expect(typo?.hint).toBe('Did you mean "center"?');
  });

  it('real Neon low and Hydrogen B04 round-1 outputs now carry Use items=baseline on @row', () => {
    for (const file of ['run-1796741391174.json', 'run-1796743568797.json']) {
      const c = cellOf(file, 'B04', 0);
      expect(c.firstErrors.some((e) => e.includes('invalid-value') && e.includes('align'))).toBe(true);
      const now = warningsOf(c.outputs[0]!).join('\n');
      expect(now, file).toContain('Use items=baseline on @row');
    }
  });
});

describe('Task B.3 — @style(sidebar) and style=kicker ("12"/"FOLIO") keep actionable hints and are documented', () => {
  it('Neon low B07#0 (@style(sidebar)) and Hydrogen B09#0 (style=kicker -> "FOLIO", "12") emit accurate actionable hints', () => {
    const b07 = warningsOf(cellOf('run-1796741391174.json', 'B07', 0).outputs[0]!).join('\n');
    expect(b07).toContain('Unknown style "sidebar"');
    expect(b07).toContain('styles the @sidebar component automatically');

    const b09 = warningsOf(cellOf('run-1796743568797.json', 'B09', 0).outputs[0]!).join('\n');
    expect(b09).toContain('Unknown style "FOLIO"');
    expect(b09).toContain('Unknown style "12"');
    expect(b09).toContain('Declared styles: panel, inset, kicker (quote style="..." if a variable or parameter shares the name)');

    // Applying style="kicker" fixes the collision cleanly
    const fixed = [
      '@theme(t) {',
      '  @style(kicker) {',
      '    fs: 11',
      '  }',
      '}',
      '@useTheme("t")',
      '@component C(kicker) {',
      '  @text(kicker, style="kicker")',
      '}',
      '@C("FOLIO 12")',
    ].join('\n');
    expect(warningsOf(fixed)).toEqual([]);

    expect(readFileSync('docs/ai/v2/core.txt', 'utf8')).toContain('Quote `style="name"` if a variable or parameter shares the name');
  });
});

describe('Task B.4 — Undefined variable "ghost" inside expressions hints to quote literal strings', () => {
  it('reproduces bare word in ternary expression and suggests quoting it; quoted form compiles clean', () => {
    const bad = '@state section = "Profile"\n@button("Profile", variant=section == "Profile" ? primary : ghost)\n';
    const d = diagsOf(bad).find((x) => x.code === 'undefined-variable');
    expect(d).toBeDefined();
    expect(d!.message).toBe('Undefined variable "ghost"');
    expect(d!.hint).toContain('"ghost"');
    expect(d!.hint).toContain('Inside expressions');

    // Applying the hint compiles clean
    const ok = '@state section = "Profile"\n@button("Profile", variant=section == "Profile" ? "primary" : "ghost")\n';
    expect(warningsOf(ok)).toEqual([]);
  });

  it('real Sonnet B07#0 (and historical Neon B09#1) now carry the quote-in-expression hint', () => {
    const sonnetB07 = warningsOf(cellOf('run-1796743659939.json', 'B07', 0).outputs[0]!).join('\n');
    expect(sonnetB07).toContain('Undefined variable "ghost"');
    expect(sonnetB07).toContain('Inside expressions, quote literal text ("ghost")');

    const neonOldB09 = warningsOf(cellOf('run-1796674613604.json', 'B09', 1).outputs[0]!).join('\n');
    expect(neonOldB09).toContain('Inside expressions, quote literal text ("ghost")');

    expect(readFileSync('docs/ai/v2/core.txt', 'utf8')).toContain('inside expressions (`cond ? "primary" : "ghost"`), always quote strings');
  });
});

describe('Task B.5 — read-only audit of Hydrogen B07 NavItem unknown-prop + missing-arg', () => {
  it('messages accurately list parameters including act, and passing act=section = "..." compiles clean', () => {
    const hydroB07 = warningsOf(cellOf('run-1796743568797.json', 'B07', 0).outputs[0]!).join('\n');
    expect(hydroB07).toContain('NavItem has no parameter "section"');
    expect(hydroB07).toContain('Parameters: label, iconName, active, act');
    expect(hydroB07).toContain('Parameter "act" of NavItem is not provided');

    const fixed = [
      '@state section = "Profile"',
      '@component NavItem(label, iconName, active: boolean = false, act: action) {',
      '  @button(label, icon=iconName, click=act, variant=active ? "primary" : "ghost")',
      '}',
      '@NavItem("Profile", "user", section == "Profile", act=section = "Profile")',
    ].join('\n');
    expect(warningsOf(fixed)).toEqual([]);
  });
});
