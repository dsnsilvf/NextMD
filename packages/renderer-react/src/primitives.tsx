import { isValidElement, useId, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import type { RElement } from '@nextmd/core';
import { paletteColor } from '@nextmd/core';
import { ICONS } from '@nextmd/canvas';

export const P = (n: RElement) => n.props;
export const s = (v: unknown) => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
export const act = (n: RElement, k: string) => (typeof n.props[k] === 'function' ? (n.props[k] as () => void) : undefined);

export const Gly = ({ name, size, color }: { name: string; size: number; color?: string }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color ? paletteColor(color) : 'currentColor'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{(Object.hasOwn(ICONS, name) ? ICONS[name]! : []).map((d, i) => <path key={i} d={d} />)}</svg>
);

export interface BtnProps {
  text?: string; icon?: string; iconPosition?: string; color?: unknown; variant?: string; size?: string;
  disabled?: boolean; loading?: boolean; pressed?: boolean; block?: boolean; label?: string;
  onClick?: ((e: MouseEvent<HTMLButtonElement>) => void) | undefined; className?: string; extra?: Record<string, unknown>;
  /** Composed content (icons, text, any non-interactive component); replaces `text`/`icon` when present. */
  content?: ReactNode;
  onKeyDown?: (e: KeyboardEvent<HTMLButtonElement>) => void; btnRef?: (el: HTMLButtonElement | null) => void; tabIndex?: number;
}
/** The one button primitive: @button, @toggle, @iconbutton, @split, @dropdown and option buttons all render through it. */
export function Btn(p: BtnProps) {
  const text = p.text ?? '', size = p.size || 'md', loading = p.loading === true, disabled = p.disabled === true || loading;
  const col = p.color ? paletteColor(s(p.color)) : undefined;
  const style: CSSProperties = col ? ({ '--btn': col } as CSSProperties) : {};
  const ic = loading ? <span className="nmd-spin"><Gly name="loader" size={16} /></span> : p.icon ? <Gly name={p.icon} size={size === 'lg' ? 18 : 16} /> : null;
  const right = p.iconPosition === 'right' && !loading;
  return (
    <button type="button" ref={p.btnRef} disabled={disabled} tabIndex={p.tabIndex} aria-busy={loading || undefined} aria-pressed={typeof p.pressed === 'boolean' ? p.pressed : undefined}
      aria-label={!text && !p.content ? p.label || p.icon : undefined} data-pressed={p.pressed === true ? '' : undefined} data-color={col ? '' : undefined}
      className={`nmd-btn nmd-btn-${p.variant || 'primary'} nmd-btn-${size}${p.block ? ' nmd-btn-block' : ''}${!text && !p.content ? ' nmd-btn-icon' : ''}${p.className ? ' ' + p.className : ''}`} style={style}
      onClick={p.onClick} onKeyDown={p.onKeyDown} {...p.extra}>
      {!right ? ic : null}{text ? <span>{text}</span> : null}{p.content ?? null}{right ? ic : null}
    </button>
  );
}
/** Button props read straight from an RElement (shared by the button-like components). */
export const btnProps = (node: RElement): BtnProps => {
  const p = node.props;
  return { text: s(p.text), icon: p.icon ? s(p.icon) : undefined, iconPosition: s(p.iconPosition), color: p.color, variant: s(p.variant) || undefined, size: s(p.size) || undefined, disabled: p.disabled === true, loading: p.loading === true, pressed: typeof p.pressed === 'boolean' ? p.pressed : undefined, block: p.block === true, label: p.label ? s(p.label) : node.deco?.tooltip };
};

export interface Opt { label: string; value: unknown; icon?: string; disabled?: boolean }
export function normOpts(v: unknown): Opt[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 500).map((o): Opt => {
    if (o !== null && typeof o === 'object' && !Array.isArray(o)) {
      const r = o as Record<string, unknown>;
      return { label: s(r.label ?? r.value), value: r.value ?? r.label, icon: r.icon ? s(r.icon) : undefined, disabled: r.disabled === true };
    }
    return { label: s(o), value: o };
  });
}
export const same = (a: unknown, b: unknown) => a === b || (a !== null && b !== null && a !== undefined && b !== undefined && typeof a !== 'object' && typeof b !== 'object' && s(a) === s(b));

