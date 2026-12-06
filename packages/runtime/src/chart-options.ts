/**
 * Options of the shared chart schema (`chartOpts` in @nextmd/components) that a given chart kind has nothing to draw with.
 * The schema is shared on purpose (a series can change kind without a validation error), so the validator accepts them; the runtime
 * reports each one as an `info` diagnostic instead of dropping it in silence. Evidence for every entry: tests/residual-audit.test.tsx.
 */
const CART = ['grid', 'axes', 'ymin', 'ymax', 'ticks', 'curve', 'gradient', 'radius', 'markers', 'labels', 'stroke', 'legend', 'height', 'aspect'] as const;
const of = (...ok: string[]): string[] => CART.filter((o) => !ok.includes(o));
const CIRCLE = of('legend');   // a donut / pie has no axes, grid, points, domain or corner radius; its size is fixed
export const CHART_INAPPLICABLE: Readonly<Record<string, readonly string[]>> = {
  'chart.bar': of('grid', 'axes', 'ymin', 'ymax', 'ticks', 'gradient', 'radius', 'labels', 'height', 'aspect'),
  'chart.line': of('grid', 'axes', 'ymin', 'ymax', 'ticks', 'curve', 'gradient', 'markers', 'labels', 'stroke', 'height', 'aspect'),
  'chart.area': of('grid', 'axes', 'ymin', 'ymax', 'ticks', 'curve', 'gradient', 'markers', 'labels', 'stroke', 'height', 'aspect'),
  'chart.donut': CIRCLE.filter((o) => o !== 'stroke'),
  'chart.pie': CIRCLE,
  'chart.scatter': of('grid', 'axes', 'height', 'aspect'),
  'chart.radar': of('grid', 'axes', 'stroke', 'height', 'aspect'),
};

/** Kinds whose renderer draws `opt` (the complement of the table above, restricted to the shared options). */
export function chartKindsDrawing(opt: string): string[] { return Object.keys(CHART_INAPPLICABLE).filter((k) => !CHART_INAPPLICABLE[k]!.includes(opt)); }
/** The shared options a kind does draw (everything in the shared schema that the table does not exclude). */
export function chartOptionsDrawn(kind: string, schema: readonly string[]): string[] { const no = CHART_INAPPLICABLE[kind] ?? []; return schema.filter((o) => !no.includes(o)); }
/** The author-facing explanation of an inapplicable option: what happens, who draws it, what to do. */
export function inapplicableChartOption(kind: string, opt: string, schema: readonly string[]): { message: string; hint: string } {
  const by = chartKindsDrawing(opt).map((k) => `@${k}`);
  return { message: `@${kind} does not draw "${opt}": it has no effect here and is ignored`,
    hint: `${by.length ? `"${opt}" is drawn by ${by.join(', ')}. ` : ''}Remove it${by.length ? ' or use one of those kinds' : ''}. @${kind} draws: ${chartOptionsDrawn(kind, schema).join(', ')}` };
}
/** One line for authors: which kinds draw each option that not every kind draws (options with the same set are grouped). Generated, never hand-written. */
export function describeChartApplicability(): string {
  const kinds = Object.keys(CHART_INAPPLICABLE), opts = [...new Set(Object.values(CHART_INAPPLICABLE).flat())];
  const groups = new Map<string, string[]>();
  for (const o of opts) { const k = chartKindsDrawing(o).map((x) => x.replace('chart.', '')); const key = k.join(' '); (groups.get(key) ?? groups.set(key, []).get(key)!).push(o); }
  return [...groups].map(([k, os]) => `${os.join(' ')}: ${k || 'none'}`).join(' · ') + ` (of ${kinds.map((x) => x.replace('chart.', '')).join(' ')})`;
}
