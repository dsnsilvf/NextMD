import type { Registry } from '@nextmd/core';

/** One suggestion for an editor. `insert` is what replaces the typed prefix. */
export interface Completion { label: string; kind: 'component' | 'directive' | 'prop' | 'value' | 'variable' | 'style' | 'variant'; detail?: string; insert: string }
export interface CompletionResult { from: number; to: number; items: Completion[] }

const DIRECTIVES: [string, string][] = [['state', '@state name = value'], ['computed', '@computed name = expr'], ['if', '@if cond { … }'], ['else', '@else { … }'], ['for', '@for item in list { … }'], ['component', '@component Name(params) { … }'], ['theme', '@theme(name) { tokens… }'], ['style', '@style(name) { … }'], ['variant', '@variant(comp.name) { … }'], ['useTheme', '@useTheme("name")']];
const MAX_ITEMS = 40;
/** Names declared in the (possibly broken) source, by regex: tolerant by design, because editors complete half-typed documents. */
const declared = (src: string, re: RegExp) => [...new Set([...src.matchAll(re)].map((m) => m[1]!))].slice(0, 200);

const rank = (items: Completion[], prefix: string): Completion[] => {
  const p = prefix.toLowerCase();
  const starts = items.filter((i) => i.label.toLowerCase().startsWith(p)), has = items.filter((i) => !i.label.toLowerCase().startsWith(p) && i.label.toLowerCase().includes(p));
  return [...starts.sort((a, b) => a.label.localeCompare(b.label)), ...has].slice(0, MAX_ITEMS);
};

/**
 * Context-aware completion for `.mdx2` text. Pure, synchronous, bounded; never evaluates the document, never needs it to parse.
 * Contexts: `@` → components/directives · inside `@x(` → property names · after `prop=` → enum/boolean/variant/style values · inside `{{ ` → state names.
 */
export function complete(registry: Registry, source: string, offset: number): CompletionResult {
  const at = Math.max(0, Math.min(offset, source.length)), ls = source.lastIndexOf('\n', at - 1) + 1, line = source.slice(ls, at);
  const none: CompletionResult = { from: at, to: at, items: [] };
  if (line.length > 4000) return none;
  // 1) inside {{ … }}
  const interp = /\{\{[^}]*?([A-Za-z_][\w]*)?$/.exec(line);
  if (interp && line.lastIndexOf('{{') > line.lastIndexOf('}}')) {
    const prefix = interp[1] ?? '';
    const vars = declared(source, /^\s*@(?:state|computed)\s+([A-Za-z_]\w*)/gm).map((n): Completion => ({ label: n, kind: 'variable', insert: n }));
    return { from: at - prefix.length, to: at, items: rank(vars, prefix) };
  }
  // 2) inside the parentheses of a directive on this line
  const scan = (() => { const stack: number[] = []; let q = ''; for (let i = 0; i < line.length; i++) { const c = line[i]!; if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; } if (c === '"' || c === "'" || c === '`') q = c; else if (c === '(') stack.push(i); else if (c === ')') stack.pop(); } return { open: stack.length ? stack[stack.length - 1]! : -1, inString: q !== '' }; })();
  if (scan.inString) return none;
  const open = scan.open;
  if (open >= 0) {
    const head = /@([A-Za-z][\w.]*)\s*$/.exec(line.slice(0, open));
    const spec = head ? registry.get(head[1]!) : undefined;
    const inner = line.slice(open + 1);
    const val = /([A-Za-z_][\w]*)\s*=\s*([A-Za-z_][\w-]*)?$/.exec(inner);
    if (val && spec) {
      const prop = spec.props.find((p) => p.name === val[1]), prefix = val[2] ?? '';
      let items: Completion[] = [];
      if (prop?.type === 'enum' && prop.name !== 'variant') items = prop.values!.map((v) => ({ label: v, kind: 'value', insert: v }));
      else if (prop?.type === 'boolean') items = ['true', 'false'].map((v) => ({ label: v, kind: 'value', insert: v }));
      else if (prop?.name === 'variant') items = declared(source, new RegExp(`@variant\\(\\s*${spec.name.replace(/\W/g, '')}\\.([A-Za-z_][\\w-]*)`, 'g')).map((n) => ({ label: n, kind: 'variant', insert: n }));
      else if (prop?.name === 'style') items = declared(source, /@style\(\s*([A-Za-z_][\w-]*)/g).map((n) => ({ label: n, kind: 'style', insert: n }));
      return { from: at - prefix.length, to: at, items: rank(items, prefix) };
    }
    if (spec) {
      const word = /([A-Za-z_][\w.]*)?$/.exec(inner)![1] ?? '';
      if (/(^|,)\s*[A-Za-z_][\w.]*$/.test(inner) || inner.trim() === '' || /,\s*$/.test(inner)) {
        const given = new Set([...inner.matchAll(/([A-Za-z_][\w.]*)\s*=/g)].map((m) => m[1]!));
        const items = spec.props.filter((p) => p.positional === false && !given.has(p.name)).map((p): Completion => ({ label: p.name, kind: 'prop', detail: `${p.type}${p.values ? ': ' + p.values.join(' | ') : ''} — ${p.doc}`.slice(0, 160), insert: p.name + '=' }));
        return { from: at - word.length, to: at, items: rank(items, word) };
      }
    }
    return none;
  }
  // 3) `@name` being typed
  const dir = /(^|[\s{])@([A-Za-z][\w.]*)?$/.exec(line);
  if (dir) {
    const prefix = dir[2] ?? '';
    const items: Completion[] = [
      ...registry.all().map((s): Completion => ({ label: s.name, kind: 'component', detail: s.doc.slice(0, 120), insert: s.name })),
      ...DIRECTIVES.map(([n, d]): Completion => ({ label: n, kind: 'directive', detail: d, insert: n })),
      ...declared(source, /^\s*@component\s+([A-Za-z_]\w*)/gm).map((n): Completion => ({ label: n, kind: 'component', detail: 'declared in this document', insert: n })),
    ];
    return { from: at - prefix.length, to: at, items: rank(items, prefix) };
  }
  return none;
}
