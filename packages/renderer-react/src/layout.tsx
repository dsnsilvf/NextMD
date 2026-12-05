import { useT } from './i18n';
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import type { Binding, RElement } from '@nextmd/core';
import type { RendererMap, RendererProps } from './components';
import { act, Gly } from './primitives';
const bind = (n: RElement) => n.props.bind as Binding | undefined;

const P = (n: RElement) => n.props;
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const num = (v: unknown, lo: number, hi: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const SEP = 'border-line';

/** Splitpane divider: pointer drag and arrow keys, always clamped; the bound value is the first pane's percent. */
function Navigation({ node, children }: RendererProps) {
  const t = useT();
  return <nav aria-label={s(P(node).label) || t.navigation} className={`flex gap-1 ${P(node).direction === 'row' ? 'flex-row flex-wrap' : 'flex-col'}`}>{children}</nav>;
}
function Split({ node, children }: { node: RElement; children: React.ReactNode[] }) {
  const p = P(node), b = bind(node);
  const lo = num(p.min, 5, 45, 15), hi = num(p.max, 55, 95, 85);
  const [own, setOwn] = useState(num(p.size, lo, hi, 50));
  const size = b && typeof b.value === 'number' ? num(b.value, lo, hi, 50) : own;
  const col = p.direction === 'column', ref = useRef<HTMLDivElement>(null);
  const set = (v: number) => { const c = num(v, lo, hi, 50); setOwn(c); b?.set(c); };
  const onMove = (e: RPointerEvent) => { if (e.buttons !== 1 || !ref.current) return; const r = ref.current.getBoundingClientRect(); const len = col ? r.height : r.width; if (len > 0) set(((col ? e.clientY - r.top : e.clientX - r.left) / len) * 100); };
  const onKey = (e: KeyboardEvent) => { const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 2 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -2 : 0; if (d) { e.preventDefault(); set(size + d); } else if (e.key === 'Home') set(lo); else if (e.key === 'End') set(hi); };
  const [a, c] = children;
  return (
    <div ref={ref} className={`flex overflow-hidden rounded-lg border ${SEP} ${col ? 'flex-col' : 'flex-row'}`} style={{ height: num(p.height, 80, 1200, 240) }}>
      <div className="min-h-0 min-w-0 overflow-auto" style={{ flexBasis: `${size}%`, flexGrow: 0, flexShrink: 0 }}>{a}</div>
      <div role="separator" aria-orientation={col ? 'horizontal' : 'vertical'} aria-valuenow={Math.round(size)} aria-valuemin={lo} aria-valuemax={hi} tabIndex={0} onKeyDown={onKey}
        onPointerDown={(e) => e.currentTarget.setPointerCapture?.(e.pointerId)} onPointerMove={onMove} onPointerUp={() => act(node, 'change')?.()}
        className={`shrink-0 bg-surface2 hover:bg-accent/30 focus-visible:bg-accent/40 ${col ? 'h-1.5 cursor-row-resize' : 'w-1.5 cursor-col-resize'}`} />
      <div className="min-h-0 min-w-0 flex-1 overflow-auto">{c}</div>
    </div>
  );
}

export const layoutRenderers: RendererMap = {
  shell: ({ node, children }) => {
    const below = num(P(node).collapseBelow, 0, 2000, 480);
    const h = P(node).height ? num(P(node).height, 100, 2000, 300) : undefined;
    // regions: @header on top and @footer at the bottom span the whole shell; @sidebar, @main and anything else form the middle row
    const kids = Array.isArray(children) ? children : [children];
    const at = (nm: string) => kids.filter((_, i) => node.children[i]?.type === 'element' && (node.children[i] as { name?: string }).name === nm);
    const top = at('header'), bottom = at('footer');
    const middle = kids.filter((_, i) => { const n = node.children[i] as { name?: string } | undefined; return n?.name !== 'header' && n?.name !== 'footer'; });
    return (
      <div data-nmd-box="" className={`nmd-shell flex min-h-[15rem] flex-col overflow-hidden rounded-lg border ${SEP}`} style={{ '--nmd-shell-below': `${below}px`, height: h } as CSSProperties}>
        {top.length ? <div className={`nmd-shell-top border-b ${SEP} px-4 py-2`}>{top}</div> : null}
        <div className="nmd-shell-body flex min-h-0 flex-1">{middle}</div>
        {bottom.length ? <div className={`nmd-shell-bottom border-t ${SEP} px-4 py-2`}>{bottom}</div> : null}
      </div>
    );
  },
  sidebar: ({ node, children }) => {
    const open = P(node).open !== false, w = open ? num(P(node).w, 80, 400, 200) : 48;
    return <aside className={`nmd-sidebar shrink-0 overflow-auto border-line bg-surface2 p-3 ${P(node).side === 'right' ? 'order-last border-l' : 'border-r'}`} style={{ width: w }} aria-expanded={open}>{open ? children : null}</aside>;
  },
  main: ({ children }) => <main className="nmd-main flex min-w-0 flex-1 flex-col gap-3 overflow-auto p-4">{children}</main>,
  header: ({ children }) => <header className={`flex flex-wrap items-center gap-3 border-b ${SEP} pb-2`}>{children}</header>,
  footer: ({ children }) => <footer className={`flex flex-wrap items-center gap-3 border-t ${SEP} pt-2 text-sm text-muted`}>{children}</footer>,
  navigation: Navigation,
  navitem: ({ node, children }) => {
    const p = P(node), on = p.active === true;
    return <button type="button" disabled={p.disabled === true} aria-current={on ? 'page' : undefined} onClick={act(node, 'click')} className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-left text-sm hover:bg-surface2 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50 ${on ? 'bg-accent/15 font-semibold text-accent' : 'text-fg'}`}>{p.icon ? <Gly name={s(p.icon)} size={16} /> : null}{node.children.length ? children : s(p.text)}</button>;
  },
  toolbar: ({ node, children }) => <div role="toolbar" aria-label={s(P(node).label)} className="flex flex-wrap items-center gap-2">{children}</div>,
  breadcrumb: ({ node }) => {
    const t = useT();
    const lines = node.data?.kind === 'lines' ? node.data.lines.map((l) => l.trim()).filter(Boolean).slice(0, 12) : [];
    return <nav aria-label={t.breadcrumb}><ol className="flex flex-wrap items-center gap-1 text-sm text-muted">{lines.map((l, i) => <li key={i} aria-current={i === lines.length - 1 ? 'page' : undefined} className={i === lines.length - 1 ? 'font-medium text-fg' : ''}>{i > 0 ? <span aria-hidden="true"> / </span> : null}{l}</li>)}</ol></nav>;
  },
  splitpane: ({ node, children }) => <Split node={node} children={Array.isArray(children) ? children : [children]} />,
  scrollarea: ({ node, children }) => {
    const t = useT();
    const d = P(node).direction;
    return <div tabIndex={0} role="region" aria-label={t.scrollArea} className={`min-h-0 ${d === 'x' ? 'overflow-x-auto' : d === 'both' ? 'overflow-auto' : 'overflow-y-auto'}`} style={P(node).height === undefined || P(node).height === null ? undefined : { maxHeight: num(P(node).height, 40, 1200, 200) }}>{children}</div>;
  },
  anchor: ({ node, children }) => { const p = P(node); const at = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? `${Math.max(0, Math.min(4000, v))}px` : typeof v === 'string' && /^\d{1,3}(\.\d+)?%$/.test(v) ? `${Math.min(100, parseFloat(v))}%` : undefined); return <div className="nmd-anchor" style={{ position: 'absolute', left: at(p.left), top: at(p.top), right: at(p.right), bottom: at(p.bottom), maxWidth: '100%', maxHeight: '100%' }}>{children}</div>; },
  layer: ({ node, children }) => <div className="nmd-overlay relative overflow-hidden" style={{ height: num(P(node).height, 16, 1200, 160), width: P(node).w ? num(P(node).w, 16, 4000, 200) : undefined }}>{children}</div>,
  outlet: ({ children }) => <>{children}</>,
  page: () => null,
};
