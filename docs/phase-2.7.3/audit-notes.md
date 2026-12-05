# Fase 2.7.3 — notas da auditoria visual (em andamento)

Capturas reais (runtime isolado, 520×360, claro+escuro): `docs/phase-2.7.3/audit/` (130 componentes, folhas `sheet-<Categoria>-N.png`).
Cobertura inspecionada até agora: **Forms (8) e Controls (8)** — as demais categorias estão capturadas mas **ainda não revisadas**.

## Defeitos observados (Forms/Controls)
| Componente | Achado | Estado |
|---|---|---|
| input/select/textarea | borda ≈1,7:1 (exigido ≥3:1 para limites de componente) | **corrigido** (`--nmd-input` 3,43:1 claro / 3,88:1 escuro; teste agora exige 3:1; placeholder sem `opacity`) |
| slider, rangeslider | controle nativo, polegar desalinhado com o valor, sem estilo próprio | pendente (slider customizado) |
| select | seta nativa, menu do SO | pendente (select customizado) |
| combobox, multiselect | lista de opções ultrapassa a borda direita da superfície; anel de foco duplo | pendente |
| colorpicker | amostra nativa com retângulo interno | pendente |
| switch (desligado) | trilho de baixo contraste | pendente |
| rating (claro) | estrelas marrons (token warn) | a avaliar |

## Mudança de baseline visual intencional
Bordas de campo mais escuras alteram 01-auth, 05-settings, 10-complex-form (3 engines). Imagens anteriores preservadas em `docs/phase-2.7.3/before-border/` (Chromium). Dashboard e demais inalterados.
