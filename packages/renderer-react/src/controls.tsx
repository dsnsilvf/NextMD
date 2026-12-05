import { useT } from './i18n';
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { Binding, RElement } from '@nextmd/core';
import { paletteColor } from '@nextmd/core';
import type { RendererMap, RendererProps } from './components';
import { act, Btn, btnProps, ctl, Gly, normOpts, P, s, same, Shell, useEdgeFit, useField, type Opt } from './primitives';

const bind = (n: RElement) => n.props.bind as Binding | undefined;
/** Writes through the binding and runs `change`. (The runtime already turns both into no-ops for disabled/readonly controls.) */
const write = (n: RElement, v: unknown) => { bind(n)?.set(v); act(n, 'change')?.(); };
const list = (n: RElement): unknown[] => { const v = bind(n)?.value; return Array.isArray(v) ? v : []; };

// ------------------------------------------------------------------ plain fields (scalar / boolean)
const input = ({ node }: RendererProps) => {
  const f = useField(node), t = s(P(node).type) || 'text', b = bind(node);
  return (
    <Shell f={f} label={P(node).label}>
      <input {...f.attrs} className={ctl} type={t} placeholder={s(P(node).placeholder)} readOnly={f.ro} value={b?.value === null || b?.value === undefined ? '' : s(b.value)}
        onChange={(e) => write(node, t === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value)} />
    </Shell>
  );
};
const textarea = ({ node }: RendererProps) => {
  const f = useField(node);
  return <Shell f={f} label={P(node).label}><textarea {...f.attrs} className={ctl} rows={Number(P(node).rows) || 3} placeholder={s(P(node).placeholder)} readOnly={f.ro} value={s(bind(node)?.value)} onChange={(e) => write(node, e.target.value)} /></Shell>;
};
const slider = ({ node }: RendererProps) => {
  const f = useField(node);
  return (
    <Shell f={f} label={<span className="flex w-full justify-between"><span>{s(P(node).label)}</span><span className="tabular-nums text-muted">{s(bind(node)?.value)}</span></span>}>
      <input {...f.attrs} type="range" className="w-full" style={{ '--p': `${Math.min(100, Math.max(0, ((Number(bind(node)?.value) || 0) - Number(P(node).min)) / ((Number(P(node).max) - Number(P(node).min)) || 1) * 100))}%` } as CSSProperties} min={Number(P(node).min)} max={Number(P(node).max)} step={Number(P(node).step)} value={Number(bind(node)?.value) || 0} onChange={(e) => !f.ro && write(node, Number(e.target.value))} />
    </Shell>
  );
};
const select = ({ node }: RendererProps) => {
  const f = useField(node), o = normOpts(P(node).options), cur = bind(node)?.value;
  const idx = o.findIndex((x) => same(x.value, cur));
  return (
    <Shell f={f} label={P(node).label}>
      <select {...f.attrs} disabled={f.ro} className={ctl} value={idx} onChange={(e) => { const x = o[Number(e.target.value)]; if (x) write(node, x.value); }}>
        {idx < 0 ? <option value={-1} disabled>{s(P(node).placeholder) || '—'}</option> : null}
        {o.map((x, i) => <option key={i} value={i} disabled={x.disabled}>{x.label}</option>)}
      </select>
    </Shell>
  );
};
const checkbox = ({ node }: RendererProps) => {
  const f = useField(node);
  return <Shell f={f} inline label={P(node).label}><input {...f.attrs} disabled={f.ro} type="checkbox" checked={bind(node)?.value === true} onChange={(e) => write(node, e.target.checked)} /></Shell>;
};
const switchC = ({ node }: RendererProps) => {
  const f = useField(node), on = bind(node)?.value === true;
  return (
    <Shell f={f} inline label={P(node).label}>
      <button {...f.attrs} disabled={f.ro} type="button" role="switch" aria-checked={on} onClick={() => write(node, !on)} className="relative w-8 shrink-0 rounded-full transition disabled:cursor-not-allowed" style={{ height: '1.15rem', background: on ? 'var(--nmd-accent)' : 'var(--nmd-input)' }}>
        <span className="absolute top-px block h-4 w-4 rounded-full bg-bg transition" style={{ left: on ? 'calc(100% - 1.1rem)' : '1px' }} />
      </button>
    </Shell>
  );
};
const radio = ({ node }: RendererProps) => {
  const f = useField(node), name = useId(), o = normOpts(P(node).options), cur = bind(node)?.value;
  return (
    <Shell f={f} group label={P(node).label}>
      <div role="radiogroup" aria-label={s(P(node).label) || undefined} aria-describedby={f.descId} className="flex flex-col gap-3">
        {o.map((x, i) => <label key={i} className="flex items-center gap-2"><input type="radio" name={name} disabled={f.ro || x.disabled} checked={same(x.value, cur)} onChange={() => write(node, x.value)} />{x.label}</label>)}
      </div>
    </Shell>
  );
};
const number = ({ node }: RendererProps) => {
  const f = useField(node), b = bind(node);
  return <Shell f={f} label={P(node).label}><input {...f.attrs} className={ctl} type="number" readOnly={f.ro} min={P(node).min as number | undefined} max={P(node).max as number | undefined} step={Number(P(node).step) || 1} value={b?.value === null || b?.value === undefined ? '' : s(b.value)} onChange={(e) => write(node, e.target.value === '' ? null : Number(e.target.value))} /></Shell>;
};
const colorpicker = ({ node }: RendererProps) => {
  const f = useField(node), v = s(bind(node)?.value) || '#000000';
  return <Shell f={f} label={P(node).label}><div className="flex items-center gap-2"><input {...f.attrs} disabled={f.ro} type="color" className="h-9 w-12 cursor-pointer rounded border border-line bg-transparent" value={/^#[0-9a-f]{6}$/i.test(v) ? v : '#000000'} onChange={(e) => write(node, e.target.value)} /><code className="text-xs text-muted">{v}</code></div></Shell>;
};
const datepicker = ({ node }: RendererProps) => {
  const f = useField(node);
  return <Shell f={f} label={P(node).label}><input {...f.attrs} className={ctl} type="date" readOnly={f.ro} min={P(node).min ? s(P(node).min) : undefined} max={P(node).max ? s(P(node).max) : undefined} value={s(bind(node)?.value)} onChange={(e) => write(node, e.target.value)} /></Shell>;
};

// ------------------------------------------------------------------ choice controls
function Choices({ node, exclusive }: { node: RElement; exclusive: boolean }) {
  const o = normOpts(P(node).options), cur = bind(node)?.value, off = P(node).disabled === true;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const sel = o.findIndex((x) => same(x.value, cur));
  const move = (e: KeyboardEvent, i: number) => {
    const n = o.length; let to = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = (i + 1) % n; else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = (i - 1 + n) % n; else if (e.key === 'Home') to = 0; else if (e.key === 'End') to = n - 1;
    if (to < 0) return;
    e.preventDefault();
    for (let k = 0; k < n; k++) { const j = (to + (to >= i ? k : -k) + n) % n; if (!o[j]!.disabled) { write(node, o[j]!.value); refs.current[j]?.focus(); return; } }
  };
  const seg = exclusive;
  return (
    <div role={seg ? 'radiogroup' : 'group'} aria-label={s(P(node).label) || undefined} className={`nmd-group${seg ? ' nmd-segmented' : ''}${P(node).vertical === true ? ' nmd-vertical' : ''}${P(node).block === true ? ' w-full' : ''}`}>
      {o.map((x, i) => {
        const on = i === sel;
        return (
          <Btn key={i} btnRef={(el) => { refs.current[i] = el; }} text={x.label} icon={x.icon} color={P(node).color} variant={on ? (seg ? 'primary' : s(P(node).variant) === 'primary' ? 'primary' : 'primary') : (seg ? 'ghost' : s(P(node).variant) || 'outline')} size={s(P(node).size) || 'md'} disabled={off || x.disabled}
            pressed={seg ? undefined : on} tabIndex={seg ? (on || (sel < 0 && i === 0) ? 0 : -1) : undefined} extra={seg ? { role: 'radio', 'aria-checked': on } : undefined}
            onClick={() => write(node, x.value)} onKeyDown={seg ? (e) => move(e, i) : undefined} />
        );
      })}
    </div>
  );
}
const segmented = ({ node }: RendererProps) => { const f = useField(node); return <Shell f={f} group label={P(node).label}><Choices node={node} exclusive /></Shell>; };
const buttongroup = ({ node, children }: RendererProps) =>
  Array.isArray(P(node).options) && (P(node).options as unknown[]).length ? <Choices node={node} exclusive={false} /> : <div role="group" aria-label={s(P(node).label) || undefined} className={`nmd-group${P(node).vertical === true ? ' nmd-vertical' : ''}`}>{children}</div>;

const checkboxgroup = ({ node }: RendererProps) => {
  const f = useField(node), o = normOpts(P(node).options), cur = list(node);
  const toggle = (v: unknown) => write(node, cur.some((c) => same(c, v)) ? cur.filter((c) => !same(c, v)) : [...cur, v]);
  return (
    <Shell f={f} group label={P(node).label}>
      <div role="group" aria-label={s(P(node).label) || undefined} aria-describedby={f.descId} className={`flex gap-3 ${P(node).inline === true ? 'flex-row flex-wrap' : 'flex-col'}`}>
        {o.map((x, i) => <label key={i} className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[var(--nmd-accent)]" disabled={f.ro || x.disabled} checked={cur.some((c) => same(c, x.value))} onChange={() => toggle(x.value)} />{x.label}</label>)}
      </div>
    </Shell>
  );
};

/** Searchable listbox shared by @combobox (single) and @multiselect (several, shown as removable chips). */
function Combo({ node, multiple }: { node: RElement; multiple: boolean }) {
  const t = useT();
  const f = useField(node), uid = useId();
  const o = normOpts(P(node).options), cur = bind(node)?.value;
  const chosen = multiple ? list(node) : [];
  const [q, setQ] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const listRef = useEdgeFit<HTMLUListElement>(open);
  const label = !multiple ? (o.find((x) => same(x.value, cur))?.label ?? (cur === null || cur === undefined ? '' : s(cur))) : '';
  const text = q ?? label;
  const shown = o.filter((x) => !q || x.label.toLowerCase().includes(q.toLowerCase()));
  const max = typeof P(node).max === 'number' ? (P(node).max as number) : Infinity;
  const isOn = (x: Opt) => (multiple ? chosen.some((c) => same(c, x.value)) : same(x.value, cur));
  const pick = (x: Opt | undefined) => {
    if (!x || x.disabled || f.ro) return;
    if (multiple) {
      if (isOn(x)) write(node, chosen.filter((c) => !same(c, x.value)));
      else if (chosen.length < max) write(node, [...chosen, x.value]);
      setQ(''); setHi(0);
    } else { write(node, x.value); setQ(null); setOpen(false); }
  };
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) { setOpen(false); setQ(null); } };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi((h) => Math.min(shown.length - 1, h + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
    else if (e.key === 'Enter') { if (open) { e.preventDefault(); pick(shown[hi]); } }
    else if (e.key === 'Escape') { if (open) { e.preventDefault(); setOpen(false); setQ(null); } }
    else if (e.key === 'Backspace' && multiple && !text && chosen.length) write(node, chosen.slice(0, -1));
  };
  const ph = chosen.length && multiple ? '' : s(P(node).placeholder);
  return (
    <Shell f={f} label={P(node).label}>
      <div ref={box} className="relative">
        <div className={`${ctl} flex flex-wrap items-center gap-1 !py-1 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25`}>
          {multiple ? chosen.map((c, i) => {
            const x = o.find((y) => same(y.value, c));
            return <span key={i} className="inline-flex items-center gap-1 rounded-md border border-line bg-surface2 px-1.5 py-0.5 text-xs">{x?.label ?? s(c)}<button type="button" aria-label={`${t.remove} ${x?.label ?? s(c)}`} disabled={f.ro} className="rounded text-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" onClick={() => write(node, chosen.filter((y) => !same(y, c)))}>✕</button></span>;
          }) : null}
          <input {...f.attrs} role="combobox" aria-expanded={open} aria-controls={`${uid}-l`} aria-autocomplete="list" aria-activedescendant={open && shown[hi] ? `${uid}-o${hi}` : undefined} readOnly={f.ro}
            className="min-w-[6ch] flex-1 bg-transparent py-0.5 outline-none" placeholder={ph} value={text} autoComplete="off"
            onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }} onKeyDown={key} />
        </div>
        {open ? (
          <ul ref={listRef} id={`${uid}-l`} role="listbox" aria-multiselectable={multiple || undefined} className="absolute z-40 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-line bg-surface p-1 shadow-lg">
            {shown.length ? shown.map((x, i) => (
              <li key={i} id={`${uid}-o${i}`} role="option" aria-selected={isOn(x)} aria-disabled={x.disabled || undefined} onMouseDown={(e) => { e.preventDefault(); pick(x); }} onMouseEnter={() => setHi(i)}
                className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm ${i === hi ? 'bg-surface2' : ''} ${x.disabled ? 'opacity-50' : ''}`}>
                {multiple ? <input type="checkbox" tabIndex={-1} readOnly checked={isOn(x)} className="accent-[var(--nmd-accent)]" /> : null}
                {x.icon ? <Gly name={x.icon} size={14} /> : null}{x.label}{!multiple && isOn(x) ? <span className="ml-auto text-accent">✓</span> : null}
              </li>
            )) : <li className="px-2 py-1.5 text-sm text-muted">{s(P(node).emptyText) || t.noResults}</li>}
          </ul>
        ) : null}
      </div>
    </Shell>
  );
}
const combobox = ({ node }: RendererProps) => <Combo node={node} multiple={false} />;
const multiselect = ({ node }: RendererProps) => <Combo node={node} multiple />;

const rangeslider = ({ node }: RendererProps) => {
  const f = useField(node), min = Number(P(node).min) || 0, max = Number(P(node).max) || 100, step = Number(P(node).step) || 1;
  const v = list(node), lo = Number(v[0] ?? min), hi = Number(v[1] ?? max);
  const set = (a: number, b: number) => write(node, [Math.min(a, b), Math.max(a, b)]);
  return (
    <Shell f={f} group label={<span className="flex w-full justify-between"><span>{s(P(node).label)}</span><span className="tabular-nums text-muted">{lo} – {hi}</span></span>}>
      <div className="flex flex-col gap-1" aria-describedby={f.descId}>
        <input type="range" aria-label="Mínimo" disabled={f.ro} className="w-full accent-[var(--nmd-accent)]" min={min} max={max} step={step} value={lo} onChange={(e) => set(Math.min(Number(e.target.value), hi), hi)} />
        <input type="range" aria-label="Máximo" disabled={f.ro} className="w-full accent-[var(--nmd-accent)]" min={min} max={max} step={step} value={hi} onChange={(e) => set(lo, Math.max(Number(e.target.value), lo))} />
      </div>
    </Shell>
  );
};

const rating = ({ node }: RendererProps) => {
  const f = useField(node), n = Math.max(1, Math.min(10, Number(P(node).max) || 5)), v = Number(bind(node)?.value) || 0;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const set = (x: number) => write(node, x === v && P(node).clearable !== false ? 0 : x);
  const key = (e: KeyboardEvent, i: number) => {
    let to = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') to = Math.min(n, i + 1); else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') to = Math.max(1, i - 1); else if (e.key === 'Home') to = 1; else if (e.key === 'End') to = n;
    if (to > 0) { e.preventDefault(); write(node, to); refs.current[to - 1]?.focus(); }
  };
  return (
    <Shell f={f} group label={P(node).label}>
      <div role="radiogroup" aria-label={s(P(node).label) || 'Avaliação'} aria-describedby={f.descId} className="flex gap-0.5">
        {Array.from({ length: n }, (_, i) => i + 1).map((i) => (
          <button key={i} ref={(el) => { refs.current[i - 1] = el; }} type="button" role="radio" aria-checked={i === v} aria-label={`${i} de ${n}`} disabled={f.ro} tabIndex={i === (v || 1) ? 0 : -1}
            className="rounded p-0.5 text-lg leading-none transition disabled:cursor-not-allowed" style={{ color: i <= v ? 'var(--nmd-warn)' : 'color-mix(in srgb, var(--nmd-muted) 70%, var(--nmd-bg, transparent))' }} onClick={() => set(i)} onKeyDown={(e) => key(e, i)}>★</button>
        ))}
      </div>
    </Shell>
  );
};

const counter = ({ node }: RendererProps) => {
  const f = useField(node), step = Number(P(node).step) || 1, v = Number(bind(node)?.value) || 0;
  const lo = typeof P(node).min === 'number' ? (P(node).min as number) : -Infinity, hi = typeof P(node).max === 'number' ? (P(node).max as number) : Infinity;
  const set = (x: number) => write(node, Math.min(hi, Math.max(lo, x)));
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); set(v + step); } else if (e.key === 'ArrowDown') { e.preventDefault(); set(v - step); }
    else if (e.key === 'Home' && lo > -Infinity) { e.preventDefault(); set(lo); } else if (e.key === 'End' && hi < Infinity) { e.preventDefault(); set(hi); }
  };
  return (
    <Shell f={f} label={P(node).label}>
      <div className="inline-flex items-center gap-2">
        <Btn icon="minus" label="Diminuir" variant="secondary" size="sm" disabled={f.ro || v <= lo} onClick={() => set(v - step)} />
        <span {...f.attrs} role="spinbutton" tabIndex={f.off ? -1 : 0} aria-valuenow={v} aria-valuemin={Number.isFinite(lo) ? lo : undefined} aria-valuemax={Number.isFinite(hi) ? hi : undefined} aria-label={s(P(node).label) || 'Quantidade'}
          onKeyDown={f.ro ? undefined : key} className="min-w-[3ch] rounded px-1 text-center tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-accent/40">{v}</span>
        <Btn icon="plus" label="Aumentar" variant="secondary" size="sm" disabled={f.ro || v >= hi} onClick={() => set(v + step)} />
      </div>
    </Shell>
  );
};

// ------------------------------------------------------------------ buttons
const toggle = ({ node }: RendererProps) => {
  const on = bind(node)?.value === true;
  return <Btn {...btnProps(node)} variant={s(P(node).variant) === 'secondary' || !P(node).variant ? (on ? 'primary' : 'secondary') : s(P(node).variant)} pressed={on} onClick={() => write(node, !on)} />;
};
const iconbutton = ({ node }: RendererProps) => <Btn {...btnProps(node)} text="" variant={s(P(node).variant) || 'ghost'} onClick={act(node, 'click')} />;

function MenuButton({ node, split, ctx }: { node: RElement; split: boolean; ctx: RendererProps['ctx'] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null), trig = useRef<HTMLButtonElement | null>(null), items = useRef<(HTMLButtonElement | null)[]>([]);
  const entries = node.children.filter((c): c is RElement => c.type === 'element' && (c.name === 'item' || c.name === 'divider'));
  const actionable = entries.map((e, i) => (e.name === 'item' && e.props.disabled !== true ? i : -1)).filter((i) => i >= 0);
  const props = btnProps(node), off = props.disabled || props.loading;
  const menuRef = useEdgeFit<HTMLDivElement>(open);
  const close = (refocus = true) => { setOpen(false); if (refocus) trig.current?.focus(); };
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  useEffect(() => { if (open && actionable[0] !== undefined) items.current[actionable[0]]?.focus(); }, [open]);  // eslint-disable-line react-hooks/exhaustive-deps
  const nav = (e: KeyboardEvent, i: number) => {
    const at = actionable.indexOf(i);
    let to: number | undefined;
    if (e.key === 'ArrowDown') to = actionable[(at + 1) % actionable.length]; else if (e.key === 'ArrowUp') to = actionable[(at - 1 + actionable.length) % actionable.length];
    else if (e.key === 'Home') to = actionable[0]; else if (e.key === 'End') to = actionable.at(-1);
    else if (e.key === 'Escape') { e.preventDefault(); close(); return; } else if (e.key === 'Tab') { setOpen(false); return; }
    if (to !== undefined) { e.preventDefault(); items.current[to]?.focus(); }
  };
  const openKey = (e: KeyboardEvent) => { if (e.key === 'ArrowDown' && !off) { e.preventDefault(); setOpen(true); } };
  const caret = <Btn {...props} text="" icon="chevron-down" label="Mais ações" btnRef={(el) => { trig.current = el; }} disabled={off} extra={{ 'aria-haspopup': 'menu', 'aria-expanded': open }} onClick={() => setOpen(!open)} onKeyDown={openKey} className={split ? 'nmd-split-caret' : ''} />;
  return (
    <div ref={box} className="relative inline-flex">
      {split ? (
        <div className="nmd-group">
          <Btn {...props} onClick={act(node, 'click')} />
          {caret}
        </div>
      ) : <Btn {...props} btnRef={(el) => { trig.current = el; }} icon={props.icon} extra={{ 'aria-haspopup': 'menu', 'aria-expanded': open }} onClick={() => setOpen(!open)} onKeyDown={openKey} />}
      {open ? (
        <div ref={menuRef} role="menu" className={`absolute top-full z-40 mt-1 flex min-w-[10rem] flex-col rounded-lg border border-line bg-surface p-1 shadow-lg ${s(P(node).align) === 'left' ? 'left-0' : 'right-0'}`}>
          {entries.map((it, i) => it.name === 'divider' ? <hr key={it.key} role="separator" className="my-1 border-line" /> : (
            <button key={it.key} ref={(el) => { items.current[i] = el; }} type="button" role="menuitem" disabled={it.props.disabled === true} tabIndex={-1} onKeyDown={(e) => nav(e, i)}
              onClick={() => { act(it, 'click')?.(); close(); }}
              className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-surface2 focus:bg-surface2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50" style={it.props.color ? { color: paletteColor(s(it.props.color)) } : undefined}>
              {it.props.icon ? <Gly name={s(it.props.icon)} size={14} /> : null}{it.children.length ? ctx.renderNodes(it.children) : s(it.props.text)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
const dropdown = ({ node, ctx }: RendererProps) => <MenuButton node={node} split={false} ctx={ctx} />;
const split = ({ node, ctx }: RendererProps) => <MenuButton node={node} split ctx={ctx} />;

// ------------------------------------------------------------------ chip
const tint = (c: unknown) => { const col = paletteColor(String(c ?? 'gray')); return { color: col, background: `color-mix(in srgb, ${col} 15%, transparent)`, borderColor: `color-mix(in srgb, ${col} 35%, transparent)` }; };
const chip = ({ node, children }: RendererProps) => {
  const t = useT();
  const p = P(node), b = bind(node), click = act(node, 'click'), remove = act(node, 'remove'), off = p.disabled === true;
  const selected = b ? b.value === true : p.selected === true;
  const interactive = !!b || !!click || p.selected !== undefined;
  const style = { ...tint(p.color), ...(selected ? { boxShadow: 'inset 0 0 0 1.5px currentColor' } : null) };
  const body = <>{p.icon ? <Gly name={s(p.icon)} size={12} /> : null}{node.children.length ? children : s(p.text)}</>;
  const cls = 'inline-flex w-fit items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium';
  return (
    <span className={`${cls} ${off ? 'opacity-50' : ''}`} style={style}>
      {interactive ? <button type="button" disabled={off} aria-pressed={selected} className="inline-flex items-center gap-1 outline-none focus-visible:underline" onClick={() => { if (b) write(node, !selected); click?.(); }}>{body}</button> : body}
      {p.removable === true || remove ? <button type="button" disabled={off} aria-label={`${t.remove} ${s(p.text)}`} className="ml-0.5 opacity-70 hover:opacity-100" onClick={() => remove?.()}>✕</button> : null}
    </span>
  );
};

// ------------------------------------------------------------------ form
const form = ({ node, children }: RendererProps) => {
  const p = P(node), submit = act(node, 'submit'), reset = act(node, 'reset');
  const off = p.disabled === true, loading = p.loading === true, invalid = p.valid === false;
  return (
    <form className="flex flex-col gap-3" noValidate aria-busy={loading || undefined} onSubmit={(e) => { e.preventDefault(); if (!off && !loading && !invalid) submit?.(); }} onReset={(e) => { e.preventDefault(); if (!off) reset?.(); }}>
      <fieldset disabled={off || loading} className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">{children}</fieldset>
      {submit || reset ? (
        <div className="flex gap-2">
          {submit ? <button type="submit" disabled={off || loading || invalid} className="nmd-btn nmd-btn-primary">{loading ? <span className="nmd-spin"><Gly name="loader" size={16} /></span> : null}<span>{s(p.submitText)}</span></button> : null}
          {reset ? <button type="reset" disabled={off || loading} className="nmd-btn nmd-btn-secondary">{s(p.resetText)}</button> : null}
        </div>
      ) : null}
    </form>
  );
};

export const controlRenderers: RendererMap = {
  input, textarea, slider, select, checkbox, switch: switchC, radio, number, colorpicker, datepicker,
  segmented, buttongroup, checkboxgroup, combobox, multiselect, rangeslider, rating, counter,
  toggle, iconbutton, dropdown, split, item: () => null, chip, form,
};
