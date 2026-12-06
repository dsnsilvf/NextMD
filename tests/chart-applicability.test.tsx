// @vitest-environment happy-dom
/** Phase 2.7.6.2.3 — D4: chart options advertised as functional but not drawn by a kind. Schema, validator, diagnostics, renderer and generated documentation must agree. */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { createElement } from 'react';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { compile, CHART_INAPPLICABLE, chartKindsDrawing, describeChartApplicability } from '@nextmd/runtime';
import { createDefaultRegistry } from '@nextmd/components';

afterEach(cleanup);
const reg = createDefaultRegistry();
const norm = (h: string) => h.replace(/:r[0-9a-z]+:/g, '').replace(/nmd-g\d+/g, 'g');
const KINDS = ['bar', 'line', 'area', 'donut', 'pie', 'scatter', 'radar'];
const VAL: Record<string, string[]> = { aspect: ['2', '0.5'], color: ['green'], colors: ['["#e11","#1e1","#11e"]'], stroke: ['6'], grid: ['false'], axes: ['false'], legend: ['true', 'false'], labels: ['true', 'false'], markers: ['false'], tooltip: ['false'], ymin: ['-5'], ymax: ['50'], ticks: ['8'], curve: ['true'], gradient: ['true'], radius: ['12'], height: ['300', '90'], xlabel: ['"X"'], ylabel: ['"Y"'], yscale: ['log'], format: ['currency'], title: ['"T"'] };
const GENERAL = new Set(['data', 'id']);   // not options of the shared chart schema (the body/data source and the identifier)
const bodies = (k: string) => (k === 'scatter' ? ['1: 3\n2: 5\n3: 2\n4: 9'] : ['A: 3\nB: 5\nC: 2\nD: 9', 'A: 3, 4\nB: 5, 1\nC: 2, 6\nD: 9, 2']);
const src = (k: string, a: string, b: string) => `@chart.${k}${a ? `(${a})` : ''} {\n${b}\n}`;
function mount(source: string) {
  const inst: any = createHost({ security: { profile: 'trusted' } } as never).create({ source } as never); inst.runtime.setSurface({ width: 800 });
  const view = render(createElement(NextMDView, { runtime: inst.runtime, allowUnisolated: true } as never));
  const html = norm(view.container.innerHTML), all = [...compile(source, reg).diagnostics, ...inst.runtime.render().diagnostics] as any[]; cleanup(); return { html, all };
}

describe('applicability matrix: schema × validator × renderer × diagnostic', () => {
  it('every option of every chart kind in the schema is classified by the probe (a new option cannot slip in unclassified)', () => {
    for (const k of KINDS) for (const p of reg.get(`chart.${k}`)!.props) if (!p.universal && !GENERAL.has(p.name)) expect(Object.keys(VAL), `chart.${k}.${p.name}`).toContain(p.name);
  });
  for (const k of KINDS) it(`chart.${k}: an option is drawn ⇔ it is not in CHART_INAPPLICABLE; ignored ones are said once and never warn`, () => {
    const no = CHART_INAPPLICABLE[`chart.${k}`] ?? [];
    for (const o of Object.keys(VAL)) {
      if (!reg.get(`chart.${k}`)!.props.some((p) => p.name === o)) continue;
      let effect = false, said = false; const bad: string[] = [];
      for (const b of bodies(k)) { const base = mount(src(k, '', b)).html; for (const v of VAL[o]!) { const m = mount(src(k, `${o}=${v}`, b)); if (m.html !== base) effect = true; if (m.all.some((d) => d.code === 'inapplicable-prop')) said = true; bad.push(...m.all.filter((d) => d.severity !== 'info').map((d) => d.code)); } }
      expect(bad, `${k}.${o}: previously accepted documents must stay free of errors/warnings`).toEqual([]);
      if (no.includes(o)) { expect(effect, `${k}.${o} is declared inapplicable but changes the picture`).toBe(false); expect(said, `${k}.${o} ignored in silence`).toBe(true); }
      else { expect(effect, `${k}.${o} is advertised as applicable but changes nothing`).toBe(true); expect(said, `${k}.${o} falsely reported as inapplicable`).toBe(false); }
    }
  });
  it('the table has 52 entries (D4), all of them real schema options', () => {
    const all = Object.entries(CHART_INAPPLICABLE).flatMap(([k, os]) => os.map((o) => [k, o] as const));
    expect(all.length).toBe(52);
    for (const [k, o] of all) expect(reg.get(k)!.props.some((p) => p.name === o), `${k}.${o}`).toBe(true);
  });
});

