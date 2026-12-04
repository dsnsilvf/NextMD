import type { Span } from './ast';
import type { ThemeSet } from './theme';
import type { Sx } from './style';

/** Resolved ("rendered") tree produced by the runtime and consumed by any renderer. */
export type RNode = RElement | RMarkdown | RError;
/** Universal presentation props that were present in the source (their presence is static, so the DOM structure is stable). */
export interface Deco { visible?: boolean; tooltip?: string; opacity?: number; scale?: number; rotate?: number; dx?: number; dy?: number; skew?: number; origin?: string; transition?: number; delay?: number; ease?: string; animate?: string }
/** A validated animation definition (`@animation` + `@keyframe`). Only typed, clamped values: the renderer turns them into CSS keyframes itself. */
export interface AnimationDef { name: string; duration: number; delay: number; repeat: number | 'infinite'; easing: string; direction: string; fill: string; keyframes: { offset: number; props: Partial<Record<'opacity' | 'scale' | 'rotate' | 'dx' | 'dy' | 'w' | 'h', number> & Record<'bg' | 'border', string>> }[] }
export interface RElement { type: 'element'; key: string; name: string; props: Record<string, unknown>; children: RNode[]; data?: DataBody; id?: string; theme?: ThemeSet; degraded?: boolean; deco?: Deco;
  /** Validated style declarations from the cascade (design system → theme → variant → named style → properties → states). */
  sx?: Sx;
  /** Universal event handlers present in the source (click, pointerMove, keyDown, mount…). Called with a raw UI event collected by the renderer; the runtime turns it into the safe `event` object. */
  events?: Record<string, EventHandler> }
export type EventHandler = (raw?: unknown) => void;
export interface RMarkdown { type: 'markdown'; key: string; source: string }
export interface RError { type: 'error'; key: string; message: string; span?: Span }
export interface PairRow { label: string; value: number | string | null; values: (number | string)[] }
export type DataBody =
  | { kind: 'pairs'; rows: PairRow[] }
  | { kind: 'rows'; rows: string[][] }
  | { kind: 'lines'; lines: string[] }
  | { kind: 'config'; entries: Record<string, unknown> };
export interface Binding { path: string; value: unknown; set(v: unknown): void }
