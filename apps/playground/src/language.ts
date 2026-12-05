import { StreamLanguage, HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import type { CompletionContext, CompletionResult, Completion } from '@codemirror/autocomplete';
import type { Registry } from '@nextmd/core';
import { GLOBAL_FUNCTIONS, NAMESPACES } from '@nextmd/runtime';
import { complete as completeValues } from '@nextmd/host';

interface St { fence: string | null; directive: boolean; interp: boolean }
const KEYWORDS = new Set(['state', 'computed', 'if', 'else', 'for', 'component', 'slot', 'nextmd']);

export const nextmdLanguage = StreamLanguage.define<St>({
  startState: () => ({ fence: null, directive: false, interp: false }),
  copyState: (s) => ({ ...s }),
  token(stream, st) {
    if (stream.sol()) { st.directive = false; st.interp = false; if (stream.match(/^\s*\/\//)) { stream.skipToEnd(); return 'comment'; } }
    if (stream.sol()) {
      const f = stream.match(/^\s*(```|~~~)/, false) as RegExpMatchArray | null;
      if (st.fence) { if (f) st.fence = null; stream.skipToEnd(); return 'string'; }
      if (f) { st.fence = f[1]!; stream.skipToEnd(); return 'string'; }
      if (stream.match(/^\s*@(?=[A-Za-z_])/, false)) st.directive = true;
    } else if (st.fence) { stream.skipToEnd(); return 'string'; }
    if (stream.eatSpace()) return null;
    if (!st.directive && !st.interp && !st.fence && /^@[A-Za-z_]/.test(stream.string.slice(stream.pos, stream.pos + 2)) && /[{})]$/.test(stream.string.slice(0, stream.pos).trimEnd())) st.directive = true;
    if (stream.match('{{')) { st.interp = true; return 'meta'; }
    if (st.interp && stream.match('}}')) { st.interp = false; return 'meta'; }
    if (!st.directive && !st.interp) {
      if (stream.sol() && stream.match(/^#{1,6}\s.*/)) return 'heading';
      if (stream.match(/^(\*\*|__)[^*_]+(\*\*|__)/)) return 'strong';
      if (stream.match(/^`[^`]*`/)) return 'string';
      stream.next(); return null;
    }
    if (stream.match(/^@[A-Za-z_][\w.]*/)) { const n = (stream.current().slice(1)); return KEYWORDS.has(n) ? 'keyword' : 'typeName'; }
    if (stream.match(/^"([^"\\]|\\.)*"?/) || stream.match(/^'([^'\\]|\\.)*'?/)) return 'string';
    if (stream.match(/^\d+(\.\d+)?([eE][+-]?\d+)?/)) return 'number';
    if (stream.match(/^(true|false|null)\b/)) return 'atom';
    if (stream.match(/^[A-Za-z_]\w*(?=\s*=[^=])/)) return 'propertyName';
    if (stream.match(/^\b(in)\b/)) return 'keyword';
    if (stream.match(/^[A-Za-z_]\w*/)) return 'variableName';
    if (stream.match(/^(\*\*|==|!=|<=|>=|&&|\|\||\?\?|[+\-*/%<>!=?:]=?)/)) return 'operator';
    stream.next(); return 'punctuation';
  },
  languageData: { commentTokens: { line: '//' } },
});

export const nextmdHighlight = syntaxHighlighting(HighlightStyle.define([
  { tag: t.keyword, color: 'var(--tok-kw)', fontWeight: '600' },
  { tag: t.typeName, color: 'var(--tok-comp)', fontWeight: '600' },
  { tag: t.string, color: 'var(--tok-str)' },
  { tag: t.number, color: 'var(--tok-num)' },
  { tag: t.atom, color: 'var(--tok-num)' },
  { tag: t.propertyName, color: 'var(--tok-prop)' },
  { tag: t.heading, color: 'var(--tok-comp)', fontWeight: '700' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.comment, color: 'var(--nmd-muted)', fontStyle: 'italic' },
  { tag: t.meta, color: 'var(--tok-num)' },
  { tag: t.operator, color: 'var(--nmd-muted)' },
]));

export interface Symbols { states: string[]; computeds: string[]; components: string[] }

export function makeCompleter(registry: Registry, getSymbols: () => Symbols) {
  const fnOptions: Completion[] = [
    ...Object.keys(GLOBAL_FUNCTIONS).map((n) => ({ label: n, type: 'function', detail: 'fn' })),
    ...Object.entries(NAMESPACES).flatMap(([ns, o]) => Object.keys(o).map((k) => ({ label: `${ns}.${k}`, type: 'function', detail: 'fn' }))),
  ];
  return (ctx: CompletionContext): CompletionResult | null => {
    const line = ctx.state.doc.lineAt(ctx.pos);
    const before = line.text.slice(0, ctx.pos - line.from);
    const sym = getSymbols();
    const varOptions: Completion[] = [
      ...sym.states.map((n) => ({ label: n, type: 'variable', detail: '@state' })),
      ...sym.computeds.map((n) => ({ label: n, type: 'variable', detail: '@computed' })),
    ];
    const at = /@([\w.]*)$/.exec(before);
    if (at && !/\(/.test(before.slice(0, at.index))) {
      const comp: Completion[] = registry.all().map((s) => ({
        label: `@${s.name}`, type: 'class', detail: s.category,
        info: () => { const d = document.createElement('div'); d.style.maxWidth = '320px'; d.innerHTML = ''; const b = document.createElement('b'); b.textContent = `@${s.name}(${s.props.filter((p) => p.positional !== false).map((p) => p.name).join(', ')})`; const p = document.createElement('p'); p.textContent = s.doc; d.append(b, p); return d; },
      }));
      const kw: Completion[] = ['state', 'computed', 'if', 'else', 'for', 'component', 'slot'].map((k) => ({ label: `@${k}`, type: 'keyword', detail: 'language' }));
      const user: Completion[] = sym.components.map((n) => ({ label: `@${n}`, type: 'class', detail: 'component' }));
      return { from: ctx.pos - at[0].length, options: [...kw, ...comp, ...user], validFor: /^@[\w.]*$/ };
    }
    const vals = completeValues(registry, ctx.state.doc.toString(), ctx.pos);       // single source of truth for `prop=` values (enum, boolean, variants, styles)
    if (vals.items.length && vals.items.every((i) => i.kind === 'value' || i.kind === 'variant' || i.kind === 'style')) return { from: vals.from, options: vals.items.map((i) => ({ label: i.label, type: 'enum', detail: i.kind })) };
    const call = /^\s*@([\w.]+)\((?:[^()]|\([^()]*\))*$/.exec(before);
    const word = ctx.matchBefore(/[\w.]+/);
    if (call) {
      const spec = registry.get(call[1]!);
      const props: Completion[] = (spec?.props ?? []).map((p) => ({ label: `${p.name}=`, type: 'property', detail: p.type, info: p.doc }));
      const from = word ? word.from : ctx.pos;
      if (!word && !ctx.explicit && !/[(,]\s*$/.test(before)) return null;
      return { from, options: [...props, ...varOptions, ...fnOptions] };
    }
    const interp = /\{\{[^}]*$/.test(before);
    const forOrIf = /^\s*@(if|for|computed|state|else)\b/.test(before);
    if ((interp || forOrIf) && word) return { from: word.from, options: [...varOptions, ...fnOptions] };
    return null;
  };
}
