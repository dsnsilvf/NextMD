import { useState, useSyncExternalStore } from 'react';
import type { Diagnostic } from '@nextmd/core';
import type { Runtime } from '@nextmd/runtime';

export function Problems({ items, onJump }: { items: Diagnostic[]; onJump(d: Diagnostic): void }) {
  if (!items.length) return <div className="px-3 py-2 text-xs text-muted">✓ Sem problemas</div>;
  const color = { error: 'text-err', warning: 'text-warn', info: 'text-info' } as const;
  return (
    <ul className="m-0 list-none p-0 text-xs">
      {items.map((d, i) => (
        <li key={i}>
          <button onClick={() => onJump(d)} className="flex w-full items-start gap-2 px-3 py-1.5 text-left hover:bg-surface2">
            <span className={`mt-px font-bold ${color[d.severity]}`}>{d.severity === 'error' ? '●' : d.severity === 'warning' ? '▲' : 'ℹ'}</span>
            <span className="flex-1"><span>{d.message}</span>{d.hint ? <span className="block text-muted">💡 {d.hint}</span> : null}</span>
            <span className="shrink-0 font-mono text-muted">{d.span.start.line}:{d.span.start.col} · {d.code}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

const SKIP = new Set(['span', 'nameSpan']);
function Tree({ name, value, depth, spans }: { name?: string; value: unknown; depth: number; spans: boolean }) {
  const [open, setOpen] = useState(depth < 3);
  const isObj = value !== null && typeof value === 'object';
  const label = name !== undefined ? <span className="text-accent">{name}: </span> : null;
  if (!isObj) return <div className="pl-4 font-mono">{label}<span className={typeof value === 'string' ? 'text-ok' : 'text-warn'}>{JSON.stringify(value)}</span></div>;
  const entries = Object.entries(value as object).filter(([k]) => spans || !SKIP.has(k));
  const tag = Array.isArray(value) ? `[${entries.length}]` : (value as { type?: string }).type ?? '{…}';
  return (
    <div className="pl-4 font-mono">
      <button onClick={() => setOpen(!open)} className="text-left hover:text-accent">{open ? '▾' : '▸'} {label}<span className="font-semibold">{tag}</span>{(value as { name?: string }).name ? <span className="text-muted"> {(value as { name?: string }).name}</span> : null}</button>
      {open ? entries.filter(([k]) => k !== 'type').map(([k, v]) => <Tree key={k} name={k} value={v} depth={depth + 1} spans={spans} />) : null}
    </div>
  );
}
export function AstView({ doc }: { doc: unknown }) {
  const [spans, setSpans] = useState(false);
  return (
    <div className="p-3 text-xs">
      <label className="mb-2 flex items-center gap-2 text-muted"><input type="checkbox" checked={spans} onChange={(e) => setSpans(e.target.checked)} />mostrar spans</label>
      <Tree value={doc} depth={0} spans={spans} />
    </div>
  );
}

function StateRow({ name, value, rt }: { name: string; value: unknown; rt: Runtime }) {
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? JSON.stringify(value);
  let bad = false;
  try { if (draft !== null) JSON.parse(draft); } catch { bad = true; }
  return (
    <div className="flex items-center gap-2 border-b border-line px-3 py-1.5 text-xs">
      <span className="w-28 shrink-0 truncate font-mono font-semibold" title={name}>{name}</span>
      <input value={text} onChange={(e) => setDraft(e.target.value)} onBlur={() => setDraft(null)} spellCheck={false}
        onKeyDown={(e) => { if (e.key === 'Enter' && !bad && draft !== null) { rt.store.set(name, JSON.parse(draft)); setDraft(null); } if (e.key === 'Escape') setDraft(null); }}
        className={`min-w-0 flex-1 rounded border bg-surface px-2 py-1 font-mono outline-none focus:border-accent ${bad ? 'border-err' : 'border-line'}`} />
    </div>
  );
}
export function StateInspector({ rt }: { rt: Runtime }) {
  useSyncExternalStore((l) => rt.subscribe(l), () => rt.getVersion());
  const { state, computed } = rt.snapshot();
  const sk = Object.keys(state), ck = Object.keys(computed);
  return (
    <div>
      <div className="px-3 pt-3 text-[11px] font-semibold uppercase tracking-wide text-muted">@state <span className="font-normal normal-case">(edite JSON e pressione Enter)</span></div>
      {sk.length ? sk.map((k) => <StateRow key={k} name={k} value={state[k]} rt={rt} />) : <div className="px-3 py-2 text-xs text-muted">Nenhum @state declarado.</div>}
      <div className="px-3 pt-4 text-[11px] font-semibold uppercase tracking-wide text-muted">@computed</div>
      {ck.length ? ck.map((k) => (
        <div key={k} className="flex items-center gap-2 border-b border-line px-3 py-1.5 text-xs"><span className="w-28 shrink-0 truncate font-mono font-semibold">{k}</span><span className="min-w-0 flex-1 truncate font-mono text-muted">{JSON.stringify(computed[k])}</span></div>
      )) : <div className="px-3 py-2 text-xs text-muted">Nenhum @computed declarado.</div>}
    </div>
  );
}
