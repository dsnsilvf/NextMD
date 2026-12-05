import { createContext, useContext } from 'react';
/** Built-in UI strings (2.7.2). English is the default; the HOST picks a locale and may override any key. Author content is never translated. */
export const EN = { open: 'Open', close: 'Close', previous: 'Previous', next: 'Next', back: 'Back', continue: 'Continue', remove: 'Remove', loading: 'Loading', noResults: 'No results', navigation: 'Navigation', minimum: 'Minimum', maximum: 'Maximum', rating: 'Rating', pagination: 'Pagination', scrollArea: 'Scrollable area', breadcrumb: 'Breadcrumb', moreActions: 'More actions', slide: 'Slide', numberLocale: 'en-US', noData: 'No data', decrease: 'Decrease', increase: 'Increase', ratingOf: 'of', imageFailed: 'Image failed to load', imageUnavailable: 'Image unavailable' } as const;
export type Messages = { -readonly [K in keyof typeof EN]: string };
export const LOCALES: Record<string, Messages> = {
  en: EN,
  'pt-BR': { open: 'Abrir', close: 'Fechar', previous: 'Anterior', next: 'Próximo', back: 'Voltar', continue: 'Avançar', remove: 'Remover', loading: 'Carregando', noResults: 'Nenhum resultado', navigation: 'Navegação', minimum: 'Mínimo', maximum: 'Máximo', rating: 'Avaliação', pagination: 'Paginação', scrollArea: 'Área rolável', breadcrumb: 'Caminho', moreActions: 'Mais ações', slide: 'Slide', numberLocale: 'pt-BR', noData: 'Sem dados', decrease: 'Diminuir', increase: 'Aumentar', ratingOf: 'de', imageFailed: 'Falha ao carregar imagem', imageUnavailable: 'Imagem indisponível' },
};
/** Resolve locale (exact, then language prefix, then English) and merge host overrides (only known keys, strings, ≤120 chars). */
export function resolveMessages(locale?: string, overrides?: Record<string, unknown>): Messages {
  const base = (locale && (LOCALES[locale] ?? LOCALES[locale.split('-')[0]!] ?? Object.entries(LOCALES).find(([k]) => k.split('-')[0] === locale.split('-')[0])?.[1])) || EN;
  const out: Messages = { ...base };
  if (overrides) for (const k of Object.keys(EN) as (keyof Messages)[]) { const v = overrides[k]; if (typeof v === 'string' && v.length <= 120) out[k] = v; }
  return out;
}
export const I18nContext = createContext<Messages>(EN);
export const useT = () => useContext(I18nContext);