describe('diagnostics are accurate and actionable', () => {
  const diag = (s: string) => mount(s).all.filter((d) => d.code === 'inapplicable-prop');
  it('names the kind and option, says it has no effect, points to the kinds that draw it and lists what the kind draws', () => {
    const [d] = diag('@chart.bar(curve=true) {\n  A: 1\n}');
    expect(d.severity).toBe('info'); expect(d.message).toContain('@chart.bar does not draw "curve"'); expect(d.message).toContain('no effect');
    expect(d.hint).toContain('@chart.line'); expect(d.hint).toContain('@chart.area'); expect(d.hint).toMatch(/@chart\.bar draws: .*grid/);
    expect(d.hint).not.toContain('curve,');
    expect(chartKindsDrawing('curve').sort()).toEqual(['chart.area', 'chart.line']);
  });
  it('catches the positional form too (the donut/pie height slot was ignored in silence)', () => {
    for (const k of ['donut', 'pie']) { const r = diag(`@chart.${k}("T", 300) {\n  A: 1\n}`); expect(r.length, k).toBe(1); expect(r[0].message).toContain('"height"'); }
    expect(diag('@chart.bar("T", 300) {\n  A: 1\n}')).toEqual([]);
  });
  it('an unknown option never suggests, as a fix, one the kind ignores', () => {
    const d = compile('@chart.bar(zzz=1) {\n  A: 1\n}', reg).diagnostics.find((x: any) => x.code === 'unknown-prop') as any;
    const listed = String(d.hint).replace('Properties: ', '').split(', ');
    for (const o of CHART_INAPPLICABLE['chart.bar']!) expect(listed).not.toContain(o);
    expect(listed).toContain('grid');
  });
  it('compat: info only — strict compilation of a document that uses every ignored option still has no errors or warnings', () => {
    const doc = '@chart.pie(curve=true, markers=false, grid=false, stroke=3, ymin=0, radius=4) {\n  A: 1\n  B: 2\n}';
    expect(compile(doc, reg).diagnostics.filter((d: any) => d.severity !== 'info')).toEqual([]);
  });
});

describe('generated documentation never advertises an ignored option as functional', () => {
  const FILES = ['docs/ai/llms.txt', 'docs/ai/catalog.generated.txt', 'docs/ai/guide.txt', 'docs/ai/v2/core.txt', 'docs/ai/v2/complete.txt', ...readdirSync('docs/ai/v2/modules').map((f) => `docs/ai/v2/modules/${f}`), 'docs/phase-2.7.5/generated/ai-reference.txt', 'docs/components.md'];
  const text = (f: string) => readFileSync(join(process.cwd(), f), 'utf8');
  const split = (s: string): string[] => { const out: string[] = []; let d = 0, cur = ''; for (const ch of s) { if ('([{'.includes(ch)) d++; if (')]}'.includes(ch)) d--; if (ch === ',' && d === 0) { out.push(cur.trim()); cur = ''; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; };
  it('no chart signature or property table lists an option its kind ignores (was 52 per surface)', () => {
    for (const f of FILES) { const t = text(f);
      for (const [k, no] of Object.entries(CHART_INAPPLICABLE)) {
        for (const m of t.matchAll(new RegExp(`@${k.replace('.', '\\.')}\\(((?:[^()]|\\([^()]*\\))*)\\)`, 'g'))) for (const tok of split(m[1]!)) { const n = /^([A-Za-z]\w*)/.exec(tok)?.[1]; if (n) expect(no, `${f}: @${k}(${tok})`).not.toContain(n); }
        if (f.endsWith('components.md')) { const sec = t.split(/^### /m).find((x) => x.startsWith(`\`@${k}\``))!; for (const o of no) expect(sec, `${f} ${k}.${o}`).not.toMatch(new RegExp(`^\\| \`${o}\``, 'm')); expect(sec, `${f} ${k}`).toContain('**not drawn**'); }
      } }
  });
  it('the applicability line is generated from the table and present in the catalog and in the Core', () => {
    const line = describeChartApplicability();
    for (const f of ['docs/ai/catalog.generated.txt', 'docs/ai/llms.txt', 'docs/ai/v2/core.txt', 'docs/ai/v2/complete.txt']) expect(text(f), f).toContain(line);
    expect(line).toMatch(/curve markers: line area/);
  });
  it('the Core stays within 4 000 o200k tokens', async () => {
    const { countTokens } = await import('@nextmd/tokens'); expect(countTokens(text('docs/ai/v2/core.txt')).o200k).toBeLessThanOrEqual(4000);
  });
});
