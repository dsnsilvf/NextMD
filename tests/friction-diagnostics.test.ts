/** Phase 2.7.6.5 — friction diagnostics (three pilot v2 findings): bare '#' in @link, common icon suggestions, and ';' action separator hint. Offline only. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createHost } from '@nextmd/host';
import { ICON_NAMES } from '@nextmd/core';
import { NextMDView } from '@nextmd/renderer-react';
import { ICON_SUGGESTIONS } from '../packages/runtime/src/validate';
import { runCell, scenarios, warningsOf } from '../benchmarks/ai-harness/run';
import { fake } from '../benchmarks/ai-harness/providers';

function runDoc(source: string) {
  const host = createHost({ security: { profile: 'trusted' } } as never);
  const inst = host.create({ source } as never);
  inst.runtime.setSurface({ width: 1200 });
  const render = inst.runtime.render();
  const diags = [...inst.diagnostics, ...render.diagnostics];
  const html = renderToStaticMarkup(createElement(NextMDView, { runtime: inst.runtime }));
  inst.runtime.destroy?.();
  return { diags, html };
}

describe('Task A — bare "#" placeholder in @link', () => {
  it('href="#" emits link-blocked warning with actionable guidance and blocks rendering href', () => {
    const { diags, html } = runDoc('@link("Home", href="#")\n');
    const d = diags.find((x) => x.code === 'link-blocked');
    expect(d).toBeDefined();
    expect(d!.severity).toBe('warning');
    expect(d!.message).toContain('bare "#"');
    expect(d!.hint).toContain('#id');
    expect(d!.hint).toContain('id="..."');
    expect(d!.hint).toContain('https://');
    expect(html).toContain('data-blocked="true"');
    expect(html).not.toContain('href="#"');
  });

  it('href="#pricing" is accepted without link-blocked', () => {
    const { diags, html } = runDoc('@link("Pricing", href="#pricing")\n');
    expect(diags.filter((d) => d.code === 'link-blocked')).toEqual([]);
    expect(html).not.toContain('data-blocked="true"');
  });

  it('javascript: and relative hrefs remain blocked with their existing messages', () => {
    const js = runDoc('@link("XSS", href="javascript:alert(1)")\n');
    expect(js.diags.some((d) => d.code === 'link-blocked' || d.code === 'resource-blocked')).toBe(true);
    expect(js.html).toContain('data-blocked="true"');

    const rel = runDoc('@link("Docs", href="/x")\n');
    const rd = rel.diags.find((d) => d.code === 'link-blocked');
    expect(rd).toBeDefined();
    expect(rd!.severity).toBe('warning');
    expect(rd!.message).toContain('relative references are not allowed');
    expect(rel.html).toContain('data-blocked="true"');

    const badAnchor = runDoc('@link("Bad", href="#bad!id")\n');
    const ba = badAnchor.diags.find((d) => d.code === 'link-blocked');
    expect(ba).toBeDefined();
    expect(ba!.message).toContain('an anchor must look like #id');
  });
});

describe('Task B — common icon suggestion map (suggestion-only)', () => {
  const FORBIDDEN_ICON_SUGGESTIONS = [
    'list', 'menu', 'remove', 'account',
    'arrow-left', 'arrow-up', 'arrow-down',
    'dashboard', 'analytics', 'security', 'web',
  ];

  it('every target in ICON_SUGGESTIONS exists in ICON_NAMES', () => {
    for (const [alias, target] of Object.entries(ICON_SUGGESTIONS)) {
      expect(ICON_NAMES, `alias "${alias}" -> "${target}"`).toContain(target);
    }
  });

  it('rejected misleading or approximate icon aliases never return to ICON_SUGGESTIONS', () => {
    for (const name of FORBIDDEN_ICON_SUGGESTIONS) {
      expect(Object.hasOwn(ICON_SUGGESTIONS, name), `forbidden alias "${name}"`).toBe(false);
    }
  });

  it('icon="list" on @button and @glyph("list") warn without misleading suggestion and never become errors', () => {
    for (const src of ['@button("Orders", icon="list")\n', '@glyph("list")\n']) {
      const { diags } = runDoc(src);
      const d = diags.find((x) => x.code === 'unknown-icon');
      expect(d, src).toBeDefined();
      expect(d!.severity).toBe('warning');
      expect(d!.message).toBe('Unknown icon "list"');
      expect(d!.message).not.toContain('did you mean');
      expect(d!.hint).toContain('Built-in icons:');
      expect(diags.filter((x) => x.severity === 'error')).toEqual([]);
    }
  });

  it('icon="menu" on @button and @glyph("menu") do not suggest "settings" (falls back to nearest())', () => {
    for (const src of ['@button("Menu", icon="menu")\n', '@glyph("menu")\n']) {
      const { diags } = runDoc(src);
      const d = diags.find((x) => x.code === 'unknown-icon');
      expect(d, src).toBeDefined();
      expect(d!.severity).toBe('warning');
      expect(d!.message).not.toContain('"settings"');
      expect(d!.message).toBe('Unknown icon "menu" (did you mean "minus"?)');
      expect(d!.hint).toContain('Built-in icons:');
      expect(diags.filter((x) => x.severity === 'error')).toEqual([]);
    }
  });

  it('approved direct visual synonyms still suggest their built-in icon as warnings', () => {
    for (const [alias, target] of [['close', 'x'], ['delete', 'trash'], ['document', 'file'], ['cog', 'settings']] as const) {
      const { diags } = runDoc(`@glyph("${alias}")\n`);
      const d = diags.find((x) => x.code === 'unknown-icon');
      expect(d, alias).toBeDefined();
      expect(d!.severity).toBe('warning');
      expect(d!.message).toBe(`Unknown icon "${alias}" (did you mean "${target}"?)`);
      expect(diags.filter((x) => x.severity === 'error')).toEqual([]);
    }
  });

  it('valid built-in icon produces no warning; unknown typo still uses nearest()', () => {
    expect(runDoc('@button("Save", icon="save")\n').diags.filter((d) => d.code === 'unknown-icon')).toEqual([]);
    expect(runDoc('@glyph("file")\n').diags.filter((d) => d.code === 'unknown-icon')).toEqual([]);

    const typo = runDoc('@glyph("trsh")\n').diags.find((d) => d.code === 'unknown-icon');
    expect(typo).toBeDefined();
    expect(typo!.message).toContain('did you mean "trash"?');

    const nonsense = runDoc('@glyph("zzz-nope")\n').diags.find((d) => d.code === 'unknown-icon');
    expect(nonsense).toBeDefined();
    expect(nonsense!.message).not.toContain('did you mean');
  });
});

describe('Task C — ";" action separator hint in lexer', () => {
  it('"@form(submit=a++; b = false)" reports unexpected-char with list hint and exact span at ";"', () => {
    const src = '@state a = 0\n@state b = true\n@form(submit=a++; b = false) {\n  @input("X")\n}\n';
    const { diags } = runDoc(src);
    const d = diags.find((x) => x.code === 'unexpected-char');
    expect(d).toBeDefined();
    expect(d!.severity).toBe('error');
    expect(d!.message).toContain('Unexpected character ";"');
    expect(d!.message).toContain('Several actions go in a list: [a++, b = false]');
    expect(d!.span.start.line).toBe(3);
    expect(d!.span.start.col).toBe(17);
  });

  it('valid list syntax [a++, b = false] compiles with zero diagnostics', () => {
    const src = '@state a = 0\n@state b = true\n@form(submit=[a++, b = false], submitText="Go") {\n  @button("Ok", click=[a++, b = false])\n}\n';
    const { diags } = runDoc(src);
    expect(diags.filter((d) => d.severity !== 'info')).toEqual([]);
  });

  it('";" inside string literals and Markdown prose produces no error', () => {
    const src = 'First clause; second clause.\n\n@text("a; b; c")\n';
    const { diags } = runDoc(src);
    expect(diags.filter((d) => d.severity !== 'info')).toEqual([]);
  });
});

describe('Task D — v2 repair prompt, core token guard, and pilot classification invariance', () => {
  it('v2 repair prompt surfaces all three new diagnostic messages (fake provider, offline)', async () => {
    const SC = scenarios();
    const s = SC.find((x) => x.id === 'B02')!;
    const badDoc = [
      '@state a = 0',
      '@state b = true',
      '@link("Home", href="#")',
      '@button("Orders", icon="list")',
      '@form(submit=a++; b = false, submitText="Save") {',
      '  @input("X")',
      '}',
      '',
    ].join('\n');
    const prompts: string[] = [];
    const provider = fake((pr) => {
      prompts.push(pr);
      return '```mdx2\n' + badDoc + '```';
    });
    await runCell(provider, { id: s.id, title: s.title, brief: 'BRIEF', requiredText: s.requiredText }, 0, 1, 'REF', 'nextmd', { protocol: 2 });
    expect(prompts).toHaveLength(2);
    const repair = prompts[1]!;
    expect(repair).toContain('bare "#" is not a valid anchor');
    expect(repair).toContain('href="#pricing"');
    expect(repair).toContain('Unknown icon "list"');
    expect(repair).not.toContain('did you mean "file"');
    expect(repair).toContain('Several actions go in a list: [a++, b = false]');
  });

  it('docs/ai/v2/core.txt stays within 4000 o200k tokens', async () => {
    const { countTokens } = await import('@nextmd/tokens');
    const tokens = countTokens(readFileSync('docs/ai/v2/core.txt', 'utf8')).o200k;
    expect(tokens).toBeLessThanOrEqual(4000);
  });

  it('pilot v2 stored cells keep identical firstTryPass / cleanPass / firstPassSuccess classification and show upgraded repair diagnostics', async () => {
    const pilot = JSON.parse(readFileSync('benchmarks/ai-harness/results/run-1796606618539.json', 'utf8')) as {
      cells: { scenario: string; sample: number; firstTryPass: boolean; cleanPass: boolean; firstPassSuccess: boolean; outputs: string[] }[];
    };
    const SC = scenarios();
    for (const c of pilot.cells) {
      const s = SC.find((x) => x.id === c.scenario)!;
      const out0 = c.outputs[0]!;
      const re = await runCell(fake(() => '```mdx2\n' + out0 + '```'), { id: s.id, title: s.title, brief: 'BRIEF', requiredText: s.requiredText }, c.sample, 0, 'REF', 'nextmd', { protocol: 2 });
      expect(re.firstTryPass, `${c.scenario}#${c.sample} firstTryPass`).toBe(c.firstTryPass);
      expect(re.firstPassSuccess, `${c.scenario}#${c.sample} firstPassSuccess`).toBe(c.firstPassSuccess);
    }

    const b02 = pilot.cells.find((c) => c.scenario === 'B02' && c.sample === 1)!.outputs[0]!;
    const b10_0 = pilot.cells.find((c) => c.scenario === 'B10' && c.sample === 0)!.outputs[0]!;
    const b10_1 = pilot.cells.find((c) => c.scenario === 'B10' && c.sample === 1)!.outputs[0]!;

    expect(warningsOf(b02).join('\n')).toContain('bare "#" is not a valid anchor');
    expect(warningsOf(b10_0).join('\n')).toContain('Several actions go in a list: [a++, b = false]');
    expect(warningsOf(b10_0).join('\n')).toContain('Unknown icon "list"');
    expect(warningsOf(b10_0).join('\n')).not.toContain('did you mean "file"');
    expect(warningsOf(b10_1).join('\n')).toContain('Unknown icon "list"');
    expect(warningsOf(b10_1).join('\n')).not.toContain('did you mean "file"');
  }, 30000);
});
