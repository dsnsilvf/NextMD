# Relatório — Fase 2.7.6.9: Calibração comportamental do verificador e atritos de modelos fracos

## 1. Resumo
- **Tarefa A (verificador por comportamento):** calibramos `responsive` (aceita `breakpoint.<nome>` de `@theme`), substituímos a contagem nominal de `@card` por um único helper `cardLike` em `B04.cards` (≥ 6) e `B09.card` (≥ 1), e ampliamos `buttonSectionNav` em `B07.navigation` para componentes que encaminham parâmetro literal.
- **Reavaliação offline (`docs/phase-2.7.6.9/regrade.mts`):** Neon high e Carbon passam de **4/6 → 6/6** FPS estrito (igualando 6/6 sem diagnóstico), Neon medium de **6/12 → 10/12**, Sonnet 5.5 (`agy`) de **4/6 → 5/6** e Neon low de **2/6 → 3/6**; pilotos B02/B05/B08/B10 ficam **100% inalterados** (5/8 × 5/8 nos dois pilotos).
- **Tarefa B (atritos de modelos fracos, D/R):** corrigimos hints verdadeiros e acionáveis para `unknown-token` (`bg` → `"background"`), `invalid-value`/`bad-prop` em `@row(align=baseline)` (`Use items=baseline on @row`) e `undefined-variable` em expressões (`quote literal text ("ghost")`); documentamos `background`/`bg`, citação de `style="..."`, colisão com nome de componente e aspas em expressões em `core-head.txt` e `themes.md`.
- **Auditoria somente leitura:** hints 2.7.6.8 de `unknown-style` (`@style(sidebar)` e `style=kicker` → `"FOLIO"`/`"12"`) e `unknown-prop`/`missing-arg` de `NavItem` já são verdadeiros e acionáveis; nenhuma mudança de linguagem foi introduzida.
- **Orçamento:** `core.txt` foi de **3794 → 3871 tokens o200k** (+77, abaixo de 4000); bundle dentro de todos os limites (`host` +0,3 KiB, `worker` +0,4 KiB, `guest` +0,0 KiB).
- **Verificação:** `typecheck` limpo, `check-bundle` ok, classificação (`firstTryPass`/`cleanPass`/`warnings`) inalterada nos 50 docs da 2.7.3 e nos pilotos do Sonnet, `vitest` 136/136 arquivos (2231/2231 testes).

## 2. Classificação dos requisitos estruturais e mudanças
| Cenário | Comportamental / ok | Nominal mantido (base no manifesto) | Nominal corrigido (com frase do manifesto) |
|---|---|---|---|
| **B01** | `icon` (`<svg>` ≥ 1; `minSvgs=1`) | — | — |
| **B03** | `table-rows` (`<tr>` ≥ 7) | `area-chart`, `metrics`, `sidebar`, `status-chips`, `avatar` (sem falso negativo) | `responsive`: aceita `breakpoint.<nome>` em `@theme` + uso (manifesto: *"metric grid 4/2/1 columns at >=1100 / >=600 / <600"*); `grid-reflows` segue provando o reflow |
| **B04** | `faq` (`?` ≥ 4), `icons` (`<svg>` ≥ 3) | `comparison-table` (*"comparison table"*) | `responsive` (mesmo helper; *"desktop 3 columns, tablet 2/1, mobile 1 column"*); `cards`: `cardLike(c) >= 6` sobre `rnodes` resolvidos (*"3 feature cards"*, *"3 plans"*, não `@card`) |
| **B06** | `sold-out` (`<button disabled>`) | `grid-4321`, `in-stock`, `pagination`, `search`, `badges` (sem falso negativo) | — |
| **B07** | `disabled`, `reusable` | `text-inputs`, `selects`, `checkboxes`, `toggles`, `validation`, `buttons` | `navigation`: `buttonSectionNav` também reconhece `@component` com `click=state = param` chamado com ≥ 3 literais (*"side navigation"*, *"reusable components"*) |
| **B09** | `button-variants`, `disabled`, `light-dark` | `theme`, `styles`, `input-error`, `badge`, `custom-component` | `card`: mesmo `cardLike(c) >= 1` (*"a card"*, não `@card`) |
| **B02/05/08/10** | *(só leitura)* B02 `interactive`/`invalid`/`disabled`/`checkbox`; B05/B08/B10 todos ok | Não editados (pilotos preservados) | — |

**Heurística `cardLike` (`benchmarks/ai-harness/requirements.ts`):** conta nós renderizados `card` ou contêineres genéricos (`box`/`column`/`row`/`container`) com filhos, não minúsculos (`w`/`h` > 80px quando fixos), com superfície (`background`/`border`), padding nos dois eixos e acabamento de cartão (`borderRadius`, `boxShadow` ou borda completa). Negativos de texto corrido, faixas `py` de seção e ícones `40×40` retornam `0`.

