import { parse as oldParse } from './parser';
import { parse as newParse } from '../../packages/parser/src/parser';
import { migrate } from './migrate';

export const strip = (x: unknown): unknown => Array.isArray(x) ? x.map(strip) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'span' && k !== 'nameSpan').map(([k, v]) => [k, strip(v)])) : x;
export interface Result { out: string; ok: boolean; why?: string }
export function convert(src: string): Result {
  const old = oldParse(src);
  const out = migrate(src);
  const neu = newParse(out);
  const oldErr = old.diagnostics.filter((d) => d.severity === 'error').length;
  const newErr = neu.diagnostics.filter((d) => d.severity === 'error').length;
  if (oldErr !== newErr) return { out, ok: false, why: `errors old=${oldErr} new=${newErr}: ${neu.diagnostics.filter((d) => d.severity === 'error').slice(0, 2).map((d) => d.message).join(' | ')}` };
  const a = JSON.stringify(strip(old.document.children)), b = JSON.stringify(strip(neu.document.children));
  return a === b ? { out, ok: true } : { out, ok: false, why: 'AST differs' };
}
