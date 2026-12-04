import type { PropSpec } from './registry';

/**
 * The universal event vocabulary. Every component shares ONE registration / validation / authorization / execution path; a document can only
 * attach actions to events that exist here (and that the component supports), never arbitrary DOM handlers.
 */
export type EventGroup = 'pointer' | 'keyboard' | 'form' | 'gesture' | 'lifecycle' | 'visibility' | 'animation' | 'media' | 'temporal' | 'permission';
export interface EventInfo {
  name: string;
  group: EventGroup;
  /** Accepted by every visual component through the universal props (the others are declared by the components that produce them). */
  universal: boolean;
  /** Fires many times per second: coalesced and throttled by the dispatcher. */
  highFrequency?: boolean;
  /** Fields of the safe `event` object that are meaningful for this event. */
  fields: readonly string[];
  doc: string;
}
const E = (name: string, group: EventGroup, universal: boolean, fields: readonly string[], doc: string, highFrequency = false): EventInfo => ({ name, group, universal, fields, doc, highFrequency });
const PTR = ['x', 'y', 'w', 'h', 'button', 'shift', 'ctrl', 'alt', 'meta'] as const;
const KEY = ['key', 'repeat', 'shift', 'ctrl', 'alt', 'meta'] as const;
export const EVENT_CATALOG: Readonly<Record<string, EventInfo>> = Object.freeze(Object.fromEntries([
  E('click', 'pointer', true, PTR, 'Pointer press and release on the component'),
  E('doubleClick', 'pointer', true, PTR, 'Two quick clicks'),
  E('pointerDown', 'pointer', true, PTR, 'Pointer pressed'),
  E('pointerUp', 'pointer', true, PTR, 'Pointer released'),
  E('pointerMove', 'pointer', true, PTR, 'Pointer moved over the component (throttled)', true),
  E('enter', 'pointer', true, PTR, 'Pointer entered'),
  E('leave', 'pointer', true, PTR, 'Pointer left'),
  E('keyDown', 'keyboard', true, KEY, 'Key pressed while the component (or the document) has focus'),
  E('keyUp', 'keyboard', true, KEY, 'Key released while focused'),
  E('input', 'form', false, ['value'], 'A field changed while typing'),
  E('change', 'form', false, ['value'], 'A field\'s value was committed'),
  E('focus', 'form', true, [], 'Focus entered the component'),
  E('blur', 'form', true, [], 'Focus left the component'),
  E('submit', 'form', false, [], 'A form was submitted'),
  E('reset', 'form', false, [], 'A form was reset'),
  E('dragStart', 'gesture', true, ['x', 'y', 'dx', 'dy'], 'A drag began (pointer moved past a small threshold while pressed)'),
  E('drag', 'gesture', true, ['x', 'y', 'dx', 'dy'], 'Dragging (throttled)', true),
  E('dragEnd', 'gesture', true, ['x', 'y', 'dx', 'dy'], 'Drag finished'),
  E('swipe', 'gesture', true, ['direction', 'dx', 'dy'], 'A quick directional gesture: direction is left | right | up | down'),
  E('mount', 'lifecycle', true, [], 'The component was added to the document'),
  E('unmount', 'lifecycle', true, [], 'The component is being removed'),
  E('suspend', 'lifecycle', false, [], 'The document was suspended (document level)'),
  E('resume', 'lifecycle', false, [], 'The document resumed (document level)'),
  E('enterViewport', 'visibility', true, [], 'The component became visible on screen'),
  E('leaveViewport', 'visibility', true, [], 'The component left the screen'),
  E('animationStart', 'animation', true, ['animation'], 'An animation started'),
  E('animationEnd', 'animation', true, ['animation'], 'An animation finished'),
  E('animationCancel', 'animation', true, ['animation'], 'An animation was cancelled'),
  E('animationIteration', 'animation', true, ['animation'], 'An animation repeated'),
  E('play', 'media', false, [], 'Media started playing'),
  E('pause', 'media', false, [], 'Media paused'),
  E('ended', 'media', false, [], 'Media reached the end'),
  E('loaded', 'media', false, [], 'Media (or an image) finished loading'),
  E('error', 'media', false, [], 'Media (or an image) failed to load'),
  E('tick', 'temporal', false, ['delta', 'time'], 'Scheduled tick: delta is in SECONDS since the previous tick (capped; lost ticks are never replayed)'),
  E('timeout', 'temporal', false, ['time'], 'A one-shot timer elapsed'),
  E('granted', 'permission', false, ['permission'], 'The host granted a permission (document level)'),
  E('revoked', 'permission', false, ['permission'], 'A permission was revoked (document level)'),
].map((e) => [e.name, e])));
export const isEventName = (s: string): boolean => Object.hasOwn(EVENT_CATALOG, s);

