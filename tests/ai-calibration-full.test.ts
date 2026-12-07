/** Phase 2.7.6.7 — offline calibration of the remaining six scenarios (B01, B03, B04, B06, B07, B09) plus manifest-to-coverage completeness across all B01–B10. No model is called. */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { checkNextMD, runCell, scenarios, warningsOf, briefFor } from '../benchmarks/ai-harness/run';
import { REQUIREMENTS, UNVERIFIABLE, hiddenTextOf, verifyRequirements } from '../benchmarks/ai-harness/requirements';
import { fake } from '../benchmarks/ai-harness/providers';

const REMAINING = ['B01', 'B03', 'B04', 'B06', 'B07', 'B09'] as const;
const ALL = ['B01', 'B02', 'B03', 'B04', 'B05', 'B06', 'B07', 'B08', 'B09', 'B10'] as const;
const SC = scenarios();

/** Uses the new calibrated reference in benchmarks/ai-harness/calibration/ when present, otherwise the historical reference. */
const calRefPath = (id: string) => {
  const cal = `benchmarks/ai-harness/calibration/${id}.mdx2`;
  return existsSync(cal) ? cal : `benchmarks/expressiveness/implementations/nextmd/${id}/main.mdx2`;
};
const calRef = (id: string) => readFileSync(calRefPath(id), 'utf8');
const sc = (id: string) => { const s = SC.find((x) => x.id === id)!; return { id, title: s.title, brief: briefFor(id, 2), requiredText: s.requiredText }; };
const fence = (d: string) => '```mdx2\n' + d + '```';
const seq = (docs: string[]) => { const prompts: string[] = []; let i = 0; return { prompts, p: fake((pr) => { prompts.push(pr); return fence(docs[Math.min(i++, docs.length - 1)]!); }) }; };
const cell = (id: string, doc: string, repairs = 0, protocol: 1 | 2 = 2) => runCell(fake(() => fence(doc)), sc(id), 0, repairs, 'REF', 'nextmd', { protocol });
const rm = (doc: string, re: RegExp | string, to = '') => { const o = doc.replace(re, to); expect(o, `mutation did not apply: ${String(re)}`).not.toBe(doc); return o; };

