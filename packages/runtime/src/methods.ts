/** Phase 2.7.5 — familiar method-call syntax, lowered onto the SAME registered operations as the namespace forms.
 *  `email.includes("@")` and `str.includes(email, "@")` run one implementation. Dispatch is an explicit allowlist keyed by the receiver's RUNTIME type;
 *  nothing is looked up on host objects, so prototypes, constructors and arbitrary properties are unreachable by construction. */
import { FnError, NAMESPACES, type NativeFn } from './functions';

export type Receiver = 'string' | 'list';
export interface Method { receiver: Receiver; name: string; op: string; /** argument kinds after the receiver */ args: readonly ('string' | 'number' | 'any')[]; min: number; returns: 'string' | 'number' | 'boolean' | 'list' | 'any'; /** extra arguments injected to match the familiar (JavaScript) default */ defaults?: readonly unknown[]; note?: string }
const m = (receiver: Receiver, name: string, op: string, args: Method['args'], min: number, returns: Method['returns'], extra: Partial<Method> = {}): Method => ({ receiver, name, op, args, min, returns, ...extra });
export const METHODS: readonly Method[] = Object.freeze([
  m('string', 'includes', 'str.includes', ['string'], 1, 'boolean'),
  m('string', 'startsWith', 'str.startsWith', ['string'], 1, 'boolean'),
  m('string', 'endsWith', 'str.endsWith', ['string'], 1, 'boolean'),
  m('string', 'trim', 'str.trim', [], 0, 'string'),
  m('string', 'toLowerCase', 'str.lower', [], 0, 'string'),
  m('string', 'toUpperCase', 'str.upper', [], 0, 'string'),
  m('string', 'slice', 'str.slice', ['number', 'number'], 0, 'string'),
  m('string', 'split', 'str.split', ['string'], 1, 'list', { note: 'a separator is required (JavaScript would return the whole string)' }),
  m('string', 'replace', 'str.replaceFirst', ['string', 'string'], 2, 'string', { note: 'first occurrence only, like JavaScript; no regular expressions' }),
  m('string', 'replaceAll', 'str.replace', ['string', 'string'], 2, 'string'),
  m('list', 'includes', 'list.includes', ['any'], 1, 'boolean'),
  m('list', 'at', 'list.at', ['number'], 1, 'any'),
  m('list', 'slice', 'list.slice', ['number', 'number'], 0, 'list'),
  m('list', 'join', 'list.join', ['string'], 0, 'string', { defaults: [','], note: 'default separator is "," as in JavaScript' }),
]);
export const METHOD_NAMES: readonly string[] = [...new Set(METHODS.map((x) => x.name))];
export const methodsFor = (r: Receiver): Method[] => METHODS.filter((x) => x.receiver === r);
export const findMethod = (r: Receiver, name: string): Method | undefined => METHODS.find((x) => x.receiver === r && x.name === name);
export const receiverOf = (v: unknown): Receiver | undefined => (typeof v === 'string' ? 'string' : Array.isArray(v) ? 'list' : undefined);

const opFn = (op: string): NativeFn => { const [ns, k] = op.split('.') as [string, string]; const f = NAMESPACES[ns]?.[k]; if (!f) throw new Error(`method table points at missing operation ${op}`); return f; };
/** Validates arity and argument kinds, then runs the registered operation. Throws FnError (reported as `function-error`). */
export function callMethod(meth: Method, recv: unknown, args: unknown[], limits: Parameters<NativeFn['fn']>[1]): unknown {
  const lbl = `${meth.receiver === 'string' ? 'string' : 'list'}.${meth.name}`;
  if (args.length < meth.min || args.length > meth.args.length) throw new FnError(`${lbl}() takes ${meth.min === meth.args.length ? meth.min : `${meth.min} to ${meth.args.length}`} argument(s), got ${args.length}`);
  args.forEach((a, i) => { const k = meth.args[i]!; if (k === 'string' && typeof a !== 'string') throw new FnError(`${lbl}(): argument ${i + 1} must be a string`); if (k === 'number' && typeof a !== 'number') throw new FnError(`${lbl}(): argument ${i + 1} must be a number`); });
  const full = meth.defaults && args.length === 0 ? [...meth.defaults] : args;
  return opFn(meth.op).fn([recv, ...full], limits);
}