/** Accessibility + state wiring shared by every form field: ids, aria, disabled/readonly/required, error and helper text. */
export function useField(node: RElement) {
  const id = useId();
  const p = node.props;
  const error = p.error === undefined || p.error === null || p.error === false || p.error === true ? '' : s(p.error);
  const helper = s(p.helperText);
  const descId = error || helper ? `${id}-d` : undefined;
  const off = p.disabled === true, ro = p.readonly === true || off;
  const attrs = { id, disabled: off, 'aria-invalid': error ? (true as const) : undefined, 'aria-describedby': descId, 'aria-required': p.required === true ? (true as const) : undefined };
  return { id, attrs, off, ro, error, helper, descId, required: p.required === true };
}
export function Shell({ f, label, inline, children, group }: { f: ReturnType<typeof useField>; label?: unknown; inline?: boolean; children: ReactNode; group?: boolean }) {
  const lab = isValidElement(label) ? label : s(label);
  const head = lab ? <span className="font-medium">{lab}{f.required ? <span aria-hidden className="ml-0.5 text-err">*</span> : null}</span> : null;
  return (
    <div className={`flex ${inline ? 'flex-row items-center gap-2' : 'flex-col gap-1.5'} text-sm ${f.off ? 'opacity-60' : ''}`} data-invalid={f.error ? '' : undefined}>
      {inline ? children : null}
      {group ? head : lab ? <label htmlFor={f.id} className="font-medium">{lab}{f.required ? <span aria-hidden className="ml-0.5 text-err">*</span> : null}</label> : null}
      {inline ? null : children}
      {f.error ? <p id={f.descId} role="alert" className="m-0 text-xs text-err">{f.error}</p> : f.helper ? <p id={f.descId} className="m-0 text-xs text-muted">{f.helper}</p> : null}
    </div>
  );
}
export const ctl = 'w-full rounded-[var(--nmd-radius,8px)] border border-line bg-surface px-3 py-1.5 text-fg outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent transition focus:border-accent focus:ring-2 focus:ring-accent/25 aria-[invalid=true]:border-err disabled:cursor-not-allowed';


/**
 * Keeps an absolutely-positioned popup (menu, popover, listbox) inside the viewport: shifts it horizontally, flips it above its
 * anchor when there is more room there, and caps its height otherwise. Measured in the browser after layout; a no-op where
 * layout does not exist (SSR, jsdom/happy-dom). The popup is never moved outside its own message: it only slides within the viewport.
 */
export function useEdgeFit<T extends HTMLElement>(open: boolean) {
  const ref = useRef<T | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!open || !el || typeof window === 'undefined') return;
    const M = 8;
    const fit = () => {
      el.style.transform = ''; el.style.width = ''; el.style.top = ''; el.style.bottom = ''; el.style.maxHeight = ''; el.style.marginBottom = '';
      let r = el.getBoundingClientRect();
      if (!r.width && !r.height) return;                                   // no layout available
      const vw = document.documentElement.clientWidth, vh = window.innerHeight;
      if (r.width > vw - 2 * M) { el.style.width = `${vw - 2 * M}px`; r = el.getBoundingClientRect(); }
      let dx = 0;
      if (r.right > vw - M) dx = vw - M - r.right;
      if (r.left + dx < M) dx = M - r.left;
      if (dx) el.style.transform = `translateX(${Math.round(dx)}px)`;
      if (r.bottom > vh - M) {
        const anchor = (el.offsetParent as HTMLElement | null)?.getBoundingClientRect();
        const above = anchor ? anchor.top - M : 0, below = vh - M - r.top;
        if (anchor && above > below) {
          el.style.top = 'auto'; el.style.bottom = '100%'; el.style.marginTop = '0'; el.style.marginBottom = '0.25rem';
          if (r.height > above) { el.style.maxHeight = `${Math.max(80, above)}px`; el.style.overflowY = 'auto'; }
        } else if (r.height > below) { el.style.maxHeight = `${Math.max(80, below)}px`; el.style.overflowY = 'auto'; }
      }
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [open]);
  return ref;
}
