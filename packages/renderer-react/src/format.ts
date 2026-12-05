export type ValueFormat = 'number' | 'currency' | 'percent';
let LOC = 'en-US';
/** Number locale for the chart that is rendering right now (set by `useLoc` at the top of each chart component; formatting runs in the same synchronous render). */
export const setLoc = (l: string) => { LOC = l; };
export function fmt(v: unknown, f: string = 'number'): string {
  if (typeof v !== 'number') return v === null || v === undefined ? '' : String(v);
  try {
    if (f === 'currency') return new Intl.NumberFormat(LOC, { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v);
    if (f === 'percent') return new Intl.NumberFormat(LOC, { style: 'percent', maximumFractionDigits: 1 }).format(v);
    return new Intl.NumberFormat(LOC, { notation: Math.abs(v) >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 2 }).format(v);
  } catch { return String(v); }
}
export const niceMax = (v: number): number => {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v)), n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
};
