# Comparação visual: Tailwind × shadcn/ui × NextMD

A mesma folha de componentes em três tecnologias, renderizada no mesmo Chromium, 900 px de largura, claro e escuro.

* `shadcn`: strings de classe **copiadas** dos fontes reais de `shadcn-ui/ui` (`apps/v4/registry/new-york-v4/ui/*.tsx`, branch main, commit 28ec0d7 em 2026-12) + variáveis do tema zinc (`registry/themes.ts`). Sem Radix: é HTML estático com os mesmos `data-state`/classes (comportamento não é comparado, só a aparência).
* `tailwind`: utilitários Tailwind v4 (build de navegador) escritos por mim como um desenvolvedor típico escreveria, paleta zinc, sem tokens. **É uma amostra de autoria minha, não uma referência oficial.**
* `nextmd`: `sheet.mdx2` pelo runtime isolado real.

Fonte tipográfica: nenhuma das três carrega Geist/Inter (cai na fonte do sistema), então a tipografia é comparável entre elas, mas não é a do site do shadcn.
Reproduzir: `npx tsx benchmarks/visual-compare/build.ts && npx tsx benchmarks/visual-compare/capture.ts`.