## 3. Reavaliação offline (`docs/phase-2.7.6.9/data/regrade.json`)
| Execução | Modelo | Sem diag (1ª r.) | FPS estrito antes | FPS estrito depois | Células alteradas (requisito resolvido) |
|---|---|---:|---:|---:|---|
| `run-1796740551332.json` | Gemini 4 Neon (medium) | 10/12 | 6/12 | **10/12** | B03#0/#1 (`responsive`), B04#0/#1 (`cards`), B09#1 (`card`) |
| `run-1796741391174.json` | Gemini 4 Neon (low) | 3/6 | 2/6 | **3/6** | B03#0 (`responsive`), B09#0 (`card`) |
| `run-1796742217460.json` | Gemini 4 Neon (high) | 6/6 | 4/6 | **6/6** | B03#0 (`responsive`), B04#0 (`cards`) |
| `run-1796743372618.json` | Gemini 4 Carbon (medium) | 6/6 | 4/6 | **6/6** | B03#0 (`responsive`), B04#0 (`cards`) |
| `run-1796743568797.json` | Gemini 4 Hydrogen (medium) | 2/6 | 2/6 | **2/6** | B03#0 (`responsive`; segue falhando `unknown-token "bg"`) |
| `run-1796743659939.json` | Sonnet 5.5 (`agy`, medium) | 5/6 | 4/6 | **5/6** | B03#0 (`responsive`), B07#0 (`navigation`; segue falhando `"ghost"`) |
| `run-1796606618539.json` | Sonnet 5.5 (pilot r1, B02/05/08/10) | 5/8 | 5/8 | **5/8** | — (inalterado) |
| `run-1796668941171.json` | Sonnet 5.5 (pilot r2, B02/05/08/10) | 5/8 | 5/8 | **5/8** | — (inalterado) |
| `run-1796674613604.json` | Gemini 4 Neon (ant. B06/07/09) | 1/6 | 0/6 | **1/6** | B07#0/#1 (`navigation`), B09#0/#1 (`card`) |

