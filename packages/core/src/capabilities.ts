import type { ComponentSpec } from './registry';

export type Profile = 'basic' | 'interactive' | 'full';
export const FEATURES = ['markdown', 'theme', 'media', 'charts', 'canvas', 'state', 'interactive', 'forms', 'events', 'patches', 'modules', 'multifile', 'userComponents', 'animations', 'layouts', 'navigation', 'sidebar'] as const;
export type Feature = (typeof FEATURES)[number];
export interface Capabilities { profile: Profile; features: ReadonlySet<Feature> }

const BASIC: Feature[] = ['markdown', 'theme', 'media', 'charts', 'canvas'];
const INTERACTIVE: Feature[] = [...BASIC, 'state', 'interactive', 'forms', 'events', 'patches', 'layouts'];
const FULL: Feature[] = [...INTERACTIVE, 'modules', 'multifile', 'userComponents', 'animations', 'navigation', 'sidebar'];
export const PROFILES: Record<Profile, readonly Feature[]> = { basic: BASIC, interactive: INTERACTIVE, full: FULL };

export type CapabilityInput = Profile | Feature[] | { profile?: Profile; allow?: Feature[]; deny?: Feature[] };
/** Capabilities are decided by the host only; a document can never widen them. */
export function resolveCapabilities(input: CapabilityInput = 'full'): Capabilities {
  const o = typeof input === 'string' ? { profile: input } : Array.isArray(input) ? { profile: undefined, allow: input } : input;
  const features = new Set<Feature>(o.profile ? PROFILES[o.profile] : []);
  o.allow?.forEach((f) => features.add(f));
  o.deny?.forEach((f) => features.delete(f));
  const profile: Profile = features.has('modules') ? 'full' : features.has('interactive') ? 'interactive' : 'basic';
  return { profile, features };
}
export const has = (c: Capabilities, f: Feature) => c.features.has(f);

const CATEGORY_FEATURE: Record<string, Feature | undefined> = { Visualization: 'charts', Charts: 'charts', Drawing: 'canvas', Forms: 'forms', Controls: 'forms', Navigation: 'interactive', Overlay: 'interactive', Multimedia: 'media' };
export function componentAllowed(spec: ComponentSpec, c: Capabilities): boolean {
  const f = (spec.feature as Feature | undefined) ?? CATEGORY_FEATURE[spec.category];
  if (f && !c.features.has(f)) return false;
  if (spec.requires === 'interactive' && !c.features.has('interactive')) return false;
  if (spec.requires === 'full' && c.profile !== 'full') return false;
  return true;
}
