import { resolveCapabilities, type CapabilityInput, type Capabilities, type Feature, type StylingConfig, type DesignSystemOption } from '@nextmd/core';
import type { Limits, SurfaceInfo } from '@nextmd/runtime';

export type SurfaceType = 'inline' | 'panel' | 'application' | 'canvas' | (string & {});
/** What a surface can offer documents, in the host's words. Names map onto the capability features; unknown names are ignored. */
export type SurfaceCapability = 'basic' | 'interactive' | 'charts' | 'geometry' | 'animations' | 'layouts' | 'navigation' | 'internalNavigation' | 'sidebar' | 'forms' | 'media' | 'components' | 'modules' | (string & {});

export interface SurfaceConfig {
  id?: string;
  type: SurfaceType;
  /** Maximum size the host gives the document (px). `height` is also what documents read as `surface.height`. */
  maxWidth?: number; maxHeight?: number;
  /** A list of capability names, or `{ sidebar: false, geometry: true }`. Omitted = the type's defaults (see SURFACE_DEFAULTS). */
  capabilities?: SurfaceCapability[] | Record<string, boolean>;
  /** Work and size limits (maxNodes, maxOperations…): applied on top of the host's, never above them. */
  limits?: Partial<Limits>;
  /** Visual policy and theme of this surface (merged between the host's and the document's). */
  styling?: StylingConfig;
  designSystem?: DesignSystemOption;
  /** `contained`: overlays stay inside the surface. `viewport` is allowed only on surfaces the host trusts to cover the whole window. */
  overlays?: 'contained' | 'viewport';
  /** Whether the document may use internal navigation (pages, history). Independent of the host router, which a document never reaches. */
  navigation?: 'internal' | 'none';
}

/** Capabilities every surface type grants unless the host says otherwise. */
export const SURFACE_DEFAULTS: Record<string, SurfaceCapability[]> = {
  inline: ['interactive', 'charts', 'geometry', 'animations', 'forms', 'media', 'components'],
  panel: ['interactive', 'charts', 'geometry', 'animations', 'forms', 'media', 'layouts', 'components'],
  application: ['interactive', 'charts', 'geometry', 'animations', 'forms', 'media', 'layouts', 'navigation', 'sidebar', 'components'],
  canvas: ['interactive', 'geometry', 'animations', 'media', 'components'],
};
const TO_FEATURE: Record<string, Feature[]> = {
  interactive: ['state', 'interactive', 'events', 'patches'], charts: ['charts'], geometry: ['canvas'], animations: ['animations'], layouts: ['layouts'], navigation: ['navigation'],
  internalNavigation: ['navigation'], sidebar: ['sidebar'], forms: ['forms'], media: ['media'], components: ['userComponents'], modules: ['modules', 'multifile'],
};
/** Limits that a surface type implies; the host's explicit `limits` override them (downwards only, see `applyLimits`). */
export const SURFACE_LIMITS: Record<string, Partial<Limits>> = {
  inline: { maxNodes: 600 }, panel: { maxNodes: 3000 }, application: { maxNodes: 10_000 }, canvas: { maxNodes: 4000 },
};

/**
 * A rendering area offered by the host (Phase 2.5). A document may *ask* for capabilities (`@permissions`, the features it uses) but can never widen
 * the surface: a message cannot make itself an application. Surfaces are plain data plus a size the host updates; they hold no document state.
 */
export class Surface {
  readonly id: string;
  readonly type: SurfaceType;
  readonly capabilities: Capabilities;
  private size = { width: null as number | null, height: null as number | null };
  private listeners = new Set<() => void>();
  constructor(readonly config: SurfaceConfig) {
    this.id = config.id ?? `surface-${Math.random().toString(36).slice(2, 8)}`;
    this.type = config.type;
    this.capabilities = resolveCapabilities(surfaceCapabilityInput(config));
    this.size.height = config.maxHeight ?? null;
  }
  /** Facts a document reads as `surface`. */
  info(): Partial<SurfaceInfo> { return { type: this.type, width: this.size.width, height: this.size.height }; }
  /** Called by the host (or the view) when the available area changes. */
  resize(width: number | null, height?: number | null): void {
    const w = width === null ? null : Math.max(0, Math.min(this.config.maxWidth ?? 20_000, width));
    const h = height === undefined ? this.size.height : height === null ? null : Math.max(0, Math.min(this.config.maxHeight ?? 20_000, height));
    if (w === this.size.width && h === this.size.height) return;
    this.size = { width: w, height: h };
    for (const l of this.listeners) l();
  }
  get width() { return this.size.width; }
  get height() { return this.size.height; }
  subscribe(l: () => void): () => void { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  supports(name: SurfaceCapability): boolean { const f = TO_FEATURE[name]; return !f || f.every((x) => this.capabilities.features.has(x)); }
}

export function surfaceCapabilityInput(c: SurfaceConfig): CapabilityInput {
  const base = SURFACE_DEFAULTS[c.type] ?? SURFACE_DEFAULTS.inline!;
  const on = new Set<string>(Array.isArray(c.capabilities) ? c.capabilities : base);
  if (c.capabilities && !Array.isArray(c.capabilities)) { for (const [k, v] of Object.entries(c.capabilities)) { if (v) on.add(k); else on.delete(k); } }
  const allow: Feature[] = [];
  for (const k of on) for (const f of TO_FEATURE[k] ?? []) allow.push(f);
  return { profile: 'basic', allow };
}

/** Intersection of two capability sets: what both allow. */
export function intersectCapabilities(a: Capabilities, b: Capabilities): CapabilityInput {
  return { profile: undefined, allow: [...a.features].filter((f) => b.features.has(f)) };
}
