import { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete';
import { forceLinting, linter, lintGutter, type Diagnostic as CmDiag } from '@codemirror/lint';
import { bracketMatching, indentUnit } from '@codemirror/language';
import type { Diagnostic, Registry } from '@nextmd/core';
import { makeCompleter, nextmdHighlight, nextmdLanguage, type Symbols } from './language';

const theme = EditorView.theme({
  '&': { height: '100%', color: 'var(--nmd-fg)', backgroundColor: 'var(--nmd-bg)' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.65' },
  '.cm-content': { caretColor: 'var(--nmd-accent)', padding: '10px 0' },
  '.cm-cursor': { borderLeftColor: 'var(--nmd-accent)' },
  '.cm-gutters': { backgroundColor: 'var(--nmd-surface)', color: 'var(--nmd-muted)', border: 'none', borderRight: '1px solid var(--nmd-border)' },
  '.cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--nmd-accent) 7%, transparent)' },
  '.cm-activeLineGutter': { backgroundColor: 'color-mix(in srgb, var(--nmd-accent) 10%, transparent)', color: 'var(--nmd-fg)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': { background: 'color-mix(in srgb, var(--nmd-accent) 28%, transparent) !important' },
  '.cm-tooltip': { backgroundColor: 'var(--nmd-surface)', color: 'var(--nmd-fg)', border: '1px solid var(--nmd-border)', borderRadius: '8px', overflow: 'hidden' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: 'var(--nmd-accent)', color: '#fff' },
  '.cm-completionDetail': { opacity: '.6', marginLeft: '.8em' },
  '.cm-diagnostic': { fontFamily: 'var(--font-sans)' },
  '.cm-lintRange-error': { backgroundImage: 'none', textDecoration: 'underline wavy var(--nmd-err)', textUnderlineOffset: '3px' },
  '.cm-lintRange-warning': { backgroundImage: 'none', textDecoration: 'underline wavy var(--nmd-warn)', textUnderlineOffset: '3px' },
});

export interface EditorProps {
  value: string; onChange(v: string): void; diagnostics: Diagnostic[]; registry: Registry; getSymbols(): Symbols;
  jump: { line: number; col: number; n: number } | null;
}

export function Editor({ value, onChange, diagnostics, registry, getSymbols, jump }: EditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const diags = useRef(diagnostics);
  const cb = useRef(onChange);
  cb.current = onChange;

  useEffect(() => {
    const toCm = (view: EditorView): CmDiag[] => diags.current.map((d) => {
      const doc = view.state.doc;
      const l = doc.line(Math.min(Math.max(d.span.start.line, 1), doc.lines));
      const from = Math.min(l.from + d.span.start.col - 1, l.to);
      const endLine = doc.line(Math.min(Math.max(d.span.end.line, 1), doc.lines));
      const to = Math.max(Math.min(endLine.from + d.span.end.col - 1, endLine.to), Math.min(from + 1, doc.length));
      return { from, to, severity: d.severity, message: `${d.message}${d.hint ? `\n💡 ${d.hint}` : ''}`, source: d.code };
    });
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(), lintGutter(), highlightActiveLine(), highlightActiveLineGutter(), history(), drawSelection(), bracketMatching(), closeBrackets(),
          indentUnit.of('  '), EditorState.tabSize.of(2),
          keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...completionKeymap, indentWithTab]),
          nextmdLanguage, nextmdHighlight, theme, EditorView.lineWrapping,
          autocompletion({ override: [makeCompleter(registry, getSymbols)], icons: true }),
          linter(toCm, { delay: 0 }),
          EditorView.updateListener.of((u) => { if (u.docChanged) cb.current(u.state.doc.toString()); }),
        ],
      }),
    });
    view.current = v;
    return () => { v.destroy(); view.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registry]);

  useEffect(() => { diags.current = diagnostics; if (view.current) forceLinting(view.current); }, [diagnostics]);
  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);
  useEffect(() => {
    const v = view.current;
    if (!v || !jump) return;
    const l = v.state.doc.line(Math.min(Math.max(jump.line, 1), v.state.doc.lines));
    const pos = Math.min(l.from + jump.col - 1, l.to);
    v.dispatch({ selection: { anchor: pos }, scrollIntoView: true });
    v.focus();
  }, [jump]);

  return <div ref={host} className="h-full min-h-0" />;
}
