/** Renderer-agnostic scene graph produced by the canvas engine. All coordinates are resolved. */
export interface ShapeInput { name: string; props: Record<string, unknown>; children: ShapeInput[] }
export interface Style {
  fill?: string; stroke?: string; strokeWidth?: number; opacity?: number; dash?: boolean;
  rotate?: { deg: number; cx: number; cy: number }; anim?: string; halo?: boolean; transition?: number;
}
export type SceneItem =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; r: number; style: Style; id?: string }
  | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number; style: Style; id?: string }
  | { kind: 'path'; d: string; style: Style; id?: string }
  | { kind: 'polygon'; points: string; style: Style; id?: string }
  | { kind: 'text'; x: number; y: number; text: string; size: number; anchor: 'start' | 'middle' | 'end'; color?: string; bold: boolean; style: Style }
  | { kind: 'icon'; x: number; y: number; size: number; paths: string[]; color?: string; style: Style }
  | { kind: 'group'; tx: number; ty: number; rotate: number; scale: number; cx: number; cy: number; opacity: number; children: SceneItem[]; id?: string; handler?: string; transition?: number };
export interface GradientDef { id: string; kind: 'linear' | 'radial'; stops: string[]; angle: number }
export interface Scene {
  width: number; height: number; viewBox: [number, number, number, number]; auto: boolean;
  bg?: string; grid: boolean; defs: GradientDef[]; items: SceneItem[]; diagnostics: string[];
  /** Absolute bounding boxes by element id (for tooling / tests). */
  boxes: Record<string, { x: number; y: number; w: number; h: number }>;
  /** Click handlers referenced by group.handler (host/renderer wires them to events). */
  handlers: Record<string, () => void>;
}
