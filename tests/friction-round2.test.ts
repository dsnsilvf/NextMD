/** Phase 2.7.6.6 — friction round 2 (cross-model evidence): minw/minh "full", interpolation-in-string, form-no-action, and built-in list/menu icons. Offline only. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createHost } from '@nextmd/host';
import { ICON_NAMES, compileProps } from '@nextmd/core';
import { ICONS } from '@nextmd/canvas';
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

describe('Task A — minw/minh accept "full" and unified CSS-unit diagnostics', () => {
  const PROPS = ['w', 'h', 'minw', 'maxw', 'minh', 'maxh'] as const;
  const VALS = [720, '50%', 'full', 'auto', 'fit', '100vh', -1, 5000] as const;

  // Baseline before Phase 2.7.6.6: only minw/minh × "full" changes (ERR -> 100%).
  const BEFORE: Record<(typeof PROPS)[number], readonly (string | 'ERR')[]> = {
    w: ['720px', '50%', '100%', 'auto', 'fit-content', 'ERR', '0px', '4000px'],
    h: ['720px', '50%', '100%', 'auto', 'fit-content', 'ERR', '0px', '4000px'],
    minw: ['720px', '50%', 'ERR', 'ERR', 'ERR', 'ERR', '0px', '4000px'],
    maxw: ['720px', '50%', '100%', 'ERR', 'fit-content', 'ERR', '0px', '4000px'],
    minh: ['720px', '50%', 'ERR', 'ERR', 'ERR', 'ERR', '0px', '4000px'],
    maxh: ['720px', '50%', '100%', 'ERR', 'fit-content', 'ERR', '0px', '4000px'],
  };

  it('size prop matrix matches baseline everywhere except minw/minh × "full" (which become 100% and never inherit fit-content)', () => {
    for (const p of PROPS) {
      VALS.forEach((v, idx) => {
        const warns: { code: string; msg: string }[] = [];
        const out = compileProps({ [p]: v }, { warn: (code, msg) => warns.push({ code, msg }) });
        const actual = warns.length ? 'ERR' : String(Object.values(out.box)[0]);
        const expected = (p === 'minw' || p === 'minh') && v === 'full' ? '100%' : BEFORE[p][idx];
        expect(actual, `${p}=${JSON.stringify(v)}`).toBe(expected);
        if (actual === 'ERR') {
          expect(warns[0]!.code).toBe('bad-style-value');
          expect(warns[0]!.msg).toContain('CSS units like vh/vw/rem are not supported');
          expect(warns[0]!.msg).toContain('"full"');
        }
      });
    }
  });

  it('minh="full" and minw="full" render min-height:100% / min-width:100% cleanly; minh="100vh" warns with guidance', () => {
    const ok = runDoc('@box(minw="full", minh="full") {\n  @text("Ok")\n}\n');
    expect(ok.diags.filter((d) => d.severity !== 'info')).toEqual([]);
    expect(ok.html).toContain('min-width:100%');
    expect(ok.html).toContain('min-height:100%');

    const bad = runDoc('@column(minh="100vh") {\n  @text("Hi")\n}\n');
    const d = bad.diags.find((x) => x.code === 'bad-style-value');
    expect(d).toBeDefined();
    expect(d!.severity).toBe('warning');
    expect(d!.message).toContain('minh: must be px (0–4000), a percentage or "full"');
    expect(d!.message).toContain('vh/vw/rem');
  });

  it('Gemini B02 round-1 evidence compiles with zero warnings now that minh="full" is accepted', () => {
    const gem = readFileSync('docs/phase-2.7.6.6/evidence-gemini-B02-round1.mdx2', 'utf8');
    expect(warningsOf(gem)).toEqual([]);
  });
});

describe('Task B — interpolation-in-string hints on real pilot round-2 cases', () => {
  it('all three round-2 patterns emit warning interpolation-in-string with valid concatenation hints that reach warningsOf', () => {
    const cases = [
      {
        src: '@state created = 2\n@badge("{{ created }} created", color=teal)\n',
        hintExpr: '"" + created + " created"',
        fixed: '@state created = 2\n@badge("" + created + " created", color=teal)\n',
        rendered: '2 created',
      },
      {
        src: '@state selected = 42\n@alert.info("Order #{{ selected }} selected.")\n',
        hintExpr: '"Order #" + selected + " selected."',
        fixed: '@state selected = 42\n@alert.info("Order #" + selected + " selected.")\n',
        rendered: 'Order #42 selected.',
      },
      {
        src: '@state selected = 42\n@alert.info("Selected order #{{ selected }}")\n',
        hintExpr: '"Selected order #" + selected',
        fixed: '@state selected = 42\n@alert.info("Selected order #" + selected)\n',
        rendered: 'Selected order #42',
      },
    ];
    for (const c of cases) {
      const { diags } = runDoc(c.src);
      const d = diags.find((x) => x.code === 'interpolation-in-string');
      expect(d, c.src).toBeDefined();
      expect(d!.severity).toBe('warning');
      expect(d!.hint).toContain(c.hintExpr);
      expect(warningsOf(c.src).join('\n')).toContain(c.hintExpr);

      const fixed = runDoc(c.fixed);
      expect(fixed.diags.filter((x) => x.severity !== 'info')).toEqual([]);
      expect(fixed.html).toContain(c.rendered);
    }
  });
});

describe('Task C — form-no-action actionable hint', () => {
  it('resetText without reset and submitText without submit offer both adding the action and removing the label prop', () => {
    const r = runDoc('@state company = "Acme"\n@form(submit=company = company, submitText="Save", resetText="Cancel") {\n  @input("Company", bind=company)\n}\n');
    const rd = r.diags.find((x) => x.code === 'form-no-action');
    expect(rd).toBeDefined();
    expect(rd!.severity).toBe('warning');
    expect(rd!.hint).toBe('Add reset=[...] (e.g. reset=[draft = ""]) or remove resetText');

    const s = runDoc('@state n = 0\n@form(submitText="Save") {\n  @input("X", bind=n)\n}\n');
    const sd = s.diags.find((x) => x.code === 'form-no-action');
    expect(sd).toBeDefined();
    expect(sd!.severity).toBe('warning');
    expect(sd!.hint).toBe('Add submit=<action> (e.g. submit=n++) or remove submitText');
  });

  it('trigger condition is unchanged: setting submit/reset clears form-no-action', () => {
    const ok = runDoc('@state draft = ""\n@form(submit=draft = "ok", submitText="Save", reset=[draft = ""], resetText="Cancel") {\n  @input("Draft", bind=draft)\n}\n');
    expect(ok.diags.filter((x) => x.code === 'form-no-action')).toEqual([]);
  });
});

describe('Task D — built-in list and menu icons', () => {
  it('ICON_NAMES and ICONS are in parity with 35 icons including list and menu', () => {
    expect([...ICON_NAMES].sort()).toEqual(Object.keys(ICONS).sort());
    expect(ICON_NAMES).toHaveLength(35);
    expect(ICON_NAMES).toContain('list');
    expect(ICON_NAMES).toContain('menu');
    for (const target of Object.values(ICON_SUGGESTIONS)) expect(ICON_NAMES).toContain(target);
    expect(Object.hasOwn(ICON_SUGGESTIONS, 'list')).toBe(false);
    expect(Object.hasOwn(ICON_SUGGESTIONS, 'menu')).toBe(false);
  });

  it('@glyph("list"), @glyph("menu"), and icon="list"/"menu" on @button/@navitem emit no unknown-icon and render distinct SVGs', () => {
    for (const src of [
      '@glyph("list")\n',
      '@glyph("menu")\n',
      '@button("Orders", icon="list")\n',
      '@navitem("Orders", icon="list")\n',
      '@button("Menu", icon="menu")\n',
    ]) {
      const { diags } = runDoc(src);
      expect(diags.filter((d) => d.code === 'unknown-icon'), src).toEqual([]);
    }
    const listHtml = runDoc('@glyph("list")\n').html;
    const menuHtml = runDoc('@glyph("menu")\n').html;
    expect(listHtml).toContain('M9 6h11');
    expect(listHtml).toContain('M4 6h.01');
    expect(menuHtml).toContain('M4 6h16');
    expect(listHtml).not.toBe(menuHtml);
  });
});

describe('Task E — repair prompt, token guard, and pilot classification invariance (rounds 1 & 2)', () => {
  it('v2 repair prompt surfaces the updated minh, interpolation-in-string, and form-no-action guidance (offline)', async () => {
    const s = scenarios().find((x) => x.id === 'B02')!;
    const badDoc = [
      '@state draft = ""',
      '@column(minh="100vh") {',
      '  @badge("{{ draft }} items")',
      '  @form(submit=draft = "ok", submitText="Save", resetText="Cancel") {',
      '    @input("Draft", bind=draft)',
      '  }',
      '}',
      '',
    ].join('\n');
    const prompts: string[] = [];
    await runCell(fake((pr) => { prompts.push(pr); return '```mdx2\n' + badDoc + '```'; }), { id: s.id, title: s.title, brief: 'BRIEF', requiredText: s.requiredText }, 0, 1, 'REF', 'nextmd', { protocol: 2 });
    expect(prompts).toHaveLength(2);
    const repair = prompts[1]!;
    expect(repair).toContain('CSS units like vh/vw/rem are not supported');
    expect(repair).toContain('Concatenate instead: "" + draft + " items"');
    expect(repair).toContain('Add reset=[...] (e.g. reset=[draft = ""]) or remove resetText');
  });

  it('docs/ai/v2/core.txt stays within 4000 o200k tokens', async () => {
    const { countTokens } = await import('@nextmd/tokens');
    const tokens = countTokens(readFileSync('docs/ai/v2/core.txt', 'utf8')).o200k;
    expect(tokens).toBeLessThanOrEqual(4000);
  });

  it('stored pilot rounds 1 and 2 keep identical firstTryPass / cleanPass / firstPassSuccess classification', async () => {
    const SC = scenarios();
    for (const file of [
      'benchmarks/ai-harness/results/run-1796606618539.json',
      'benchmarks/ai-harness/results/run-1796668941171.json',
    ]) {
      const pilot = JSON.parse(readFileSync(file, 'utf8')) as {
        cells: { scenario: string; sample: number; firstTryPass: boolean; cleanPass: boolean; firstPassSuccess: boolean; outputs: string[] }[];
      };
      for (const c of pilot.cells) {
        const s = SC.find((x) => x.id === c.scenario)!;
        const re0 = await runCell(fake(() => '```mdx2\n' + c.outputs[0]! + '```'), { id: s.id, title: s.title, brief: 'BRIEF', requiredText: s.requiredText }, c.sample, 0, 'REF', 'nextmd', { protocol: 2 });
        expect(re0.firstTryPass, `${file} ${c.scenario}#${c.sample} firstTryPass`).toBe(c.firstTryPass);
        expect(re0.firstPassSuccess, `${file} ${c.scenario}#${c.sample} firstPassSuccess`).toBe(c.firstPassSuccess);
        const last = c.outputs[c.outputs.length - 1]!;
        const reFinal = await runCell(fake(() => '```mdx2\n' + last + '```'), { id: s.id, title: s.title, brief: 'BRIEF', requiredText: s.requiredText }, c.sample, 0, 'REF', 'nextmd', { protocol: 2 });
        expect(reFinal.cleanPass, `${file} ${c.scenario}#${c.sample} cleanPass`).toBe(c.cleanPass);
      }
    }
  }, 60000);
});