/** Clean documents (zero warnings, required text present) missing one or more mandatory manifest requirements. */
const INCOMPLETE: Record<(typeof REMAINING)[number], { name: string; doc: string; unmet: string[] }[]> = {
  B01: [
    {
      name: 'card without any icon SVG',
      doc: rm(calRef('B01'), /\n      @canvas\(40, 40, padding=0\) \{[\s\S]*?\n      \}/),
      unmet: ['icon'],
    },
    {
      name: 'text circle placeholder instead of SVG icon',
      doc: rm(calRef('B01'), /@canvas\(40, 40, padding=0\) \{[\s\S]*?\n      \}/, '@box(w=40, h=40, bg="#eef2ff", rounded=full, items=center, justify=center) {\n        @text("$", fg="#4f46e5")\n      }'),
      unmet: ['icon'],
    },
  ],
  B03: [
    {
      name: 'static 4-column metric grid (no responsive reflow)',
      doc: rm(calRef('B03'), '@grid(cols=surface.width < 600 ? 1 : surface.width < 1100 ? 2 : 4, gap=4)', '@grid(cols=4, gap=4)'),
      unmet: ['responsive', 'grid-reflows'],
    },
    {
      name: 'line chart instead of area chart',
      doc: rm(calRef('B03'), '@chart.area(aspect=4, markers=false, stroke=1.5, grid=false, gradient=true)', '@chart.line(aspect=4, markers=false, stroke=1.5, grid=false)'),
      unmet: ['area-chart'],
    },
    {
      name: 'avatar omitted from header',
      doc: rm(calRef('B03'), '\n          @avatar("Ana Lima", 32)'),
      unmet: ['avatar'],
    },
  ],
  B04: [
    {
      name: 'static 3-column grids (no responsive reflow)',
      doc: rm(calRef('B04'), /@grid\(cols=3, md\.cols=1, gap=4\)/g, '@grid(cols=3, gap=4)'),
      unmet: ['responsive', 'grid-reflows'],
    },
    {
      name: 'plan comparison table replaced by plain text lines',
      doc: rm(calRef('B04'), /@table \{[\s\S]*?\n    \}/, '@column(gap=1) {\n      @caption("Projects: 1 / Unlimited / Unlimited")\n    }'),
      unmet: ['comparison-table'],
    },
  ],
  B06: [
    {
      name: 'sold-out product lacks disabled button (only badge)',
      doc: rm(calRef('B06'), '\n                      @button("Unavailable", size=sm, disabled=true)'),
      unmet: ['sold-out'],
    },
    {
      name: 'In stock only toggle is unbound (does not change state)',
      doc: rm(calRef('B06'), '@toggle("In stock only", bind=onlyStock)', '@toggle("In stock only")'),
      unmet: ['in-stock-toggles'],
    },
    {
      name: 'product grid fixed at 4 columns (no responsive reflow)',
      doc: rm(calRef('B06'), '@grid(cols=4, lg.cols=3, md.cols=2, sm.cols=1, gap=4)', '@grid(cols=4, gap=4)'),
      unmet: ['grid-4321', 'grid-reflows'],
    },
  ],
  B07: [
    {
      name: 'navigation item does not switch section',
      doc: rm(calRef('B07'), ', click=section = "notifications"'),
      unmet: ['navigation-switches'],
    },
    {
      name: 'no reusable component or @for (inline @card only)',
      doc: rm(
        rm(calRef('B07'), /@component SettingSection\(title, subtitle = ""\) \{[\s\S]*?\n\}\n\n/),
        /@SettingSection/g,
        '@card',
      ),
      unmet: ['reusable'],
    },
    {
      name: 'validation error prop omitted on email input',
      doc: rm(calRef('B07'), ', error=!str.includes(email, ".") ? "Enter a valid email address" : ""'),
      unmet: ['validation'],
    },
  ],
  B09: [
    {
      name: 'danger button variant omitted (only solid + ghost)',
      doc: rm(calRef('B09'), '\n      @button("Danger", variant=danger)'),
      unmet: ['button-variants'],
    },
    {
      name: 'input error omitted',
      doc: rm(calRef('B09'), ', error=len(code) < 4 ? "Enter at least 4 characters" : ""'),
      unmet: ['input-error'],
    },
    {
      name: 'custom component inlined (no @component)',
      doc: rm(
        rm(calRef('B09'), /@component SpecimenCard\(title, subtitle, tag\) \{[\s\S]*?\n\}\n\n/),
        '@SpecimenCard("Warm paper", "A deliberately non-default editorial identity", "v1.0") {',
        '@card("Warm paper", subtitle="A deliberately non-default editorial identity", gap=3) {\n    @badge("v1.0", color=amber)',
      ),
      unmet: ['custom-component'],
    },
  ],
};

const BROKEN = [
  { name: 'syntax error', doc: '@card(widht=1\n' },
  { name: 'unknown component', doc: '@frobnicate("x")\n' },
];

describe('all 10 scenarios have a verified round-1 reference (protocol 2)', () => {
  it.each(ALL)('%s: calibrated reference achieves verified-success in round 1 with zero warnings', async (id) => {
    const doc = calRef(id);
    expect(warningsOf(doc), id).toEqual([]);
    expect(verifyRequirements(id, doc).unmet, id).toEqual([]);
    const c = await cell(id, doc);
    expect(c, id).toMatchObject({
      pass: true,
      cleanPass: true,
      firstTryPass: true,
      firstPassSuccess: true,
      success: true,
      successRound: 1,
      rounds: 1,
      verdict: 'verified-success',
      firstPassVerdict: 'verified-success',
    });
  });
});

