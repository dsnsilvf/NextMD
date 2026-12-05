# Fase 2.7.3 — notas da auditoria visual (em andamento)

Capturas reais (runtime isolado, 520×360, claro+escuro): `docs/phase-2.7.3/audit/` (130 componentes, folhas `sheet-<Categoria>-N.png`).
Cobertura inspecionada até agora: **Forms (8) e Controls (8)** — as demais categorias estão capturadas mas **ainda não revisadas**.

## Defeitos observados (Forms/Controls)
| Componente | Achado | Estado |
|---|---|---|
| input/select/textarea | borda ≈1,7:1 (exigido ≥3:1 para limites de componente) | **corrigido** (`--nmd-input` 3,43:1 claro / 3,88:1 escuro; teste agora exige 3:1; placeholder sem `opacity`) |
| slider, rangeslider | controle nativo, polegar desalinhado com o valor, sem estilo próprio | **corrigido**: slider customizado (`role=slider`, ARIA valuemin/max/now, teclado setas/PageUp/PageDown/Home/End, arraste com pointer capture, min/max/step, readonly/disabled; trilho com ≥3:1; foco visível). Evidência: `audit2/Forms__slider_*`, `audit2/Controls__rangeslider_*`; testes em `tests/controls.test.tsx`. Pendente: orientação vertical, medição de prefers-reduced-motion (sem transições no controle) e teste real em 3 engines de arraste |
| select | seta nativa, menu do SO | pendente (select customizado) |
| combobox, multiselect | lista de opções ultrapassa a borda direita da superfície; anel de foco duplo | pendente |
| colorpicker | amostra nativa com retângulo interno | pendente |
| switch (desligado) | trilho de baixo contraste | pendente |
| rating (claro) | estrelas marrons (token warn) | a avaliar |

## Mudança de baseline visual intencional
Bordas de campo mais escuras alteram 01-auth, 05-settings, 10-complex-form (3 engines). Imagens anteriores preservadas em `docs/phase-2.7.3/before-border/` (Chromium). Dashboard e demais inalterados.

## Custo do slider customizado (medido, orçamentos não alterados)
host +0,8 KiB (238,1/240), guest +0,7 KiB (175,4/180), CSS do playground 9,0/9 (compensado removendo classes `accent-[...]` redundantes, comentário e `opacity` do placeholder). Rótulos Mínimo/Máximo agora via i18n (`minimum`/`maximum`).
Nota de ambiente: `npm run ci` retorna 1 por `Timeout calling onTaskUpdate` do Vitest quando a máquina está sob carga externa (um jogo usando ~520% de CPU); os 1019 testes passam. Será reexecutado em máquina ociosa na verificação final.
