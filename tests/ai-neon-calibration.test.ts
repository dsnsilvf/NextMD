/** Phase 2.7.6.8 — Gemini 4 Neon friction fixes (px/py, bind-not-state hint, theme font doc, unknown-style hints, sm.bb/br hint, B07 navigation calibration). Offline only. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHost } from '@nextmd/host';
import { compileProps } from '@nextmd/core';
import { verifyRequirements } from '../benchmarks/ai-harness/requirements';
import { runCell, scenarios, warningsOf } from '../benchmarks/ai-harness/run';
import { fake } from '../benchmarks/ai-harness/providers';

const neonRun = JSON.parse(readFileSync('benchmarks/ai-harness/results/run-1796674613604.json', 'utf8')) as {
  cells: { scenario: string; sample: number; outputs: string[] }[];
};
const neonOut = (sc: string, sample: number, round: number) =>
  neonRun.cells.find((c) => c.scenario === sc && c.sample === sample)!.outputs[round]!;

function diagsOf(source: string, width = 1200) {
  const host = createHost({ security: { profile: 'trusted' } } as never);
  const inst = host.create({ source } as never);
  inst.runtime.setSurface({ width });
  const r = inst.runtime.render();
  const ds = [...inst.diagnostics, ...r.diagnostics];
  inst.runtime.destroy?.();
  return ds;
}

describe('Task A — px and py horizontal/vertical padding props', () => {
  it('px and py compile to paddingLeft/Right and paddingTop/Bottom, reject "auto", and preserve other spacing props', () => {
    const warns: string[] = [];
    const c = compileProps({ px: 6, py: 4 }, { warn: (code, msg) => warns.push(`${code}:${msg}`) });
    expect(warns).toEqual([]);
    expect(c.self).toEqual({
      paddingLeft: 'calc(6 * var(--nmd-space, 4px))',
      paddingRight: 'calc(6 * var(--nmd-space, 4px))',
      paddingTop: 'calc(4 * var(--nmd-space, 4px))',
      paddingBottom: 'calc(4 * var(--nmd-space, 4px))',
    });
    expect(c.box).toEqual({});

    for (const p of ['px', 'py'] as const) {
      const bad: string[] = [];
      compileProps({ [p]: 'auto' }, { warn: (code, msg) => bad.push(`${code}:${msg}`) });
      expect(bad, p).toEqual([`bad-style-value:${p}: must be a spacing number`]);
    }

    // Precedence follows declaration order, matching pad × pt/pr/pb/pl and m × mx/my
    const p1 = compileProps({ pad: 4, px: 6 }, {});
    expect(Object.entries(p1.self)).toEqual([
      ['padding', 'calc(4 * var(--nmd-space, 4px))'],
      ['paddingLeft', 'calc(6 * var(--nmd-space, 4px))'],
      ['paddingRight', 'calc(6 * var(--nmd-space, 4px))'],
    ]);
    const p2 = compileProps({ px: 6, pl: 2 }, {});
    expect(p2.self).toEqual({
      paddingLeft: 'calc(2 * var(--nmd-space, 4px))',
      paddingRight: 'calc(6 * var(--nmd-space, 4px))',
    });

    // Existing spacing props unchanged
    const existing = compileProps({ pad: 4, pt: 1, pr: 2, pb: 3, pl: 5, m: 2, mx: 'auto', my: 1 }, {});
    expect(existing.self).toEqual({
      padding: 'calc(4 * var(--nmd-space, 4px))',
      paddingTop: 'calc(1 * var(--nmd-space, 4px))',
      paddingRight: 'calc(2 * var(--nmd-space, 4px))',
      paddingBottom: 'calc(3 * var(--nmd-space, 4px))',
      paddingLeft: 'calc(5 * var(--nmd-space, 4px))',
    });
    expect(existing.box).toEqual({
      margin: 'calc(2 * var(--nmd-space, 4px))',
      marginLeft: 'auto',
      marginRight: 'auto',
      marginTop: 'calc(1 * var(--nmd-space, 4px))',
      marginBottom: 'calc(1 * var(--nmd-space, 4px))',
    });
  });

  it('Neon B06#0 and B06#1 round-1 outputs now compile with zero diagnostics and pass all B06 requirements', () => {
    for (const sample of [0, 1]) {
      const doc = neonOut('B06', sample, 0);
      expect(warningsOf(doc), `B06#${sample}`).toEqual([]);
      expect(verifyRequirements('B06', doc).unmet, `B06#${sample}`).toEqual([]);
    }
  });
});

describe('Task B — bind= on : binding parameters (validator bug fix 2.7.6.8.1)', () => {
  function bindInput(source: string) {
    const host = createHost({ security: { profile: 'trusted' } } as never);
    const inst = host.create({ source } as never);
    inst.runtime.setSurface({ width: 1200 });
    const render = inst.runtime.render();
    const diags = [...inst.diagnostics, ...render.diagnostics].filter((d) => d.severity !== 'info');
    const flat = (ns: any[], o: any[] = []): any[] => { for (const n of ns) if (n?.type === 'element') { o.push(n); flat(n.children ?? [], o); } return o; };
    const input = flat(render.nodes).find((n) => n.name === 'input');
    return { inst, diags, input };
  }

  it('bind=v on a : binding parameter validates clean and updates the caller @state when edited', () => {
    const src = '@state a = ""\n@component F(label, v: binding) {\n  @input(label, bind=v)\n}\n@F("Email", v=a)\n';
    const { inst, diags, input } = bindInput(src);
    expect(diags).toEqual([]);
    expect(input?.props?.bind?.value).toBe('');
    input.props.bind.set('ada@nimbus.io');
    expect(inst.runtime.snapshot().state.a).toBe('ada@nimbus.io');
    inst.runtime.destroy?.();
  });

  it('bind=v.email path on a : binding parameter validates clean and updates the nested caller @state', () => {
    const src = '@state user = { email: "old@nimbus.io" }\n@component F(label, v: binding) {\n  @input(label, bind=v.email)\n}\n@F("Email", v=user)\n';
    const { inst, diags, input } = bindInput(src);
    expect(diags).toEqual([]);
    expect(input?.props?.bind?.value).toBe('old@nimbus.io');
    input.props.bind.set('new@nimbus.io');
    expect((inst.runtime.snapshot().state.user as { email: string }).email).toBe('new@nimbus.io');
    inst.runtime.destroy?.();
  });

  it('plain parameter (without : binding) and @for loop variable remain error:bind-not-state with original truthful hint', async () => {
    const plain = '@state email = "a"\n@component F(emailVal) {\n  @input("Email", bind=emailVal)\n}\n@F(email)\n';
    const dPlain = diagsOf(plain).find((x) => x.code === 'bind-not-state');
    expect(dPlain).toBeDefined();
    expect(dPlain!.severity).toBe('error');
    expect(dPlain!.hint).toContain('declare the parameter as `emailVal: binding` and pass a @state variable');

    const s = scenarios().find((x) => x.id === 'B09')!;
    const prompts: string[] = [];
    await runCell(fake((pr) => { prompts.push(pr); return '```mdx2\n' + plain + '```'; }), { id: s.id, title: s.title, brief: 'BRIEF', requiredText: s.requiredText }, 0, 1, 'REF', 'nextmd', { protocol: 2 });
    expect(prompts[1]).toContain('declare the parameter as `emailVal: binding`');

    const loop = '@state items = ["a", "b"]\n@for it in items key=it {\n  @input("Item", bind=it)\n}\n';
    const dLoop = diagsOf(loop).find((x) => x.code === 'bind-not-state');
    expect(dLoop).toBeDefined();
    expect(dLoop!.severity).toBe('error');
  });

  it('Neon B09#0 and B09#1 round-1 outputs no longer emit bind-not-state; composition doc examples compile clean', () => {
    for (const sample of [0, 1]) {
      const codes = diagsOf(neonOut('B09', sample, 0)).map((d) => d.code);
      expect(codes, `B09#${sample}`).not.toContain('bind-not-state');
    }
    const txt = readFileSync('docs/ai/v2/modules/composition.txt', 'utf8');
    expect(txt).toContain('v: binding');
    expect(txt).not.toContain('pass bound controls via a slot');
    const blocks = [...txt.matchAll(/```mdx2\n([\s\S]*?)```/g)];
    expect(blocks.length).toBeGreaterThan(0);
    for (const b of blocks) expect(warningsOf(b[1]!)).toEqual([]);
  });
});

describe('Task C — single-family font token documented in themes module', () => {
  it('docs/ai/v2/modules/themes.txt documents one family name without commas/quotes and its example compiles clean', () => {
    const txt = readFileSync('docs/ai/v2/modules/themes.txt', 'utf8');
    expect(txt).toContain('ONE family name, without commas or quotes');
    expect(txt).toContain('font: Georgia');
    const blocks = [...txt.matchAll(/```mdx2\n([\s\S]*?)```/g)];
    expect(blocks.length).toBeGreaterThan(0);
    for (const b of blocks) expect(warningsOf(b[1]!)).toEqual([]);
  });
});

describe('Task D — actionable unknown-style hints on real Neon cases', () => {
  it('B07#1 round-1 style=sidebar explains component-named @style; B09#1 round-1 style=eyebrow lists styles and quoting', () => {
    const b07 = warningsOf(neonOut('B07', 1, 0)).join('\n');
    expect(b07).toContain('Unknown style "sidebar"');
    expect(b07).toContain('styles the @sidebar component automatically');

    const b09 = warningsOf(neonOut('B09', 1, 0)).join('\n');
    expect(b09).toContain('Unknown style "MONOGRAPH"');
    expect(b09).toContain('Declared styles:');
    expect(b09).toContain('eyebrow');
    expect(b09).toContain('quote style="..."');

    const typo = warningsOf('@theme(t) {\n  @style(panel) {\n    bg: "#fff"\n  }\n}\n@useTheme("t")\n@box(style=panl) {\n  @text("x")\n}\n').join('\n');
    expect(typo).toContain('Did you mean "panel"?');
  });
});

describe('Task E — sm.bb/sm.br work on component arguments and give a clear hint inside @style blocks', () => {
  it('sm.bb and sm.br compile cleanly on @box and produce a breakpoint-in-style hint inside @style (including Neon B07#0 round 3)', () => {
    expect(warningsOf('@box(border="#000", br=1, sm.br=0, sm.bb=1) {\n  @text("x")\n}\n')).toEqual([]);

    const b07r3 = warningsOf(neonOut('B07', 0, 2)).join('\n');
    expect(b07r3).toContain('Unknown style property "sm.br"');
    expect(b07r3).toContain('Breakpoint prefixes (sm./md./lg.) work on component arguments');
    expect(b07r3).toContain('not inside @style blocks');
  });
});

describe('Task F — B07 navigation accepts button-based section switchers while remaining falsifiable', () => {
  const calB07 = readFileSync('benchmarks/ai-harness/calibration/B07.mdx2', 'utf8');

  it('calibrated B07 reference remains 11/11 verified-success', () => {
    const rq = verifyRequirements('B07', calB07);
    expect(rq.total).toBe(11);
    expect(rq.unmet).toEqual([]);
  });

  it('Neon B07#0 (round 1 & 3) and B07#1 (round 3) now pass navigation; B07#0 round 1 and B07#1 round 3 reach verified-success', async () => {
    const s = scenarios().find((x) => x.id === 'B07')!;
    const sc = { id: s.id, title: s.title, brief: 'BRIEF', requiredText: s.requiredText };

    expect(verifyRequirements('B07', neonOut('B07', 0, 2)).unmet).toEqual([]);
    const r0 = await runCell(fake(() => '```mdx2\n' + neonOut('B07', 0, 0) + '```'), sc, 0, 0, 'REF', 'nextmd', { protocol: 2 });
    expect(r0.verdict).toBe('verified-success');

    const r1 = await runCell(fake(() => '```mdx2\n' + neonOut('B07', 1, 2) + '```'), sc, 1, 0, 'REF', 'nextmd', { protocol: 2 });
    expect(r1.verdict).toBe('verified-success');
  });

  it('a sidebar of inert buttons (no click switching a section state) and a doc without navigation both fail navigation', () => {
    const inert = [
      '@column(w=220) {',
      '  @button("Profile")',
      '  @button("Notifications")',
      '  @button("Appearance")',
      '}',
      '',
    ].join('\n');
    expect(verifyRequirements('B07', inert).unmet).toContain('navigation');

    const noNav = '@heading("Settings", level=1)\n@button("Save")\n@button("Cancel")\n';
    expect(verifyRequirements('B07', noNav).unmet).toContain('navigation');
  });
});

describe('Task G — core token guard and Sonnet pilot classification invariance', () => {
  it('docs/ai/v2/core.txt stays within 4000 o200k tokens', async () => {
    const { countTokens } = await import('@nextmd/tokens');
    expect(countTokens(readFileSync('docs/ai/v2/core.txt', 'utf8')).o200k).toBeLessThanOrEqual(4000);
  });

  it('both stored Sonnet pilot runs keep identical firstTryPass / cleanPass / firstPassSuccess classification', async () => {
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
