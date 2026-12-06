import { useT } from './i18n';
import { createContext, useContext, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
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
/** Accessible custom slider: one or two `role=slider` thumbs on a track. Pointer (drag, capture), keyboard (arrows/PageUp/PageDown/Home/End), min/max/step, disabled/readonly. Pure DOM + inline geometry: no images, no extra CSS. */
function Track({ min, max, step, vals, label, labels, disabled, ro, onChange, attrs }: { min: number; max: number; step: number; vals: number[]; label: string; labels?: string[]; disabled: boolean; ro: boolean; onChange: (i: number, v: number) => void; attrs: Record<string, unknown> }) {
  const ref = useRef<HTMLDivElement>(null), span = max - min || 1, st = step > 0 ? step : 1;
  const pct = (v: number) => Math.min(100, Math.max(0, ((v - min) / span) * 100));
  const snap = (v: number) => { const n = Math.round((v - min) / st) * st + min; return Math.min(max, Math.max(min, Number(n.toFixed(6)))); };
  const at = (cx: number) => { const r = ref.current!.getBoundingClientRect(); return snap(min + ((cx - r.left) / (r.width || 1)) * span); };
  const pick = (v: number) => vals.length === 2 && Math.abs(v - vals[1]!) < Math.abs(v - vals[0]!) ? 1 : 0;
  const sorted = [...vals].sort((a, b) => a - b), from = vals.length === 2 ? pct(sorted[0]!) : 0, to = pct(vals.length === 2 ? sorted[1]! : vals[0]!);
  const key = (i: number) => (e: KeyboardEvent) => {
    if (ro) return;
    const v = vals[i]!, big = Math.max(st, span / 10), d = { ArrowRight: st, ArrowUp: st, ArrowLeft: -st, ArrowDown: -st, PageUp: big, PageDown: -big }[e.key];
    const n = e.key === 'Home' ? min : e.key === 'End' ? max : d !== undefined ? snap(v + d) : undefined;
    if (n === undefined) return; e.preventDefault(); onChange(i, n);
  };
  const down = (e: React.PointerEvent) => {
    if (ro || e.button !== 0) return; const v = at(e.clientX), i = pick(v); e.currentTarget.setPointerCapture(e.pointerId); (ref.current!.querySelectorAll('[role=slider]')[i] as HTMLElement).focus(); onChange(i, v); (ref.current as unknown as { _i: number })._i = i;
  };
  const move = (e: React.PointerEvent) => { if (ro || !e.currentTarget.hasPointerCapture(e.pointerId)) return; onChange((ref.current as unknown as { _i: number })._i, at(e.clientX)); };
  return (
    <div ref={ref} onPointerDown={down} onPointerMove={move} className="relative flex w-full items-center" style={{ height: 20, touchAction: 'none', userSelect: 'none', cursor: ro ? 'default' : 'pointer' }}>
      <div className="relative w-full rounded-full" style={{ height: 6, background: 'var(--nmd-input)' }}><div className="absolute h-full rounded-full bg-accent" style={{ left: `${from}%`, width: `${to - from}%` }} /></div>
      {vals.map((v, i) => (
        <div key={i} {...(i === 0 ? attrs : {})} role="slider" tabIndex={disabled ? -1 : 0} aria-label={labels?.[i] ?? label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={v} aria-disabled={disabled || undefined} onKeyDown={key(i)}
          className="absolute rounded-full border-2 border-accent bg-bg outline-none nmd-thumb" style={{ left: `${pct(v)}%`, top: '50%', width: 16, height: 16, transform: 'translate(-50%,-50%)' }} />
      ))}
    </div>
  );
}
const slider = ({ node }: RendererProps) => {
  const f = useField(node);
  return (
    <Shell f={f} label={<span className="flex w-full justify-between"><span>{s(P(node).label)}</span><span className="tabular-nums text-muted">{s(bind(node)?.value)}</span></span>}>
      <Track attrs={f.attrs} min={Number(P(node).min)} max={Number(P(node).max)} step={Number(P(node).step)} vals={[Number(bind(node)?.value) || 0]} label={s(P(node).label)} disabled={f.off} ro={f.ro} onChange={(_, v) => write(node, v)} />
    </Shell>
  );
};
/** Custom select: a button (role=combobox) + listbox popup. Arrows/Home/End/PageUp/PageDown, typeahead, Enter/Space select, Escape/Tab/outside-click close, disabled options skipped. Option text is rendered as text (never HTML). */
const select = ({ node }: RendererProps) => {
  const t = useT(), f = useField(node), uid = useId(), o = normOpts(P(node).options), cur = bind(node)?.value;
  const idx = o.findIndex((x) => same(x.value, cur));
  const [open, setOpenS] = useState(false), [hi, setHiS] = useState(0), live = useRef({ open: false, hi: 0 }), box = useRef<HTMLDivElement>(null), btn = useRef<HTMLButtonElement>(null), type = useRef({ s: '', t: 0 }), kb = useRef(0);
  // keys can arrive faster than React re-renders: the handler reads/writes this synchronous mirror, never the possibly stale render values
  const setOpen = (v: boolean) => { live.current.open = v; setOpenS(v); }, setHi = (v: number) => { live.current.hi = v; setHiS(v); };
  const listRef = useEdgeFit<HTMLUListElement>(open);
  const ok = (i: number) => i >= 0 && i < o.length && !o[i]!.disabled;
  const step = (from: number, d: number) => { for (let i = from + d; i >= 0 && i < o.length; i += d) if (ok(i)) return i; return from; };
  const show = () => { if (f.ro) return; setHi(idx >= 0 ? idx : step(-1, 1)); setOpen(true); };
  const close = (refocus = true) => { setOpen(false); if (refocus) btn.current?.focus(); };
  const pick = (i: number) => { if (!ok(i) || f.ro) return; write(node, o[i]!.value); close(); };
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
  }, [open]);
  useEffect(() => { if (open) document.getElementById(`${uid}-o${hi}`)?.scrollIntoView?.({ block: 'nearest' }); }, [open, hi, uid]);
  const key = (e: KeyboardEvent<HTMLButtonElement>) => {
    const k = e.key, { open: isOpen, hi: cur } = live.current; if (k === 'Enter' || k === ' ') kb.current = Date.now();       // Firefox still fires `click` after a handled Enter/Space: swallow that one
    if (!isOpen) { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(k)) { e.preventDefault(); show(); } return; }
    const rep = (d: number, n: number) => { let x = cur; for (let i = 0; i < n; i++) x = step(x, d); return x; };
    if (k === 'ArrowDown') setHi(rep(1, 1)); else if (k === 'ArrowUp') setHi(rep(-1, 1));
    else if (k === 'Home') setHi(step(-1, 1)); else if (k === 'End') setHi(step(o.length, -1));
    else if (k === 'PageDown') setHi(rep(1, 5)); else if (k === 'PageUp') setHi(rep(-1, 5));
    else if (k === 'Enter' || k === ' ') pick(cur); else if (k === 'Escape') close(); else if (k === 'Tab') setOpen(false);
    else if (k.length === 1 && !e.ctrlKey && !e.metaKey) {
      const now = Date.now(), ty = type.current; ty.s = now - ty.t > 600 ? k.toLowerCase() : ty.s + k.toLowerCase(); ty.t = now;
      const n = o.findIndex((x, i) => ok(i) && x.label.toLowerCase().startsWith(ty.s)); if (n >= 0) setHi(n); return;
    } else return;
    e.preventDefault();
  };
  const sel = idx >= 0 ? o[idx] : undefined;
  return (
    <Shell f={f} label={P(node).label}>
      <div ref={box} className="relative">
        <button ref={btn} {...f.attrs} type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? `${uid}-l` : undefined} aria-activedescendant={open ? `${uid}-o${hi}` : undefined}
          className={`${ctl} flex items-center justify-between gap-2 text-left ${f.ro ? 'cursor-default' : 'cursor-pointer'}`} onClick={() => { if (Date.now() - kb.current < 500) return; open ? close(false) : show(); }} onKeyDown={key}>
          <span className={`flex items-center gap-2 truncate ${sel ? '' : 'text-muted'}`}>{sel?.icon ? <Gly name={sel.icon} size={14} /> : null}{sel ? sel.label : s(P(node).placeholder) || '—'}</span>
          <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" className="shrink-0 text-muted"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        {open ? (
          <ul ref={listRef} id={`${uid}-l`} role="listbox" className="absolute z-40 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-line bg-surface p-1 shadow-lg">
            {o.length ? o.map((x, i) => (
              <li key={i} id={`${uid}-o${i}`} role="option" aria-selected={i === idx} aria-disabled={x.disabled || undefined} onMouseDown={(e) => { e.preventDefault(); pick(i); }} onMouseMove={() => ok(i) && live.current.hi !== i && setHi(i)}
                className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm ${i === hi ? 'bg-surface2' : ''} ${x.disabled ? 'cursor-default opacity-50' : ''}`}>
                {x.icon ? <Gly name={x.icon} size={14} /> : null}{x.label}{i === idx ? <span aria-hidden className="ml-auto text-accent">✓</span> : null}
              </li>
            )) : <li className="px-2 py-1.5 text-sm text-muted">{s(P(node).emptyText) || t.noResults}</li>}
          </ul>
        ) : null}
      </div>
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
  return <Shell f={f} label={P(node).label}><div className="flex items-center gap-2"><span className="relative block overflow-hidden rounded-md border border-line focus-within:outline-solid focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent" style={{ width: 36, height: 36, background: v }}><input {...f.attrs} disabled={f.ro} type="color" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" value={/^#[0-9a-f]{6}$/i.test(v) ? v : '#000000'} onChange={(e) => write(node, e.target.value)} /></span><code className="text-xs text-muted">{v}</code></div></Shell>;
};
/** Custom date picker (ISO `YYYY-MM-DD` value, same contract as the native input). Month grid with roving focus; arrows move a day/week, PageUp/PageDown a month, Enter/Space pick, Escape closes. Names come from Intl (no new strings). */
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseIso = (v: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v); if (!m) return undefined; const d = new Date(+m[1]!, +m[2]! - 1, +m[3]!); return d.getMonth() === +m[2]! - 1 ? d : undefined; };
const datepicker = ({ node }: RendererProps) => {
  const t = useT(), f = useField(node), uid = useId(), box = useRef<HTMLDivElement>(null), btn = useRef<HTMLButtonElement>(null), v = s(bind(node)?.value), cur = parseIso(v);
  const min = P(node).min ? s(P(node).min) : '', max = P(node).max ? s(P(node).max) : '', loc = t.numberLocale;
  const [open, setOpen] = useState(false), [foc, setFoc] = useState<Date>(() => cur ?? new Date());
  const off = (d: Date) => (!!min && iso(d) < min) || (!!max && iso(d) > max);
  const shift = (d: Date, days: number, months = 0) => { const n = new Date(d.getFullYear(), d.getMonth() + months, d.getDate() + days); return months && n.getMonth() !== (d.getMonth() + months + 12) % 12 ? new Date(d.getFullYear(), d.getMonth() + months + 1, 0) : n; };
  const show = () => { if (f.ro) return; setFoc(cur ?? new Date()); setOpen(true); };
  const close = (refocus = true) => { setOpen(false); if (refocus) btn.current?.focus(); };
  const pick = (d: Date) => { if (off(d) || f.ro) return; write(node, iso(d)); close(); };
  useEffect(() => { if (!open) return; const h = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, [open]);
  useEffect(() => { if (open) (document.getElementById(`${uid}-${iso(foc)}`) as HTMLElement | null)?.focus(); }, [open, foc, uid]);
  const key = (e: KeyboardEvent) => {
    const m: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [-7, 0], ArrowDown: [7, 0], PageUp: [0, -1], PageDown: [0, 1] };
    if (m[e.key]) setFoc((d) => shift(d, m[e.key]![0], m[e.key]![1]));
    else if (e.key === 'Escape') close(); else if (e.key === 'Tab') setOpen(false); else if (e.key === 'Enter' || e.key === ' ') pick(foc); else return;
    e.preventDefault();
  };
  const first = new Date(foc.getFullYear(), foc.getMonth(), 1), start = shift(first, -first.getDay()), days = Array.from({ length: 42 }, (_, i) => shift(start, i));
  const fmt = (o: Intl.DateTimeFormatOptions, d: Date) => { try { return new Intl.DateTimeFormat(loc, o).format(d); } catch { return iso(d); } };
  return (
    <Shell f={f} label={P(node).label}>
      <div ref={box} className="relative">
        <button ref={btn} {...f.attrs} type="button" aria-haspopup="dialog" aria-expanded={open} className={`${ctl} flex items-center justify-between gap-2 text-left ${f.ro ? 'cursor-default' : 'cursor-pointer'}`} onClick={() => (open ? close(false) : show())}>
          <span className={cur ? '' : 'text-muted'}>{cur ? fmt({ dateStyle: 'medium' }, cur) : s(P(node).placeholder) || '—'}</span>
          <Gly name="chevron-down" size={14} />
        </button>
        {open ? (
          <div role="dialog" aria-label={fmt({ month: 'long', year: 'numeric' }, foc)} onKeyDown={key} className="absolute z-40 mt-1 rounded-lg border border-line bg-surface p-2 shadow-lg" style={{ width: 256 }}>
            <div className="mb-1 flex items-center justify-between"><Btn icon="chevron-left" label={t.previous} variant="ghost" size="sm" onClick={() => setFoc(shift(foc, 0, -1))} /><span aria-live="polite" className="text-sm font-medium">{fmt({ month: 'long', year: 'numeric' }, foc)}</span><Btn icon="chevron-right" label={t.next} variant="ghost" size="sm" onClick={() => setFoc(shift(foc, 0, 1))} /></div>
            <div role="grid" className="grid text-center text-xs" style={{ gridTemplateColumns: 'repeat(7, 1fr)' }}>
              {days.slice(0, 7).map((d) => <span key={iso(d)} role="columnheader" className="py-1 text-muted">{fmt({ weekday: 'narrow' }, d)}</span>)}
              {days.map((d) => { const k = iso(d), sel = k === v, inM = d.getMonth() === foc.getMonth(); return <button key={k} id={`${uid}-${k}`} type="button" role="gridcell" aria-selected={sel} disabled={off(d)} tabIndex={k === iso(foc) ? 0 : -1} aria-label={fmt({ dateStyle: 'full' }, d)} onClick={() => pick(d)} style={{ height: 32 }} className={`rounded-md ${sel ? 'bg-accent text-[var(--nmd-accent-fg)]' : `hover:bg-surface2${inM ? '' : ' text-muted'}`} disabled:opacity-50`}>{d.getDate()}</button>; })}
            </div>
          </div>
        ) : null}
      </div>
    </Shell>
  );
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
    <div role={seg ? 'radiogroup' : 'group'} aria-label={s(P(node).label) || undefined} className={`nmd-group${seg ? ' nmd-segmented' : ''}${P(node).vertical === true ? ' nmd-vertical' : ''}${P(node).block === true ? ' w-full' : seg ? ' self-start' : ''}`}>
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
        {o.map((x, i) => <label key={i} className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4" disabled={f.ro || x.disabled} checked={cur.some((c) => same(c, x.value))} onChange={() => toggle(x.value)} />{x.label}</label>)}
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
    else if (e.key === 'Enter') { if (open && !imeKey(e.nativeEvent)) { e.preventDefault(); pick(shown[hi]); } }   // an IME-confirming Enter must not pick an option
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
            className="min-w-[6ch] flex-1 bg-transparent outline-none" style={{ border: 0, boxShadow: 'none', height: 'auto', padding: '.125rem 0' }} placeholder={ph} value={text} autoComplete="off"
            onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }} onKeyDown={key} />
        </div>
        {open ? (
          <ul ref={listRef} id={`${uid}-l`} role="listbox" aria-multiselectable={multiple || undefined} className="absolute z-40 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-line bg-surface p-1 shadow-lg">
            {shown.length ? shown.map((x, i) => (
              <li key={i} id={`${uid}-o${i}`} role="option" aria-selected={isOn(x)} aria-disabled={x.disabled || undefined} onMouseDown={(e) => { e.preventDefault(); pick(x); }} onMouseMove={() => setHi(i)}
                className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm ${i === hi ? 'bg-surface2' : ''} ${x.disabled ? 'opacity-50' : ''}`}>
                {multiple ? <input type="checkbox" tabIndex={-1} readOnly checked={isOn(x)}  /> : null}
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
  const tm = useT();
  const f = useField(node), min = Number(P(node).min) || 0, max = Number(P(node).max) || 100, step = Number(P(node).step) || 1;
  const v = list(node), lo = Number(v[0] ?? min), hi = Number(v[1] ?? max);
  const set = (a: number, b: number) => write(node, [Math.min(a, b), Math.max(a, b)]);
  return (
    <Shell f={f} group label={<span className="flex w-full justify-between"><span>{s(P(node).label)}</span><span className="tabular-nums text-muted">{lo} – {hi}</span></span>}>
      <Track attrs={{ 'aria-describedby': f.descId }} min={min} max={max} step={step} vals={[lo, hi]} label={s(P(node).label)} labels={[tm.minimum, tm.maximum]} disabled={f.off} ro={f.ro} onChange={(i, v) => (i === 0 ? set(Math.min(v, hi), hi) : set(lo, Math.max(v, lo)))} />
    </Shell>
  );
};

const rating = ({ node }: RendererProps) => {
  const t = useT();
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
      <div role="radiogroup" aria-label={s(P(node).label) || t.rating} aria-describedby={f.descId} className="flex gap-0.5">
        {Array.from({ length: n }, (_, i) => i + 1).map((i) => (
          <button key={i} ref={(el) => { refs.current[i - 1] = el; }} type="button" role="radio" aria-checked={i === v} aria-label={`${i} ${t.ratingOf} ${n}`} disabled={f.ro} tabIndex={i === (v || 1) ? 0 : -1}
            className="rounded p-0.5 text-lg leading-none transition disabled:cursor-not-allowed" style={{ color: i <= v ? 'var(--nmd-warn)' : 'color-mix(in srgb, var(--nmd-muted) 70%, var(--nmd-bg, transparent))' }} onClick={() => set(i)} onKeyDown={(e) => key(e, i)}>★</button>
        ))}
      </div>
    </Shell>
  );
};