/** Universal event props (type `action`, `universal`): appended to every visual component unless it already declares one of the same name. */
export const UNIVERSAL_EVENT_PROPS: PropSpec[] = Object.values(EVENT_CATALOG).filter((e) => e.universal).map((e) => ({
  name: e.name, type: 'action' as const, positional: false, universal: true, doc: `${e.doc}. The action can read \`event\` (${e.fields.length ? e.fields.join(', ') : 'no fields'}).`,
}));

// ------------------------------------------------------------------------------------------------ safe event object
/** What an action can read as `event`: plain, frozen, serializable data. Never an EventTarget, DOM node, function or host object. */
export interface SafeEvent {
  readonly type: string; readonly id: string;
  readonly x: number; readonly y: number; readonly w: number; readonly h: number;
  readonly dx: number; readonly dy: number; readonly button: number;
  readonly value: string | number | boolean | null;
  readonly key: string; readonly repeat: boolean;
  readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean; readonly meta: boolean;
  readonly direction: string; readonly delta: number; readonly time: number;
  readonly animation: string; readonly permission: string;
}
/** Keys a document may observe. Letters/digits are reported only when focus is NOT inside a text field (see the renderer). */
const NAMED_KEYS = new Set(['Enter', 'Escape', 'Tab', 'Backspace', 'Delete', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', ' ', 'Space']);
const DIRECTIONS = new Set(['left', 'right', 'up', 'down']);
const num = (v: unknown, lim = 1_000_000, scale = 100): number => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(-lim, Math.min(lim, v)) * scale) / scale : 0);
const bool = (v: unknown): boolean => v === true;
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
export function authorizedKey(k: unknown): string {
  if (typeof k !== 'string') return '';
  if (NAMED_KEYS.has(k)) return k === ' ' ? 'Space' : k;
  return /^[a-zA-Z0-9]$/.test(k) ? k : '';       // single letters/digits only: no IME / composed / dead / unidentified keys
}
/**
 * Only objects registered here are read by `makeSafeEvent`: the renderer builds them explicitly from the fields it chooses to expose.
 * A DOM/React event passed by mistake yields an empty event instead of leaking its fields (client coordinates, targets…).
 */
const RAW = new WeakSet<object>();
export function rawUiEvent<T extends object>(o: T): T { RAW.add(o); return o; }
/** Normalizes whatever the renderer collected into a SafeEvent. Unknown fields are dropped, numbers clamped, strings limited. */
export function makeSafeEvent(raw: unknown, fallbackType = 'unknown'): SafeEvent {
  const r = (raw && typeof raw === 'object' && RAW.has(raw) ? raw : {}) as Record<string, unknown>;
  const type = typeof r.type === 'string' && isEventName(r.type) ? r.type : fallbackType;
  const v = r.value;
  const value = typeof v === 'string' ? v.slice(0, 2000) : typeof v === 'number' ? num(v, 1e12) : typeof v === 'boolean' ? v : null;
  const id = typeof r.id === 'string' && /^[\w.-]{1,64}$/.test(r.id) ? r.id : '';
  return Object.freeze({
    type, id, x: num(r.x), y: num(r.y), w: num(r.w), h: num(r.h), dx: num(r.dx), dy: num(r.dy),
    button: typeof r.button === 'number' && r.button >= 0 && r.button <= 4 ? Math.trunc(r.button) : 0,
    value, key: authorizedKey(r.key), repeat: bool(r.repeat),
    shift: bool(r.shift), ctrl: bool(r.ctrl), alt: bool(r.alt), meta: bool(r.meta),
    direction: typeof r.direction === 'string' && DIRECTIONS.has(r.direction) ? r.direction : '',
    delta: num(r.delta, 60, 1e5), time: num(r.time, 1e12),
    animation: str(r.animation, 64).replace(/[^\w.-]/g, ''), permission: str(r.permission, 32).replace(/[^\w.]/g, ''),
  });
}
