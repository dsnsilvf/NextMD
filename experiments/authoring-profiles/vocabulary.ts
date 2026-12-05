/** Phase 2.7.4.2 — EXPERIMENTAL authoring-profile vocabulary. A registry OVERLAY: stable semantic ids → per-profile symbol names. Nothing here is imported by production code.
 *  Canonical = the current production vocabulary (what the existing parser/validator/runtime accept). Profiles only rename symbols and change the literal convention;
 *  values are shared (identical across profiles). `compact` below is the PROPOSED compact vocabulary; `COMPACT_FROZEN` is the evidence-filtered subset (tokenizer study). */
/** `quoted` = ABLATION profile: canonical names + the profile literal convention + shared values (isolates quoting/values from naming). */
export type ProfileName = 'human' | 'compact' | 'lean' | 'quoted';
export type ValueKind = 'dimension' | 'spacing' | 'number' | 'boolean' | 'enum' | 'color' | 'string' | 'passthrough';

export interface Sym {
  id: string;
  /** canonical (production) names, resolved in order against the component's own+universal props: the first one the component declares wins (context-specific resolution). */
  canonical: string[];
  human: string;
  compact: string;
  /** Used by `lean` (frozen, evidence-filtered); defaults to `human` unless listed in COMPACT_FROZEN. */
  note?: string;
}
export interface CompSym { id: string; canonical: string; human: string; compact: string }

export const COMPONENT_SYMBOLS: CompSym[] = [
  { id: 'layout.column', canonical: 'column', human: 'column', compact: 'col' },
  { id: 'control.button', canonical: 'button', human: 'button', compact: 'btn' },
];

/** `canonical: ['width','w']` = own `width` (@canvas, @rect, @image…) if the component declares it, else the universal `w`: ONE semantic id, context-specific resolution. */
export const PROP_SYMBOLS: Sym[] = [
  { id: 'size.width', canonical: ['width', 'w'], human: 'width', compact: 'w' },
  { id: 'size.height', canonical: ['height', 'h'], human: 'height', compact: 'h' },
  { id: 'size.minWidth', canonical: ['minw'], human: 'minWidth', compact: 'minw' },
  { id: 'size.maxWidth', canonical: ['maxw'], human: 'maxWidth', compact: 'maxw' },
  { id: 'size.minHeight', canonical: ['minh'], human: 'minHeight', compact: 'minh' },
  { id: 'size.maxHeight', canonical: ['maxh'], human: 'maxHeight', compact: 'maxh' },
  { id: 'space.margin', canonical: ['m'], human: 'margin', compact: 'm', note: 'spacing SCALE (x4px), not px — same as canonical m' },
  { id: 'space.marginTop', canonical: ['mt'], human: 'marginTop', compact: 'mt' },
  { id: 'space.marginRight', canonical: ['mr'], human: 'marginRight', compact: 'mr' },
  { id: 'space.marginBottom', canonical: ['mb'], human: 'marginBottom', compact: 'mb' },
  { id: 'space.marginLeft', canonical: ['ml'], human: 'marginLeft', compact: 'ml' },
  { id: 'space.padding', canonical: ['pad'], human: 'padding', compact: 'p', note: 'spacing SCALE (x4px), not px; canvas own `padding` (px) is a DIFFERENT concept and is deliberately NOT mapped' },
  { id: 'space.paddingTop', canonical: ['pt'], human: 'paddingTop', compact: 'pt' },
  { id: 'space.paddingRight', canonical: ['pr'], human: 'paddingRight', compact: 'pr' },
  { id: 'space.paddingBottom', canonical: ['pb'], human: 'paddingBottom', compact: 'pb' },
  { id: 'space.paddingLeft', canonical: ['pl'], human: 'paddingLeft', compact: 'pl' },
  { id: 'surface.background', canonical: ['bg'], human: 'background', compact: 'bg', note: 'surface colour; drawing `fill` is a different concept and is NOT unified' },
  { id: 'surface.borderColor', canonical: ['border'], human: 'borderColor', compact: 'border' },
  { id: 'surface.borderWidth', canonical: ['bw'], human: 'borderWidth', compact: 'bw' },
  { id: 'text.color', canonical: ['fg', 'color'], human: 'color', compact: 'fg', note: 'foreground text colour. Where the component declares its OWN `color` (accent: @button/@badge/charts), Human `color` means that own prop and the universal fg is spelled `textColor` there' },
  { id: 'text.fontSize', canonical: ['fs'], human: 'fontSize', compact: 'fs' },
  { id: 'text.fontWeight', canonical: ['weight'], human: 'fontWeight', compact: 'weight' },
  { id: 'text.textAlign', canonical: ['ta'], human: 'textAlign', compact: 'ta' },
  { id: 'surface.radius', canonical: ['rounded'], human: 'rounded', compact: 'rounded', note: 'kept: token scale (none|sm|md|lg|full|px), NOT CSS border-radius px' },
];

/** The tokenizer study (docs/phase-2.7.4.2/data/tokenizer-candidates.json) decides which compact names are KEPT in the frozen `lean` profile: a short name is kept only if it saves ≥1 token
 *  in at least one EXACT tokenizer and is never worse in another (rule fixed before any model call). Everything else keeps the descriptive name. */
export const COMPACT_FROZEN = new Set<string>(['space.marginTop', 'space.marginRight', 'space.marginBottom', 'space.marginLeft', 'space.paddingTop', 'space.paddingRight', 'space.paddingBottom', 'space.paddingLeft', 'surface.borderWidth', 'surface.borderColor', 'text.fontSize', 'text.fontWeight', 'text.textAlign']);

/** SHARED value vocabulary (identical in every profile). Production keeps the legacy spelling on the left; profiles use the right one. */
export const VALUE_MAP: Record<string, Record<string, string>> = {
  justify: { between: 'space-between', around: 'space-around', evenly: 'space-evenly' },
};

export const COMPONENT_NAME = (s: CompSym, p: ProfileName) => (p === 'compact' ? s.compact : p === 'quoted' ? s.canonical : s.human);
export const PROP_NAME = (s: Sym, p: ProfileName, ownColor = false): string => {
  if (s.id === 'text.color' && ownColor && p !== 'compact') return 'textColor';           // context rule: own `color` wins the plain name
  return p === 'human' ? s.human : p === 'compact' ? s.compact : COMPACT_FROZEN.has(s.id) ? s.compact : s.human;
};
