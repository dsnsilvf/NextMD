import { SPEC_VERSION } from '@nextmd/core';
import type { Arg, Document, Expr, Node, Param } from '@nextmd/core';
import { isIdPart, isIdStart } from './lexer';

/**
 * Canonical source printer (AST → .mdx2 text). `parse(print(parse(x)))` is structurally equal to `parse(x)`.
 * What it does NOT keep: comments (`//`), blank lines between directives, original spacing/quoting, compact one-line blocks and multi-line argument layout —
 * the parser drops them. Indentation is purely cosmetic (two spaces per level). Markdown (including code fences and `{{ }}` interpolation) is preserved verbatim.
 */
const BIN_PREC: Record<string, number> = { '??': 1, '||': 2, '&&': 3, '==': 4, '!=': 4, '<': 5, '>': 5, '<=': 5, '>=': 5, '+': 6, '-': 6, '*': 7, '/': 7, '%': 7, '**': 8 };

const prec = (e: Expr): number => {
  switch (e.type) {
    case 'Assign': return 0;
    case 'Conditional': return 0.5;
    case 'Binary': return BIN_PREC[e.op]!;
    case 'Unary': return 9;
    case 'Member': case 'Index': case 'Call': return 10;
    default: return 11;
  }
};
const isIdent = (s: string) => s.length > 0 && isIdStart(s[0]) && [...s].every((c) => isIdPart(c));

export function quote(s: string): string {
  let out = '"';
  for (const c of s) {
    const code = c.codePointAt(0)!;
    if (c === '"' || c === '\\') out += '\\' + c;
    else if (c === '\n') out += '\\n';
    else if (c === '\t') out += '\\t';
    else if (code < 0x20 || code === 0x7f || (code >= 0xd800 && code <= 0xdfff)) out += '\\u' + code.toString(16).padStart(4, '0');
    else if (code > 0xffff) { const h = Math.floor((code - 0x10000) / 0x400) + 0xd800, l = ((code - 0x10000) % 0x400) + 0xdc00; out += c.length === 2 ? c : '\\u' + h.toString(16) + '\\u' + l.toString(16); }
    else out += c;
  }
  return out + '"';
}

export function printExpr(e: Expr): string {
  const wrap = (x: Expr, need: boolean) => (need ? `(${printExpr(x)})` : printExpr(x));
  switch (e.type) {
    case 'Literal': return e.value === null ? 'null' : typeof e.value === 'string' ? quote(e.value) : String(e.value);
    case 'Identifier': return e.name;
    case 'Member': return `${wrap(e.object, prec(e.object) < 10 || (e.object.type === 'Literal' && typeof e.object.value === 'number'))}${e.optional ? '?.' : '.'}${e.property}`;
    case 'Index': return `${wrap(e.object, prec(e.object) < 10)}[${printExpr(e.index)}]`;
    case 'Call': return `${wrap(e.callee, prec(e.callee) < 10)}(${e.args.map(printExpr).join(', ')})`;
    case 'Unary': return `${e.op}${wrap(e.arg, prec(e.arg) < 9 || e.arg.type === 'Unary')}`;
    case 'Binary': {
      const p = BIN_PREC[e.op]!, right = e.op === '**';
      return `${wrap(e.left, right ? prec(e.left) <= p : prec(e.left) < p)} ${e.op} ${wrap(e.right, right ? prec(e.right) < p : prec(e.right) <= p)}`;
    }
    case 'Conditional': return `${wrap(e.test, prec(e.test) < 1)} ? ${printExpr(e.then)} : ${printExpr(e.else)}`;
    case 'Array': return `[${e.items.map(printExpr).join(', ')}]`;
    case 'Object': return `{ ${e.entries.map((x) => `${isIdent(x.key) ? x.key : quote(x.key)}: ${printExpr(x.value)}`).join(', ')} }`.replace('{  }', '{}');
    case 'Assign': return `${printExpr(e.target)} ${e.op} ${printExpr(e.value)}`;
  }
}

const args = (a: Arg[]) => a.map((x) => (x.name ? `${x.name}=${printExpr(x.value)}` : printExpr(x.value)));
const param = (p: Param) => `${p.name}${p.type ? `: ${p.type}` : ''}${p.default ? ` = ${printExpr(p.default)}` : ''}`;