const counter = ({ node }: RendererProps) => {
  const t = useT(), f = useField(node), step = Number(P(node).step) || 1, v = Number(bind(node)?.value) || 0;
  const lo = typeof P(node).min === 'number' ? (P(node).min as number) : -Infinity, hi = typeof P(node).max === 'number' ? (P(node).max as number) : Infinity;
  const set = (x: number) => write(node, Math.min(hi, Math.max(lo, x)));
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); set(v + step); } else if (e.key === 'ArrowDown') { e.preventDefault(); set(v - step); }
    else if (e.key === 'Home' && lo > -Infinity) { e.preventDefault(); set(lo); } else if (e.key === 'End' && hi < Infinity) { e.preventDefault(); set(hi); }
  };
  return (
    <Shell f={f} label={P(node).label}>
      <div className="inline-flex items-center gap-2">
        <Btn icon="minus" label={t.decrease} variant="secondary" size="sm" disabled={f.ro || v <= lo} onClick={() => set(v - step)} />
        <span {...f.attrs} role="spinbutton" tabIndex={f.off ? -1 : 0} aria-valuenow={v} aria-valuemin={Number.isFinite(lo) ? lo : undefined} aria-valuemax={Number.isFinite(hi) ? hi : undefined} aria-label={s(P(node).label) || 'Quantidade'}
          onKeyDown={f.ro ? undefined : key} className="min-w-[3ch] rounded px-1 text-center tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-accent/40">{v}</span>
        <Btn icon="plus" label={t.increase} variant="secondary" size="sm" disabled={f.ro || v >= hi} onClick={() => set(v + step)} />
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
  const t = useT(), [open, setOpen] = useState(false);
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
  const caret = <Btn {...props} text="" icon="chevron-down" label={t.moreActions} btnRef={(el) => { trig.current = el; }} disabled={off} extra={{ 'aria-haspopup': 'menu', 'aria-expanded': open }} onClick={() => setOpen(!open)} onKeyDown={openKey} className={split ? 'nmd-split-caret' : ''} />;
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
  // The tint is the chip's DEFAULT look: an inline style would beat the author's own `bg` / `fg` / `border` (class rules), so a property the author set is left to the style sheet.
  const own = node.sx?.self ?? {}, tn = tint(p.color);
  const style = { ...(own.color === undefined ? { color: tn.color } : null), ...(own.background === undefined ? { background: tn.background } : null), ...(own.borderColor === undefined ? { borderColor: tn.borderColor } : null), ...(selected ? { boxShadow: 'inset 0 0 0 1.5px currentColor' } : null) };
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
/** Submission is explicit, never the browser's: the isolated guest's sandbox has no `allow-forms`, and Chromium/Firefox then never fire a `submit` event (WebKit does), so a native submit button / implicit
 *  submission was dead there. Buttons keep type submit/reset (outermost form; `button` in a nested group, whose owner form would be the outer one) but their native action is cancelled and a click handler runs the action; Enter in a single-line field (keydown) runs the submit and cancels the native implicit submission. One path in every engine and
 *  mode = exactly one execution per interaction.
 *  Nesting (2.7.6.2.5.1): HTML forbids <form> in <form>, so the OUTERMOST @form is the <form> and a nested one renders as <div role="group"> with its own submit/reset/valid/disabled/loading; its Enter and
 *  buttons run ITS submit only (the keydown stops at the innermost form). */
const InForm = createContext(false);
const NOT_TEXTLIKE = new Set(['button', 'submit', 'reset', 'image', 'file', 'color', 'range']);   // `range` is defensive: native engines disagree (Firefox does not submit); @slider is a div[role=slider] and never did (2.7.6.3.3)
/** An Enter keydown that belongs to an IME, not to the user's intent: Chromium/Firefox flag it `isComposing`; Safari/WebKit delivers the confirming Enter AFTER `compositionend` with `isComposing=false` and `keyCode=229`. */
const imeKey = (e: { isComposing?: boolean; keyCode?: number }) => e.isComposing === true || e.keyCode === 229;
const form = ({ node, children }: RendererProps) => {
  const nested = useContext(InForm);
  const p = P(node), submit = act(node, 'submit'), reset = act(node, 'reset');
  const off = p.disabled === true, loading = p.loading === true, invalid = p.valid === false;
  const doSubmit = () => { if (!off && !loading && !invalid) submit?.(); };
  const doReset = () => { if (!off) reset?.(); };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const t = e.target as HTMLInputElement;
    if (e.key !== 'Enter' || e.defaultPrevented || imeKey(e.nativeEvent) || t.tagName !== 'INPUT' || NOT_TEXTLIKE.has(t.type) || t.getAttribute('role') === 'combobox') return;
    e.preventDefault(); e.stopPropagation(); if (submit && !e.nativeEvent.repeat) doSubmit();   // a held key (auto-repeat) is one intent: it never re-submits
  };
  const body = (
    <>
      <fieldset disabled={off || loading} className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0"><InForm.Provider value>{children}</InForm.Provider></fieldset>
      {submit || reset ? (
        <div className="flex gap-2">
          {submit ? <button type={nested ? 'button' : 'submit'} onClick={(e) => { e.preventDefault(); doSubmit(); }} disabled={off || loading || invalid} className="nmd-btn nmd-btn-primary">{loading ? <span className="nmd-spin"><Gly name="loader" size={16} /></span> : null}<span>{s(p.submitText)}</span></button> : null}
          {reset ? <button type={nested ? 'button' : 'reset'} onClick={(e) => { e.preventDefault(); doReset(); }} disabled={off || loading} className="nmd-btn nmd-btn-secondary">{s(p.resetText)}</button> : null}
        </div>
      ) : null}
    </>
  );
  return nested
    ? <div role="group" className="flex flex-col gap-3" aria-busy={loading || undefined} onKeyDown={onKeyDown}>{body}</div>
    : <form className="flex flex-col gap-3" noValidate aria-busy={loading || undefined} onKeyDown={onKeyDown} onSubmit={(e) => e.preventDefault()}>{body}</form>;
};

export const controlRenderers: RendererMap = {
  input, textarea, slider, select, checkbox, switch: switchC, radio, number, colorpicker, datepicker,
  segmented, buttongroup, checkboxgroup, combobox, multiselect, rangeslider, rating, counter,
  toggle, iconbutton, dropdown, split, item: () => null, chip, form,
};
