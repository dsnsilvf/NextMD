/** NextMD language specification version implemented by these packages. */
export const SPEC_VERSION = '0.1';

export interface Position { line: number; col: number }
export interface Span { start: Position; end: Position }

export type Severity = 'error' | 'warning' | 'info';
export interface Diagnostic {
  severity: Severity;
  code: string;
  message: string;
  span: Span;
  hint?: string;
  phase: 'syntax' | 'semantic' | 'runtime';
}

// ---------- Expressions ----------
export type BinaryOp = '+' | '-' | '*' | '/' | '%' | '**' | '==' | '!=' | '<' | '>' | '<=' | '>=' | '&&' | '||' | '??';
export type AssignOp = '=' | '+=' | '-=' | '*=' | '/=';
interface Base { span: Span }
export type Expr =
  | (Base & { type: 'Literal'; value: string | number | boolean | null })
  | (Base & { type: 'Identifier'; name: string })
  | (Base & { type: 'Member'; object: Expr; property: string; optional: boolean })
  | (Base & { type: 'Index'; object: Expr; index: Expr })
  | (Base & { type: 'Call'; callee: Expr; args: Expr[] })
  | (Base & { type: 'Unary'; op: '!' | '-' | '+'; arg: Expr })
  | (Base & { type: 'Binary'; op: BinaryOp; left: Expr; right: Expr })
  | (Base & { type: 'Conditional'; test: Expr; then: Expr; else: Expr })
  | (Base & { type: 'Array'; items: Expr[] })
  | (Base & { type: 'Object'; entries: { key: string; value: Expr }[] })
  | (Base & { type: 'Assign'; op: AssignOp; target: Expr; value: Expr });

// ---------- Document nodes ----------
export interface Arg { name?: string; value: Expr; span: Span }
export type MdPart = string | { expr: Expr };
export interface ElementNode extends Base { type: 'Element'; name: string; nameSpan: Span; args: Arg[]; children: Node[] }
export interface MarkdownNode extends Base { type: 'Markdown'; raw: string; parts: MdPart[] }
export interface IfBranch { test: Expr | null; children: Node[]; span: Span }
export interface IfNode extends Base { type: 'If'; branches: IfBranch[] }
/** `key` is a stable identity expression per item (`@for p in products key=p.id`): reorder/insert/remove keep each item's DOM, state, focus and cache. */
export interface ForNode extends Base { type: 'For'; item: string; index?: string; iterable: Expr; key?: Expr; children: Node[] }
export interface StateNode extends Base { type: 'State'; name: string; init: Expr }
export interface ComputedNode extends Base { type: 'Computed'; name: string; expr: Expr }
/** `value` (default): a computed value. `binding`: a writable reference to caller state. `action`: a declarative action run later. Others type-check a value. */
export type ParamType = 'value' | 'binding' | 'action' | 'string' | 'number' | 'boolean' | 'list' | 'object' | 'any';
export const PARAM_TYPES: readonly ParamType[] = ['value', 'binding', 'action', 'string', 'number', 'boolean', 'list', 'object', 'any'];
export interface Param { name: string; type?: ParamType; default?: Expr }
export interface ComponentNode extends Base { type: 'Component'; name: string; params: Param[]; children: Node[] }
export type Node = ElementNode | MarkdownNode | IfNode | ForNode | StateNode | ComputedNode | ComponentNode;
export interface Document extends Base { type: 'Document'; version: string; children: Node[] }

export function span(line: number, c1: number, c2: number): Span {
  return { start: { line, col: c1 }, end: { line, col: c2 } };
}

/** Same problem reported by the static validator and again at runtime → show it once. */
export function dedupeDiagnostics(ds: Diagnostic[]): Diagnostic[] {
  const seen = new Set<string>(), at = (d: Diagnostic) => `${d.severity}|${d.code}|${d.span.start.line}:${d.span.start.col}`;
  const hinted = new Set(ds.filter((d) => d.hint).map(at));   // the same finding told twice, once with its fix (validator) and once without (runtime wording): keep the one that says what to do
  return ds.filter((d) => { const k = `${d.severity}|${d.code}|${d.message}|${d.span.start.line}:${d.span.start.col}`; if (seen.has(k) || (!d.hint && hinted.has(at(d)))) return false; seen.add(k); return true; });
}
