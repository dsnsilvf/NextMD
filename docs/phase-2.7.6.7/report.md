# Fase 2.7.6.7 — Calibração dos cenários restantes do benchmark (offline)

## 1. Resumo
- **Objetivo cumprido (100% offline):** os 10 cenários (`B01`–`B10`) agora possuem referência verificada em `verified-success` na rodada 1 do protocolo 2, com zero diagnósticos e cobertura mapeada ao manifesto.
- **Referências calibradas novas (sem alterar `benchmarks/expressiveness/implementations/**`):** `benchmarks/ai-harness/calibration/{B06,B07,B09}.mdx2`.
- **Correções em `benchmarks/ai-harness/requirements.ts`:** falso positivo corrigido em `disabledCtl` (`disabled:opacity-50` não casa mais) e `B06.sold-out` (ignora setas `‹`/`›` da paginação); `B09.button-variants` passa a contar `variant` omitido como `"primary"`; `Act.html()` habilita checagens funcionais `grid-reflows` em `B03`, `B04` e `B06`.
- **Cobertura funcional expandida:** `B03` (64% → 73%), `B04` (63% → 75%), `B06` (73% → 82%); `B01` mantido honestamente fraco (33%, `interactive: 0`).
- **4 cenários do piloto (`B02`, `B05`, `B08`, `B10`) e protocolo v1 intactos:** `tests/ai-pilot-calibration.test.ts` (46/46) e contagens das 50 gerações (`docs: 50, clean: 20, all: 18, silent: 13`) idênticos.
- **Verificação:** `typecheck` PASS; `vitest` **132/132** arquivos, **2197/2197** testes; `core.txt` = **3794** tokens o200k (≤ 4000); `docs/phase-2.7.6.7/prompt-gemini.md` intocado; nenhum arquivo não rastreado.

## 2. Diagnóstico e correções por cenário e requisito
| Cenário | Requisito | Classe | Evidência (frase do manifesto) | Correção | Arquivo:linha |
|---|---|---|---|---|---|
| B07 | `reusable` | (b) | `requirements: "reusable components"` — ref histórica sem `@component`/`@for` | Nova ref com `@component SettingSection` (3 usos) | `calibration/B07.mdx2:22-63` |
| B07 | `navigation-switches` | (b) | `design.layout: "content shows the selected section"` — ref ignorava `section` | Nova ref alterna conteúdo via `@if section == ...` | `calibration/B07.mdx2:42-63` |
| B09 | `button-variants` | (b)+(a) | `design.layout: "buttons (solid/ghost/danger...)"` — ref sem `danger`; predicado ignorava default `primary` | Default `primary` no predicado + nova ref com 3 variantes | `requirements.ts:124`, `calibration/B09.mdx2:94-98` |
| B09 | `input-error`, `badge`, `custom-component` | (b) | `design.layout: "a card, an input with error, a badge"` + `requirements: "custom components"` | Nova ref com `@component SpecimenCard`, `@badge` e `@input(..., error=...)` | `calibration/B09.mdx2:75-100` |
| B06 | `"Page"` (`requiredText`) | (b) | `requiredText: [..., "Page"]` — `@pagination` nunca emite `"Page"` (ver seção 3) | Nova ref exibe `@caption("Page " + page + " of 6")`; removido `page-label` de `UNVERIFIABLE` | `calibration/B06.mdx2:62`, `requirements.ts:181` |
| B06 | `sold-out` | (c)+(b) | `design.layout: "one product sold out (disabled button + badge)"` — ref histórica sem botão disabled (passava por `disabled:opacity-50` + `‹`) | `disabledCtl` exige atributo HTML `disabled`; `sold-out` ignora `‹`/`›`; nova ref inclui botão disabled | `requirements.ts:59,95`, `calibration/B06.mdx2:53` |
| B06 | `grid-reflows` (novo F) | (c) | `design.layout: "product grid 4/3/2/1 columns by width"` | Checagem funcional via `Act.width/html()` (4→3→2→1); remove `grid-4-3-2-1` de `UNVERIFIABLE` | `requirements.ts:20,52,60,159,181` |
| B03 | `grid-reflows` (novo F) | (c) | `responsive: "metric grid 4/2/1 columns at >=1100 / >=600 / <600"` | Checagem funcional 4→2→1 via `Act.width/html()`; remove `grid-4-2-1` de `UNVERIFIABLE` | `requirements.ts:149-151,178` |
| B04 | `grid-reflows` (novo F) | (c) | `design.layout: "desktop 3 columns, tablet 2/1, mobile 1 column"` | Checagem funcional 3→2/1→1 via `Act.width/html()`; remove `columns-3-2-1` de `UNVERIFIABLE` | `requirements.ts:152-154,179` |
| B01 | `icon` (sem mudança) | — | `minSvgs: 1`, `interactive: 0` (sem comportamento interativo no manifesto) | Sem requisitos inventados; sucesso fraco documentado (1 S, 0 F, 2 U) | `requirements.ts:64` |

