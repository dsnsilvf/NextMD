import { useT } from './i18n';
import { createContext, useContext, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Binding, RElement } from '@nextmd/core';
import type { RendererMap, RendererProps } from './components';
import { useEdgeFit } from './primitives';

const P = (n: RElement) => n.props;
const s = (v: unknown) => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
const act = (n: RElement, k: string) => (typeof n.props[k] === 'function' ? (n.props[k] as () => void) : undefined);

/**
 * Controlled when the node has a `bind` (the value lives in the document's @state — queryable, restorable, writable by buttons),
 * uncontrolled otherwise (internal state, no declaration needed). Every change also runs the `change` action.
 */
export function useControlled<T>(node: RElement, initial: T): [T, (v: T) => void] {
  const b = node.props.bind as Binding | undefined;
  const [local, setLocal] = useState<T>(initial);
  const value = b ? ((b.value === null || b.value === undefined ? initial : b.value) as T) : local;
  const set = (v: T) => { if (b) b.set(v); else setLocal(v); act(node, 'change')?.(); };
  return [value, set];
}

const isOpen = (v: unknown) => v === true || (v !== false && v !== null && v !== undefined && v !== 0 && v !== '');
const triggerOf = (n: RElement) => n.children.find((c): c is RElement => c.type === 'element' && c.name === 'trigger');

/** Trigger content: a child @trigger (any content) or a text button. Controlled overlays show no trigger unless one is given. */
function Trigger({ node, ctx, open, toggle, fallback }: { node: RElement; ctx: RendererProps['ctx']; open: boolean; toggle: () => void; fallback: string }) {
  const t = triggerOf(node);
  const controlled = !!node.props.bind;
  if (t) {
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } };
    return <span role="button" tabIndex={0} aria-haspopup="dialog" aria-expanded={open} className="inline-flex cursor-pointer" onClick={toggle} onKeyDown={key}>{ctx.renderNodes(t.children)}</span>;
  }
  const text = node.props.trigger !== undefined && node.props.trigger !== null ? s(node.props.trigger) : controlled ? '' : fallback;
  if (!text) return null;
  return <button type="button" className="nmd-btn nmd-btn-secondary" aria-haspopup="dialog" aria-expanded={open} onClick={toggle}>{text}</button>;
}
const bodyOf = (node: RElement, ctx: RendererProps['ctx']): ReactNode => ctx.renderNodes(node.children.filter((c) => !(c.type === 'element' && (c.name === 'trigger' || c.name === 'label'))));
/** Rich header: a child `@label { … }` replaces the `title` text (tabs, accordions); the rest of the body is the panel. */
const labelOf = (node: RElement, ctx: RendererProps['ctx']): ReactNode => { const l = node.children.find((c): c is RElement => c.type === 'element' && c.name === 'label'); return l ? ctx.renderNodes(l.children) : s(node.props.title); };

/**
 * Overlay placement and focus. Whether an overlay may use the viewport or take focus is decided ONCE, when it opens: only a recent user
 * gesture inside the view qualifies. A document that opens a modal by itself (initial state, a late response, a patch) stays inside
 * its own box and never steals focus from the host app.
 */
function useOverlay(open: boolean, ctx: RendererProps['ctx'], close: () => void) {
  const ref = useRef<HTMLElement | null>(null);
  const was = useRef(false);
  const mode = useRef<'contained' | 'viewport'>('contained');
  const focus = useRef(false);
  if (open && !was.current) { const user = !!ctx.userGesture?.(); focus.current = user; mode.current = user && ctx.overlay === 'viewport' && (!ctx.gate || ctx.gate.check('overlay.viewport', undefined, 'gesture').effect === 'allow') ? 'viewport' : 'contained'; }
  was.current = open;
  const from = useRef<HTMLElement | null>(null);
  // Focus goes into a user-opened overlay and comes back to what had it when the overlay closes (so an outer overlay keeps receiving Escape).
  useEffect(() => {
    if (open && focus.current) { from.current = document.activeElement as HTMLElement | null; ref.current?.focus(); }
    return () => { const b = from.current; from.current = null; if (b && b.isConnected) b.focus({ preventScroll: true }); };
  }, [open]);
  const closeRef = useRef(close); closeRef.current = close;
  /** Escape closes the overlay when focus is inside it: no listener on the host's document. */
  const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); } };
  return { ref, mode: mode.current, onKeyDown };
}
const BACKDROP: Record<'contained' | 'viewport', string> = { contained: 'absolute inset-0 z-10', viewport: 'fixed inset-0 z-50' };

