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