## 3. B06 — Causa-raiz da checagem de `"Page"` e solução
- **Causa-raiz:** ao contrário da nota desatualizada em `run.ts:28` / `UNVERIFIABLE.B06`, desde a 2.7.2 `packages/renderer-react/src/i18n.ts:3,16` usa inglês por padrão (`EN.pagination = 'Pagination'`). O componente `Pagination` (`packages/renderer-react/src/extra.tsx:117-121`) renderiza `aria-label="Pagination"`, `aria-current="page"` (minúsculo) e botões numéricos `1..6`, **nunca** emitindo o texto `"Page"` em nenhum idioma. A referência histórica `B06/main.mdx2` só chamava `@pagination(...)` sem legenda visível (e também omitia filtro de preço e botão desabilitado no item esgotado).
- **Solução sem enfraquecer `requiredText`:** `"Page"` permanece obrigatório no texto estático (não é conteúdo oculto, logo não entra em `HIDDEN_TEXT`); `calibration/B06.mdx2` adiciona `@caption("Page " + page + " of 6")` junto a `@pagination(...)`, além de `@slider` de preço e `@button("Unavailable", disabled=true)`. O item obsoleto `page-label` saiu de `UNVERIFIABLE.B06` (substituído por `price-filter`, honestamente não verificável por variar de controle).

## 4. Tabela de cobertura B01–B10 (2.7.6.4 × 2.7.6.7)
(S = estrutural, F = funcional, U = não verificável; cobertura = (S+F) ÷ (S+F+U))
| Cenário | Antes (S/F/U) | Cob. antes | Depois (S/F/U) | Cob. depois | Ref. calibrada atende |
|---|---:|---:|---:|---:|---|
| B01 Cartão financeiro | 1 / 0 / 2 | 33% | 1 / 0 / 2 | 33% | 1/1 (`implementations/.../B01`) |
| B02 Autenticação *(piloto)* | 4 / 2 / 2 | 75% | 4 / 2 / 2 | 75% | 6/6 *(inalterado)* |
| B03 Dashboard | 7 / 0 / 4 | 64% | **7 / 1 / 3** | **73%** | 8/8 (`implementations/.../B03`) |
| B04 Landing | 5 / 0 / 3 | 63% | **5 / 1 / 2** | **75%** | 6/6 (`implementations/.../B04`) |
| B05 Mensageria *(piloto)* | 4 / 1 / 2 | 71% | 4 / 1 / 2 | 71% | 5/5 *(inalterado)* |
| B06 E-commerce | 6 / 2 / 3 | 73% | **6 / 3 / 2** | **82%** | 9/9 (`calibration/B06.mdx2`) |
| B07 Configurações | 9 / 2 / 3 | 79% | 9 / 2 / 3 | 79% | **11/11** (`calibration/B07.mdx2`; antes 9/11) |
| B08 Geometria *(piloto)* | 7 / 0 / 3 | 70% | 7 / 0 / 3 | 70% | 7/7 *(inalterado)* |
| B09 Identidade | 9 / 0 / 2 | 82% | 9 / 0 / 2 | 82% | **9/9** (`calibration/B09.mdx2`; antes 5/9) |
| B10 Aplicação *(piloto)* | 7 / 2 / 3 | 75% | 7 / 2 / 3 | 75% | 9/9 *(inalterado)* |

## 5. Referências novas (`benchmarks/ai-harness/calibration/`)
- `calibration/B06.mdx2`: histórica não renderizava `"Page"`, não tinha botão `disabled` no item esgotado nem filtro de preço.
- `calibration/B07.mdx2`: histórica não tinha `@component`/`@for` e `@main` ignorava `section` ao clicar na sidebar.
- `calibration/B09.mdx2`: histórica omitia botão `danger`, `@input` com `error=`, `@badge` e `@component`.
- `B01`, `B03`, `B04` (e os 4 do piloto): referências históricas já passam em `verified-success` na rodada 1; preservadas intactas.