function Modal({ node, ctx }: RendererProps) {
  const t = useT();
  const [v, set] = useControlled<unknown>(node, false);
  const open = isOpen(v);
  const o = useOverlay(open, ctx, () => set(false));
  return (
    <>
      <Trigger node={node} ctx={ctx} open={open} toggle={() => set(!open)} fallback={t.open} />
      {open ? (
        <div className={`${BACKDROP[o.mode]} flex items-center justify-center bg-black/50 p-4`} data-nmd-backdrop={o.mode} onClick={() => set(false)} onKeyDown={o.onKeyDown}>
          <div ref={(e) => { o.ref.current = e; }} tabIndex={-1} role="dialog" aria-modal="true" aria-label={s(P(node).title)} className="max-h-full w-full max-w-md overflow-auto rounded-xl border border-line bg-surface p-5 text-fg shadow-xl outline-none" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between"><h3 className="m-0 text-base font-semibold">{s(P(node).title)}</h3><button type="button" aria-label={t.close} className="text-muted hover:text-fg" onClick={() => set(false)}>✕</button></div>
            <div className="flex flex-col gap-3">{bodyOf(node, ctx)}</div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function Drawer({ node, ctx }: RendererProps) {
  const t = useT();
  const [v, set] = useControlled<unknown>(node, false);
  const open = isOpen(v), right = P(node).side !== 'left';
  const o = useOverlay(open, ctx, () => set(false));
  return (
    <>
      <Trigger node={node} ctx={ctx} open={open} toggle={() => set(!open)} fallback={t.open} />
      {open ? (
        <div className={`${BACKDROP[o.mode]} bg-black/40`} data-nmd-backdrop={o.mode} onClick={() => set(false)} onKeyDown={o.onKeyDown}>
          <aside ref={(e) => { o.ref.current = e; }} tabIndex={-1} role="dialog" aria-modal="true" aria-label={s(P(node).title)} onClick={(e) => e.stopPropagation()} className={`absolute top-0 h-full w-full max-w-sm overflow-auto border-line bg-surface p-5 text-fg shadow-xl outline-none ${right ? 'right-0 border-l' : 'left-0 border-r'}`}>
            <div className="mb-3 flex items-center justify-between"><h3 className="m-0 text-base font-semibold">{s(P(node).title)}</h3><button type="button" aria-label={t.close} className="text-muted hover:text-fg" onClick={() => set(false)}>✕</button></div>
            <div className="flex flex-col gap-3">{bodyOf(node, ctx)}</div>
          </aside>
        </div>
      ) : null}
    </>
  );
}

function Popover({ node, ctx }: RendererProps) {
  const [v, set] = useControlled<unknown>(node, false);
  const open = isOpen(v);
  const box = useEdgeFit<HTMLDivElement>(open);
  return (
    <span className="relative inline-block" onKeyDown={(e) => { if (open && e.key === 'Escape') { e.stopPropagation(); set(false); } }}>
      <Trigger node={node} ctx={ctx} open={open} toggle={() => set(!open)} fallback="Mais" />
      {open ? <div ref={box} role="dialog" className="absolute left-0 top-full z-40 mt-2 flex w-64 flex-col gap-2 rounded-[var(--nmd-radius,12px)] border border-line bg-surface p-3 text-sm text-fg shadow-lg">{bodyOf(node, ctx)}</div> : null}
    </span>
  );
}

/** A tab is identified by its `id` when it has one (stable across reordering/insertion), else by its title, else by its position. */
const tabKey = (t: RElement) => (typeof t.props.id === 'string' && t.props.id ? t.props.id : s(t.props.title));
function Tabs({ node, ctx }: RendererProps) {
  const tabs = node.children.filter((c): c is RElement => c.type === 'element' && c.name === 'tab');
  const [v, set] = useControlled<unknown>(node, 0);
  const uid = useId();
  const byName = typeof v === 'string';
  const found = byName ? tabs.findIndex((t) => tabKey(t) === v) : -1;
  const idx = Math.max(0, Math.min(tabs.length - 1, byName ? found : Number(v) || 0));
  const go = (i: number) => { const t = tabs[i]; if (t) set(byName ? tabKey(t) : i); };
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const key = (e: KeyboardEvent, i: number) => {
    const n = tabs.length; let to = -1;
    if (e.key === 'ArrowRight') to = (i + 1) % n; else if (e.key === 'ArrowLeft') to = (i - 1 + n) % n; else if (e.key === 'Home') to = 0; else if (e.key === 'End') to = n - 1;
    if (to >= 0) { e.preventDefault(); go(to); refs.current[to]?.focus(); }
  };
  return (
    <div>
      <div role="tablist" className="mb-2 inline-flex w-fit gap-1 rounded-lg bg-surface2 p-1">
        {tabs.map((t, i) => (
          <button key={t.key} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" id={`${uid}-t${i}`} aria-controls={`${uid}-p`} aria-selected={i === idx} tabIndex={i === idx ? 0 : -1} onClick={() => go(i)} onKeyDown={(e) => key(e, i)}
            className={`rounded-md px-3 py-1 text-sm font-medium transition ${i === idx ? 'bg-bg text-fg shadow-[var(--nmd-shadow-xs)]' : 'text-muted hover:text-fg'}`}>{labelOf(t, ctx)}</button>
        ))}
      </div>
      <div role="tabpanel" id={`${uid}-p`} aria-labelledby={`${uid}-t${idx}`} className="flex flex-col gap-3 pt-4">{tabs[idx] ? bodyOf(tabs[idx]!, ctx) : null}</div>
    </div>
  );
}

interface Group { isOpen: (k: string) => boolean; toggle: (k: string) => void }
const GroupCtx = createContext<Group | null>(null);
/** @accordions: single-open by default, `multiple` lets several stay open. State: `bind` (string key, or a list when multiple) or internal. */
function Accordions({ node, children }: RendererProps) {
  const multiple = P(node).multiple === true;
  const [v, set] = useControlled<unknown>(node, multiple ? [] : null);
  const keys = (): string[] => (Array.isArray(v) ? v.map(s) : v === null || v === undefined || v === '' ? [] : [s(v)]);
  const g: Group = {
    isOpen: (k) => keys().includes(k),
    toggle: (k) => {
      const cur = keys(), on = cur.includes(k);
      if (multiple) set(on ? cur.filter((x) => x !== k) : [...cur, k]); else set(on ? null : k);
    },
  };
  return <GroupCtx.Provider value={g}><div className="flex flex-col gap-2">{children}</div></GroupCtx.Provider>;
}

function Accordion({ node, ctx }: RendererProps) {
  const g = useContext(GroupCtx);
  const [v, set] = useControlled<unknown>(node, P(node).open === true);
  const k = tabKey(node);
  const open = g ? g.isOpen(k) : isOpen(v);
  const toggle = () => (g ? g.toggle(k) : set(!open));
  return (
    <details open={open} className="group rounded-lg border border-line bg-surface">
      <summary onClick={(e) => { e.preventDefault(); toggle(); }} aria-expanded={open} className="cursor-pointer select-none list-none px-4 py-2.5 text-sm font-medium after:float-right after:text-muted after:content-['+'] group-open:after:content-['−']">{labelOf(node, ctx)}</summary>
      <div className="flex flex-col gap-3 border-t border-line px-4 py-3">{bodyOf(node, ctx)}</div>
    </details>
  );
}

export const overlayRenderers: RendererMap = {
  modal: Modal, drawer: Drawer, popover: Popover, tabs: Tabs, accordion: Accordion, accordions: Accordions,
  trigger: ({ children }) => <>{children}</>,
};
