import type { Diagnostic, DocSheet, Registry, ThemeDef } from '@nextmd/core';
import { emptyThemeDef, mergeThemes } from '@nextmd/core';
import { parse } from '@nextmd/parser';
import { createRuntime } from './runtime';

export interface ThemeFile { /** the unnamed base of the file, as one theme */ base: ThemeDef; /** every named `@theme(name)` of the file */ themes: Record<string, ThemeDef>; diagnostics: Diagnostic[]; ok: boolean }
const ALLOWED = new Set(['theme', 'style', 'variant']);
const MAX_THEME_BYTES = 200_000;

/**
 * Reads a theme file (`.nmdtheme`, the same language as a document restricted to `@theme` / `@style` / `@variant`). A theme file carries data only:
 * no `@state`, no components, no content, no actions, no reactive expressions. Being loaded does not change its trust classification.
 */
export function parseThemeFile(source: string, registry: Registry): ThemeFile {
  const out: ThemeFile = { base: emptyThemeDef(), themes: {}, diagnostics: [], ok: false };
  if (source.length > MAX_THEME_BYTES) { out.diagnostics.push({ severity: 'error', code: 'theme-too-large', message: `theme file exceeds ${MAX_THEME_BYTES} characters`, span: { start: { line: 1, col: 1 }, end: { line: 1, col: 1 } }, phase: 'semantic' }); return out; }
  const { document, diagnostics } = parse(source);
  out.diagnostics.push(...diagnostics);
  let bad = false;
  for (const n of document.children) {
    if (n.type === 'Element' && ALLOWED.has(n.name)) continue;
    if (n.type === 'Markdown' && !n.raw.trim()) continue;
    bad = true;
    out.diagnostics.push({ severity: 'error', code: 'theme-file-content', message: 'a theme file may only contain @theme, @style and @variant declarations', span: n.span, phase: 'semantic' });
  }
  if (bad || diagnostics.some((d) => d.severity === 'error')) return out;
  const rt = createRuntime(document, registry, { styling: { allowReactiveStyles: false } });
  const r = rt.render();
  rt.destroy();
  out.diagnostics.push(...r.diagnostics.filter((d) => d.severity !== 'info' || d.code.startsWith('reactive') || d.code.includes('style')));
  const sheet: DocSheet = r.sheet;
  out.base = { ...sheet.base, tokens: mergeThemes(sheet.base.tokens, r.theme) };
  out.themes = sheet.themes;
  out.ok = !out.diagnostics.some((d) => d.severity === 'error');
  return out;
}