describe.each(REMAINING)('%s: calibrated reference, incomplete and broken fixtures', (id) => {
  it.each(INCOMPLETE[id].map((x) => [x.name, x] as const))('incomplete — %s: clean with required text, fails exact requirements', async (_n, x) => {
    expect(warningsOf(x.doc)).toEqual([]);
    expect(checkNextMD(x.doc, sc(id).requiredText.filter((t) => !hiddenTextOf(id).includes(t))).ok).toBe(true);
    const c = await cell(id, x.doc);
    expect(c.requirements!.unmet).toEqual(x.unmet);
    expect(c.requirements!.status.failedRequirements).toEqual(x.unmet);
    expect(c).toMatchObject({
      cleanPass: true,
      firstPassSuccess: false,
      success: false,
      verdict: 'failed-requirements',
      firstPassVerdict: 'failed-requirements',
    });
  });

  it.each(BROKEN.map((x) => [x.name, x] as const))('broken — %s: failed-validation, never succeeds', async (_n, x) => {
    const c = await cell(id, x.doc);
    expect(c).toMatchObject({ firstPassSuccess: false, success: false, verdict: 'failed-validation' });
    expect(c.cleanPass).toBe(false);
  });

  it('repair prompt v2 lists unmet requirements and never leaks lines from the reference', async () => {
    const x = INCOMPLETE[id][0]!;
    const refDoc = calRef(id);
    const s = seq([x.doc, refDoc]);
    const c = await runCell(s.p, sc(id), 0, 2, 'REF', 'nextmd', { protocol: 2 });
    expect(c).toMatchObject({ firstTryPass: true, firstPassSuccess: false, firstPassVerdict: 'failed-requirements', success: true, successRound: 2, rounds: 2, verdict: 'verified-success' });
    expect(s.prompts).toHaveLength(2);
    expect(s.prompts[1]).toContain('Requirements of the task that the document does not meet yet:');
    for (const u of x.unmet) {
      expect(s.prompts[1]).toContain(`- ${verifyRequirements(id, x.doc).results.find((r) => r.id === u)!.text}`);
    }
    for (const line of refDoc.split('\n').filter((l) => l.trim().length > 40)) {
      expect(s.prompts[1]!.includes(line) && !x.doc.includes(line), `leaked ref line: ${line}`).toBe(false);
    }
  });
});

describe('determinism across all six newly calibrated scenarios', () => {
  const fixtures = REMAINING.flatMap((id) => [
    { id, doc: calRef(id) },
    ...INCOMPLETE[id].map((x) => ({ id, doc: x.doc })),
    { id, doc: BROKEN[0]!.doc },
  ]);

  it('forward and reversed evaluation order yield byte-identical reports', async () => {
    const strip = (c: any) => JSON.stringify({ ...c, ms: 0 });
    const fwd = await Promise.all(fixtures.map((f) => cell(f.id, f.doc)));
    const rev = await Promise.all([...fixtures].reverse().map((f) => cell(f.id, f.doc)));
    expect(fwd.map(strip)).toEqual([...rev].reverse().map(strip));
  }, 120000);
});