## 6. Estimativa de custo offline (`docs/phase-2.7.6.7/budget.mts` → `budget.json`) e comandos
Parâmetros: `samples=2`, `repairs=2`, `core.txt + modules=auto`, `--protocol=2` (prompts reais via `runCell` + `fake`).
- **Calibração observada nos dois pilotos reais (`cli-isolated`, Sonnet 5.5, 8 células):** 11 chamadas em ambos (`5/8` 1ª tentativa, `8/8` final); entrada medida **13 242–13 307 tok/chamada** (vs. **7 321** só do prompt API → **≈ 5,7–6,0 mil tok/chamada** extras do prompt-base do CLI); saída medida **2 473–2 516 tok/chamada** (acima do proxy histórico 2.7.3).
| Variante | Células | Chamadas (mín / esp / máx) | Entrada API (esp / máx) | Entrada CLI aprox. (+5,7k/ch.) | Saída proxy (esp / máx / teto 6k) |
|---|---:|---:|---:|---:|---:|
| **(a) 10 cenários (B01–B10)** | 20 | 20 / 42,8 / 60 | 315k / 466k | 559k / 808k | 37k / 54k / 360k *(piloto ~2,5k/ch.: ~107k esp.)* |
| **(b) 6 novos (B01,B03,B04,B06,B07,B09)** | 12 | 12 / 25,5 / 36 | 174k / 261k | 320k / 466k | 21k / 31k / 216k *(piloto ~2,5k/ch.: ~64k esp.)* |

Comandos propostos (**não executados**):
- **Variante (a) — 10 cenários (`cli-isolated`):** `npx tsx benchmarks/ai-harness/run.ts --run --provider=cli-isolated --protocol=2 --repairs=2 --samples=2 --scenarios=B01,B02,B03,B04,B05,B06,B07,B08,B09,B10 --reference=docs/ai/v2/core.txt --modules=auto --max-calls=60 --label=pilot-v2-full10`
- **Variante (a) — 10 cenários (`api`):** trocar `--provider=cli-isolated` por `--provider=api`.
- **Variante (b) — 6 cenários (`cli-isolated`):** `npx tsx benchmarks/ai-harness/run.ts --run --provider=cli-isolated --protocol=2 --repairs=2 --samples=2 --scenarios=B01,B03,B04,B06,B07,B09 --reference=docs/ai/v2/core.txt --modules=auto --max-calls=36 --label=pilot-v2-remaining6`
- **Variante (b) — 6 cenários (`api`):** trocar `--provider=cli-isolated` por `--provider=api`.

## 7. Verificação
- `npm run typecheck`: PASS · `docs/ai/v2/core.txt`: **3794** tokens o200k (≤ 4000).
- `npx vitest run`: antes **131 arquivos / 2152 testes** → depois **132 arquivos / 2197 testes** (todos 2197 verdes; +46 em `tests/ai-calibration-full.test.ts`; registrado 1 erro conhecido de RPC do worker `[vitest-worker]: Timeout calling "onTaskUpdate"` durante `tests/universal-props-audit.test.tsx`, 113,8 s, com todos os testes passando).
- **Invariância e determinismo:** `tests/ai-pilot-calibration.test.ts` (46/46), `tests/ai-protocol.test.ts` (18/18: v1×v2 idênticos nas 50 gerações) e `tests/ai-requirements.test.ts` (20/20: `{docs: 50, clean: 20, all: 18, silent: 13}` idêntico; apenas o pin da ref histórica `B06` foi atualizado para incluir `['sold-out']` após corrigir o falso positivo). `tests/ai-calibration-full.test.ts` comprova determinismo em ordem invertida e mapeamento completo de todos os manifestos `B01`–`B10`.

## 8. Limitações honestas
- **Fidelidade visual e layout de navegador** seguem não verificáveis offline (`visual-fidelity`, `centering`, `sidebar-hidden-below-900`, `sidebar-collapse`, `hover-states`, `composition-quality`, `hit-testing`).
- **Sucesso fraco em `B01`:** apenas 1 requisito verificável (`icon`, cobertura 33%); aprovação mecânica não valida estética nem centralização. `B08` e `B09` têm 0 checagens funcionais por serem vitrines estáticas no manifesto.
- **Risco de manifesto em prosa:** requisitos estruturais/funcionais derivados de prosa (`design.layout`) podem rejeitar implementações criativas válidas ou aprovar implementações que satisfazem a estrutura sem fidelidade visual; a tabela de mapeamento explícita em `tests/ai-calibration-full.test.ts` torna esse limite auditável.

## 9. Próximo passo
Rodar o piloto de 6 cenários (variante b) ou de 10 cenários (variante a) **somente quando o dono autorizar**; nenhuma chamada externa foi feita nesta fase.
