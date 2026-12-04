import { useEffect, useRef, type FocusEvent, type KeyboardEvent, type PointerEvent, type MouseEvent, type ReactNode } from 'react';
import { rawUiEvent, type RElement } from '@nextmd/core';
import type { RenderContext } from './components';

/**
 * The renderer's side of the universal event path. It is the ONLY place that reads DOM events: it copies a fixed, small set of fields into a
 * registered raw object (`rawUiEvent`) and hands it to the runtime, which normalizes it into the read-only `event` the document sees.
 * Nothing here forwards DOM events, targets, handlers or props from the document to the DOM: handlers are chosen from a closed list below.
 */
const FIELD = /^(input|textarea|select)$/i;
export const inField = (t: EventTarget | null): boolean => { const el = t as HTMLElement | null; return !!el && (FIELD.test(el.tagName ?? '') || el.isContentEditable === true); };
const box = (host: HTMLElement | null) => { const t = (host?.firstElementChild ?? host) as HTMLElement | null; return t?.getBoundingClientRect?.() ?? null; };

export function ptr(e: { clientX: number; clientY: number; button?: number; shiftKey?: boolean; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean }, host: HTMLElement | null, type: string, id?: string, extra: Record<string, unknown> = {}) {
  const r = box(host);
  return rawUiEvent({ type, id, x: r ? e.clientX - r.left : 0, y: r ? e.clientY - r.top : 0, w: r?.width ?? 0, h: r?.height ?? 0, button: e.button ?? 0, shift: e.shiftKey, ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey, ...extra });
}
export function keyEv(e: { key: string; repeat: boolean; shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean; target: EventTarget | null }, type: string, id?: string) {
  // Typing inside a field belongs to that field (and to its `value`): no document handler ever sees those keystrokes.
  return rawUiEvent({ type, id, key: inField(e.target) ? '' : e.key, repeat: e.repeat, shift: e.shiftKey, ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey });
}

interface Drag { id: number; x0: number; y0: number; t0: number; started: boolean }
const DRAG_THRESHOLD = 4, SWIPE_MIN = 40, SWIPE_MS = 600;

export function EventBoundary({ node, ctx, children }: { node: RElement; ctx: RenderContext; children: ReactNode }) {
  const ev = node.events ?? {};
  const host = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const has = (n: string) => typeof ev[n] === 'function';
  const fire = (n: string, raw: object) => ev[n]?.(raw);
  const origin = <T,>(o: 'lifecycle' | 'reactive', fn: () => T): T => (ctx.withOrigin ? ctx.withOrigin(o, fn) : fn());

  // lifecycle: automatic, never carries gesture privileges
  useEffect(() => {
    if (has('mount')) origin('lifecycle', () => fire('mount', rawUiEvent({ type: 'mount', id: node.id })));
    return () => { if (has('unmount')) origin('lifecycle', () => fire('unmount', rawUiEvent({ type: 'unmount', id: node.id }))); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // visibility: IntersectionObserver on the component's own box
  const wantsVis = has('enterViewport') || has('leaveViewport');
  useEffect(() => {
    const el = (host.current?.firstElementChild ?? null) as Element | null;
    if (!wantsVis || !el || typeof IntersectionObserver === 'undefined') return;
    let was: boolean | null = null;
    const io = new IntersectionObserver((es) => {
      for (const e of es) {
        if (was === e.isIntersecting) continue;
        was = e.isIntersecting;
        origin('reactive', () => fire(e.isIntersecting ? 'enterViewport' : 'leaveViewport', rawUiEvent({ type: e.isIntersecting ? 'enterViewport' : 'leaveViewport', id: node.id })));
      }
    });
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsVis]);

  const wantsDrag = has('dragStart') || has('drag') || has('dragEnd') || has('swipe');
  const h: Record<string, unknown> = {};
  if (has('click')) h.onClick = (e: MouseEvent) => fire('click', ptr(e, host.current, 'click', node.id));
  if (has('doubleClick')) h.onDoubleClick = (e: MouseEvent) => fire('doubleClick', ptr(e, host.current, 'doubleClick', node.id));
  if (has('enter')) h.onPointerEnter = (e: PointerEvent) => fire('enter', ptr(e, host.current, 'enter', node.id));
  if (has('leave')) h.onPointerLeave = (e: PointerEvent) => fire('leave', ptr(e, host.current, 'leave', node.id));
  if (has('keyDown')) h.onKeyDown = (e: KeyboardEvent) => { if (!inField(e.target)) fire('keyDown', keyEv(e, 'keyDown', node.id)); };
  if (has('keyUp')) h.onKeyUp = (e: KeyboardEvent) => { if (!inField(e.target)) fire('keyUp', keyEv(e, 'keyUp', node.id)); };
  if (has('focus')) h.onFocus = (e: FocusEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) fire('focus', rawUiEvent({ type: 'focus', id: node.id })); };
  if (has('blur')) h.onBlur = (e: FocusEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) fire('blur', rawUiEvent({ type: 'blur', id: node.id })); };
  if (has('pointerDown') || wantsDrag) h.onPointerDown = (e: PointerEvent) => {
    if (has('pointerDown')) fire('pointerDown', ptr(e, host.current, 'pointerDown', node.id));
    if (wantsDrag && e.isPrimary) drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), started: false };
  };
  if (has('pointerMove') || wantsDrag) h.onPointerMove = (e: PointerEvent) => {
    if (has('pointerMove')) fire('pointerMove', ptr(e, host.current, 'pointerMove', node.id));
    const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (!g.started && Math.hypot(dx, dy) > DRAG_THRESHOLD) { g.started = true; if (has('dragStart')) fire('dragStart', ptr(e, host.current, 'dragStart', node.id, { dx, dy })); }
    if (g.started && has('drag')) fire('drag', ptr(e, host.current, 'drag', node.id, { dx, dy }));
  };
  const finish = (e: PointerEvent, cancel: boolean) => {
    const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    drag.current = null;
    const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (g.started && !cancel) {
      if (has('dragEnd')) fire('dragEnd', ptr(e, host.current, 'dragEnd', node.id, { dx, dy }));
      const ax = Math.abs(dx), ay = Math.abs(dy);
      if (has('swipe') && performance.now() - g.t0 < SWIPE_MS && Math.max(ax, ay) >= SWIPE_MIN && Math.max(ax, ay) > 1.5 * Math.min(ax, ay)) {
        fire('swipe', rawUiEvent({ type: 'swipe', id: node.id, dx, dy, direction: ax > ay ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up') }));
      }
    }
  };
  if (has('pointerUp') || wantsDrag) h.onPointerUp = (e: PointerEvent) => { if (has('pointerUp')) fire('pointerUp', ptr(e, host.current, 'pointerUp', node.id)); finish(e, false); };
  if (wantsDrag) { h.onPointerCancel = (e: PointerEvent) => finish(e, true); if (!h.onPointerLeave) h.onPointerLeave = (e: PointerEvent) => finish(e, true); }

  // `display: contents`: no box of its own (layout is unchanged); events from the component's descendants bubble through it.
  return <div ref={host} data-nmd-events="" data-nmd-pass="" style={{ display: 'contents' }} {...h}>{children}</div>;
}