/** Source information that lets the formatter keep comments and single blank lines (absent for plain AST printing). */
export interface FormatContext { text: string; ext: WeakMap<object, { start: number; end: number }>; comments: { start: number; end: number }[]; next: number }

/** Layout of nested blocks. `readable`: two spaces per level, one blank line kept where the source had one. `compact`: no indentation (it is cosmetic) and no blank lines between nodes; comments are kept. */
export type FormatStyle = 'readable' | 'compact';
let STEP = '  ', KEEP_BLANK = true;

function printNodes(nodes: Node[], ind: string, out: string[], cx?: FormatContext, upTo?: number): void {
  const pad = (s: string) => (s === '' ? '' : ind + s);
  let prevEnd = -1;
  /** Emits the comments that sit before `limit` (offset), keeping one blank line where the source had one. */
  const comments = (limit: number) => {
    while (cx && cx.next < cx.comments.length && cx.comments[cx.next]!.start < limit) {
      const c = cx.comments[cx.next++]!;
      if (KEEP_BLANK && prevEnd >= 0 && /\n[ \t\r]*\n/.test(cx.text.slice(prevEnd, c.start))) out.push('');
      out.push(pad(cx.text.slice(c.start, c.end).trimEnd())); prevEnd = c.end;
    }
  };
  for (const n of nodes) {
    const e = cx?.ext.get(n);
    if (cx && e) {
      comments(e.start);
      if (KEEP_BLANK && prevEnd >= 0 && /\n[ \t\r]*\n/.test(cx.text.slice(prevEnd, e.start))) out.push('');
      prevEnd = e.end;
    }
    switch (n.type) {
      case 'Markdown': for (const l of n.raw.split('\n')) out.push(pad(l)); break;
      case 'State': out.push(pad(`@state ${n.name} = ${printExpr(n.init)}`)); break;
      case 'Computed': out.push(pad(`@computed ${n.name} = ${printExpr(n.expr)}`)); break;
      case 'Component': out.push(pad(`@component ${n.name}${n.params.length ? `(${n.params.map(param).join(', ')})` : ''} {`)); printNodes(n.children, ind + STEP, out, cx, e?.end); out.push(pad('}')); break;
      case 'If': {
        n.branches.forEach((b, i) => {
          const head = i === 0 ? `@if ${printExpr(b.test!)} {` : b.test ? `} @else if ${printExpr(b.test)} {` : '} @else {';
          const be = cx?.ext.get(b);
          if (i > 0) { /* comments before `} @else` belong to the previous body */ }
          out.push(pad(head)); printNodes(b.children, ind + STEP, out, cx, be?.end);
        });
        out.push(pad('}'));
        break;
      }
      case 'For':
        out.push(pad(`@for ${n.index ? `${n.index}, ` : ''}${n.item} in ${printExpr(n.iterable)}${n.key ? ` key=${printExpr(n.key)}` : ''} {`));
        printNodes(n.children, ind + STEP, out, cx, e?.end); out.push(pad('}')); break;
      case 'Element': {
        const a = args(n.args), block = n.children.length > 0;
        // a component without arguments and without a body keeps its parentheses (`@spacer()`); with a body they are dropped (`@card {`)
        const one = a.length || !block ? `@${n.name}(${a.join(', ')})` : `@${n.name}`;
        if (one.length > 160 && a.length > 1 && a.length <= 38) {
          out.push(pad(`@${n.name}(`)); a.forEach((x, i) => out.push(`${ind}  ${x}${i < a.length - 1 ? ',' : ''}`)); out.push(pad(block ? ') {' : ')'));
        } else out.push(pad(block ? `${one} {` : one));
        if (block) { printNodes(n.children, ind + STEP, out, cx, e?.end); out.push(pad('}')); }
        break;
      }
    }
  }
  // comments that trail the last item of a block (before its closing brace) or of the document
  if (cx) comments(upTo === undefined ? Infinity : upTo - 1);
}

export function printDocument(doc: Document, cx?: FormatContext, style: FormatStyle = 'readable'): string {
  const out: string[] = [];
  STEP = style === 'compact' ? '' : '  '; KEEP_BLANK = style !== 'compact';
  if (doc.version !== SPEC_VERSION) out.push(`@nextmd ${doc.version}`);
  try { printNodes(doc.children, '', out, cx); } finally { STEP = '  '; KEEP_BLANK = true; }
  while (out.length && out.at(-1) === '') out.pop();
  return out.join('\n') + '\n';
}