describe('manifest-to-(verifiable ∪ unverifiable) completeness for B01–B10', () => {
  /** Explicit mapping of every manifest requirement/design clause across B01–B10 to verifiable IDs, unverifiable IDs, or requiredText. */
  const MANIFEST_MAP: Record<(typeof ALL)[number], Record<string, string[]>> = {
    B01: {
      'design.pageBg..note': ['visual-fidelity'],
      'minSvgs': ['icon'],
      'responsive': ['centering'],
      'requiredText': ['requiredText'],
    },
    B02: {
      'design.card..invalid': ['visual-fidelity', 'invalid', 'disabled', 'checkbox', 'email-editable', 'remember-toggles'],
      'interactive': ['interactive'],
      'responsive': ['mobile-padding'],
      'requiredText': ['requiredText'],
    },
    B03: {
      'design.theme': ['visual-fidelity'],
      'design.layout': ['sidebar', 'metrics', 'area-chart', 'table-rows', 'responsive', 'grid-reflows'],
      'design.chart': ['area-chart', 'chart-data'],
      'design.table': ['table-rows', 'status-chips'],
      'design.avatar': ['avatar'],
      'responsive': ['sidebar-hidden-below-900', 'grid-reflows'],
      'requiredText': ['requiredText'],
    },
    B04: {
      'design.theme': ['visual-fidelity'],
      'design.layout': ['icons', 'cards', 'comparison-table', 'faq', 'responsive', 'grid-reflows', 'pro-highlight'],
      'requiredText': ['requiredText'],
    },
    B05: {
      'design.theme': ['visual-fidelity'],
      'design.layout': ['composer', 'scroll', 'avatars', 'responsive', 'composer-types', 'tablet-mobile-panels'],
      'requiredText': ['requiredText'],
    },
    B06: {
      'design.theme': ['visual-fidelity'],
      'design.layout': ['search', 'search-types', 'in-stock', 'in-stock-toggles', 'price-filter', 'grid-4321', 'grid-reflows', 'pagination', 'sold-out', 'badges'],
      'requiredText': ['requiredText'],
    },
    B07: {
      'req:side navigation': ['navigation'],
      'req:sections': ['navigation', 'navigation-switches'],
      'req:text inputs': ['text-inputs', 'inputs-bound'],
      'req:selects': ['selects'],
      'req:checkboxes': ['checkboxes'],
      'req:toggles': ['toggles'],
      'req:disabled states': ['disabled'],
      'req:validation messages': ['validation', 'validation-behaviour'],
      'req:visual preferences': ['checkboxes', 'selects', 'visual-fidelity'],
      'req:action buttons': ['buttons'],
      'req:reusable components': ['reusable'],
      'design.theme': ['visual-fidelity'],
      'design.layout': ['navigation', 'navigation-switches', 'sidebar-collapse'],
      'requiredText': ['requiredText'],
    },
    B08: {
      'req:geometric shapes': ['shapes'],
      'req:paths': ['path'],
      'req:transforms': ['transform'],
      'req:groups': ['group'],
      'req:shadows': ['shadow'],
      'req:clipping': ['clip-or-mask'],
      'req:masks': ['clip-or-mask'],
      'req:layers': ['group'],
      'req:hit-testing where equivalent': ['hit-testing'],
      'req:free positioning': ['canvas'],
      'design.theme': ['composition-quality'],
      'design.layout': ['canvas', 'scales-with-viewport'],
    },
    B09: {
      'req:custom palette': ['theme', 'distinct-identity'],
      'req:typography': ['theme', 'distinct-identity'],
      'req:spacing': ['styles', 'distinct-identity'],
      'req:borders': ['styles', 'distinct-identity'],
      'req:shadows': ['styles', 'distinct-identity'],
      'req:visual states': ['disabled', 'hover-states'],
      'req:custom components': ['custom-component'],
      'req:variants': ['styles', 'button-variants'],
      'req:light and dark themes': ['light-dark'],
      'design.theme': ['distinct-identity'],
      'design.layout': ['button-variants', 'disabled', 'hover-states', 'card', 'input-error', 'badge', 'light-dark'],
    },
    B10: {
      'design.theme': ['visual-fidelity'],
      'design.layout': ['sidebar', 'navigation-switches', 'search', 'stat-cards', 'sparkline', 'sparkline-geometry', 'tables', 'modal', 'form', 'hidden-content', 'nested-layouts'],
      'requiredText': ['requiredText'],
    },
  };

  it('every manifest requirement[] entry is explicitly mapped, every mapped id exists in REQUIREMENTS ∪ UNVERIFIABLE, and no id is left unclassified', () => {
    for (const id of ALL) {
      const m = JSON.parse(readFileSync(`benchmarks/expressiveness/scenarios/${id}/manifest.json`, 'utf8')) as {
        requirements?: string[];
        design?: Record<string, unknown>;
        requiredText?: string[];
      };
      const map = MANIFEST_MAP[id];
      const vIds = new Set((REQUIREMENTS[id] ?? []).map((r) => r.id));
      const uIds = new Set((UNVERIFIABLE[id] ?? []).map((u) => u.id));
      for (const u of uIds) expect(vIds.has(u), `${id}: duplicate id ${u}`).toBe(false);

      // Every explicit item in manifest.requirements[] must have a `req:<item>` entry
      for (const reqItem of m.requirements ?? []) {
        expect(map[`req:${reqItem}`], `${id}: unmapped manifest requirement "${reqItem}"`).toBeDefined();
      }
      // Every mapped target must exist in REQUIREMENTS ∪ UNVERIFIABLE ∪ {'requiredText'}
      const covered = new Set<string>();
      for (const [clause, targets] of Object.entries(map)) {
        expect(targets.length, `${id} ${clause}`).toBeGreaterThan(0);
        for (const t of targets) {
          if (t === 'requiredText') { expect((m.requiredText ?? []).length, `${id} requiredText`).toBeGreaterThan(0); continue; }
          expect(vIds.has(t) || uIds.has(t), `${id} ${clause}: unknown target "${t}"`).toBe(true);
          covered.add(t);
        }
      }
      // Every declared verifiable and unverifiable id must trace back to at least one manifest clause
      for (const rId of [...vIds, ...uIds]) {
        expect(covered.has(rId), `${id}: requirement/unverifiable "${rId}" not linked to manifest`).toBe(true);
      }
    }
  });
});