## 4. Tarefa B — atritos dos modelos fracos (evidência, causa, camada, verdade e teste)
1. **`Unknown theme token "bg"` (B03: Neon low, Hydrogen, Neon med#0)** — Causa: modelos escrevem `bg: "#0b1020"` em `@theme`; `TOKEN_DEFS` (`packages/core/src/theme.ts:25`) define `background` (`--nmd-bg`), enquanto `bg` é prop de `@style`/componentes. Camada: **D + R**. Texto novo: `Use "background" in @theme ("bg" is for @style blocks and component props)` (`resolve.ts`) + 1 frase em `core-head.txt`/`themes.md`. Verdade: `background` existe em `TOKEN_DEFS` e substitui `bg:` com 0 diagnósticos. Teste: `tests/weak-model-friction.test.ts` (B.1).
2. **`@row` com `align` inválido (B04: Neon low, Hydrogen)** — Causa real nas linhas de `outputs[0]`: `@row(gap=1, align=baseline)` (Neon low L138/160/182) e `@row(gap=2, align=baseline)` (Hydrogen L106/136/163). `align` aceita `start|center|end|stretch`, enquanto a prop universal `items` (`style.ts:206`, `target: 'self'`) aceita `baseline` e `renderer-react/src/components.tsx:149` respeita `sx.self.alignItems`. Camada: **D** (`validate.ts` + `resolve.ts`). Texto novo: `Use items=baseline on @row` (derivado dinamicamente do `registry` + `styleProp`). Verdade: `@row(gap=1, items=baseline)` compila limpo e renderiza `alignItems: "baseline"`. Teste: B.2.
3. **`@style(sidebar)` (B07: Neon low, Neon med#0) e `style="12"`/`"FOLIO"` (B09: Hydrogen)** — Causa real: em B07, `@style(sidebar)` estiliza o componente nativo `@sidebar` (Neon med corrigiu para `sidebarPanel` em 1 reparo); em B09, `@component SpecimenCard(kicker, ...)` usa `@text(kicker, style=kicker)` com `kicker="FOLIO 12"`, lendo o parâmetro (não um número literal) e dividindo em `"FOLIO"` e `"12"`. Camada: **R** (hints 2.7.6.8 em `resolve.ts:628` já são corretos e acionáveis nos três casos). Texto novo: 1 frase em `core-head.txt` e `themes.md` sobre `style="name"` quando há parâmetro/variável homônimo e não usar nome de componente nativo como `style=`. Teste: B.3.
4. **`Undefined variable "ghost"` (B07: Sonnet `agy`, também Neon B09#1 anterior)** — Causa real: `variant=section == target ? primary : ghost` (`primary` passou por `isColorWord`, `ghost` falhou sem hint). Dentro de expressões, palavras puras são variáveis, não literais. Camada: **D + R**. Texto novo: `Inside expressions, quote literal text ("ghost"); bare words are read as variables.` (`validate.ts`, quando `e.type !== 'Identifier'`) + cláusula curta em `core-head.txt`. Verdade: `variant=section == target ? "primary" : "ghost"` compila limpo. Teste: B.4.
5. **`NavItem has no parameter "section"` + `missing-arg act` (B07: Hydrogen, só leitura)** — Causa real: `@NavItem("Profile", "user", section == "Profile", section = "Profile")`; o parser lê `section = "Profile"` como argumento nomeado `section=`, deixando `act` ausente. Veredito: mensagens e hint (`Parameters: label, iconName, active, act`) são verdadeiros e não enganosos (`act=section = "Profile"` compila limpo); **nenhuma alteração feita**. Teste: B.5.

**Antes × depois (1ª rodada nas células fracas):** Neon low B03 (`unknown-token "bg"` agora com hint `"background"`), B04 (`invalid-value` + `bad-prop` agora com `Use items=baseline on @row`), B07 (hint `@style(sidebar)` preservado); Hydrogen B03 (`"background"`), B04 (`items=baseline`), B07 (auditado, inalterado), B09 (hint `quote style="..."` preservado); Sonnet B07 (`undefined-variable "ghost"` agora com hint para citar strings em expressões).

## 5. Tokens do core e delta de bundle
- **`docs/ai/v2/core.txt`:** `3794 → 3871` tokens o200k (+77; limite ≤ 4000, margem de 129 tokens).
- **Bundle (`npx tsx scripts/check-bundle.ts`, sem subir limites):** `host` 250.0 → **250.3** KiB gz (+0.3, lim. 260); `isolated` 6.2 → **6.2** (lim. 17); `guest` 175.1 → **175.1** (+0.0, lim. 195); `worker` 87.6 → **88.0** (+0.4, lim. 100); `untrusted agg.` 268.9 → **269.3** (lim. 312); `trusted agg.` 258.2 → **258.5** (lim. 270); `playground JS` 681.2 → **681.2** (lim. 750); `CSS` 8.9 → **8.9** (lim. 12).

## 6. Verificação
- **`npm run typecheck`:** passou com 0 erros.
- **`npx vitest run`:** antes **134/134 arquivos (2217/2217 testes)** → depois **136/136 arquivos (2231/2231 testes)** (+5 em `tests/ai-verifier-behavior.test.ts`, +9 em `tests/weak-model-friction.test.ts`). Observação: o estouro conhecido de RPC `Error: [vitest-worker]: Timeout calling "onTaskUpdate"` ocorreu durante `tests/universal-props-audit.test.tsx`, com todos os 2231 testes aprovados.
- **Invariância de classificação:** `firstTryPass`, `cleanPass` e `warnings` inalterados nas 50 gerações da 2.7.3 (`docs: 50, clean: 21`) e nos dois pilotos do Sonnet (`tests/ai-pilot-calibration.test.ts` 46/46, `tests/ai-neon-calibration.test.ts` 14/14, `tests/ai-calibration-full.test.ts` 46/46).
- **Expectativa atualizada:** `tests/ai-requirements.test.ts:51` ajustado de `all: 18, silent: 14` → `all: 20, silent: 13` (justificado pela Tarefa A.1: `B05#0` e `B05#1` da 2.7.3 usavam legitimamente `breakpoint.tablet`/`breakpoint.phone` em `@theme`; `clean: 21` inalterado).

## 7. Limitações
- **Amostra pequena (n = 1–2):** a matriz tem 1 amostra por modelo/cenário (2 no Neon medium); taxas servem para detectar padrões repetidos, não significância estatística.
- **Verificador continua heurístico:** `cardLike` mede propriedades resolvidas de superfície/padding/acabamento sem layout real em browser, e `responsive` depende de `grid-reflows` para provar comportamento visual.
- **In-sample tuning:** os mesmos cenários B01/B03/B04/B06/B07/B09 usados para calibrar verificador e hints são os medidos na reavaliação; a eficácia real dos hints/docs de Tarefa B só pode ser medida em novas gerações.

## 8. Propostas não implementadas (custo / risco)
1. **Aceitar `baseline` em `@row(align=...)` (mudança de linguagem):** baixo custo (~2 linhas em `components/src/index.ts` e `renderer-react`), risco baixo de compatibilidade; adiada porque `items=baseline` já existe e o hint resolve sem ampliar a superfície da linguagem.
2. **Aceitar `bg` como alias de `background` em `@theme`:** baixo custo, risco médio de criar dois nomes para o mesmo token; mantido como diagnóstico + doc.
3. **Hint específico para atribuição posicional em chamada de `@component`** (ex.: `section = "Profile"` quando `section` é `@state` e existe parâmetro `action` ausente, sugerindo `act=section = "Profile"`): baixo custo (~6 linhas em `validate.ts`), risco baixo; não aplicada pois B.5 era somente leitura e as mensagens atuais não são enganosas.
4. **Estender `B06.grid-4321` para breakpoints de `@theme`:** baixo custo (~3 linhas em `requirements.ts`), risco baixo; sem evidência de falso negativo até agora.

## 9. Próximo passo
Rodar novamente a matriz de 1ª rodada (e/ou com reparos) **somente quando o dono autorizar**, comparando FPS estrito e taxa de 1ª rodada sem diagnóstico com os resultados gravados nesta fase.
