import { useMemo, useRef } from 'react';
import type { Instance } from '@nextmd/host';

/** Size of the document (real chars / UTF-8 bytes / lines; tokens are an ESTIMATE here — exact tokenizers live in `@nextmd/tokens`, a Node tool), share / import / export, and the rendered tree. */
export const MEASURE_NOTE = 'Tokens ≈ caracteres ÷ 4 (ESTIMATIVA). Contagem real por tokenizer: `@nextmd/tokens` (Node).';
const MAX_HASH = 6000;
export const encodeShare = (s: string) => `#src=${encodeURIComponent(btoa(unescape(encodeURIComponent(s))))}`;
export const decodeShare = (h: string): string | null => { const m = /^#src=(.+)$/.exec(h); if (!m) return null; try { return decodeURIComponent(escape(atob(decodeURIComponent(m[1]!)))); } catch { return null; } };

export function MeasurePanel({ source, setSource, inst }: { source: string; setSource: (s: string) => void; inst: Instance }) {
  const file = useRef<HTMLInputElement>(null);
  const m = useMemo(() => ({ chars: source.length, bytes: new TextEncoder().encode(source).length, lines: source.split('\n').length, tokens: Math.ceil(source.length / 4) }), [source]);
  const link = encodeShare(source), tooBig = link.length > MAX_HASH;
  const tree = useMemo(() => { try { return JSON.stringify(inst.runtime.render().nodes, (k, v) => (typeof v === 'function' ? '[fn]' : v), 1).slice(0, 20000); } catch { return ''; } }, [inst, source]);
  const btn = 'rounded-md border border-line bg-surface px-2.5 py-1 text-xs hover:bg-surface2';
  return (
    <div className="flex flex-col gap-4 p-4 text-sm">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {([['Caracteres', m.chars], ['Bytes (UTF-8)', m.bytes], ['Linhas', m.lines], ['Tokens (estim.)', m.tokens]] as const).map(([k, v]) => <div key={k} className="rounded-md border border-line bg-surface p-2"><dt className="text-xs text-muted">{k}</dt><dd className="m-0 text-lg font-semibold tabular-nums">{v}</dd></div>)}
      </dl>
      <p className="m-0 text-xs text-muted">{MEASURE_NOTE}</p>
      <div className="flex flex-wrap gap-2">
        <button className={btn} disabled={tooBig} title={tooBig ? 'Documento grande demais para um link' : ''} onClick={() => { history.replaceState(null, '', link); void navigator.clipboard?.writeText(location.href); }}>Copiar link</button>
        <button className={btn} onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([source], { type: 'text/plain' })); a.download = 'documento.mdx2'; a.click(); URL.revokeObjectURL(a.href); }}>Exportar .mdx2</button>
        <button className={btn} onClick={() => file.current?.click()}>Importar…</button>
        <input ref={file} type="file" accept=".mdx2,.md,.txt" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f && f.size < 500_000) setSource(await f.text()); e.target.value = ''; }} />
      </div>
      <details open><summary className="cursor-pointer text-xs font-medium">Árvore renderizada (RNode, primeiros 20 KB)</summary><pre className="mt-2 max-h-96 overflow-auto rounded-md border border-line bg-surface2 p-2 font-mono text-[11px]">{tree}</pre></details>
    </div>
  );
}
