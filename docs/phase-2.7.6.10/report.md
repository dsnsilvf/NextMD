# Relatório — Fase 2.7.6.10: Cenários inéditos (held-out) B11–B13

## 1. Pré-registro e isolamento
- Três cenários inéditos foram pré-registrados no **Commit 1** (`13dfe34`) antes de qualquer requisito, referência ou avaliação de modelo:
  - **B11 — Kanban task board (`Flowboard`)** (`benchmarks/expressiveness/scenarios/B11/manifest.json`)
  - **B12 — Three-step booking wizard (`Harbor Stay`)** (`benchmarks/expressiveness/scenarios/B12/manifest.json`)
  - **B13 — Filterable and sortable employee directory (`Ledger`)** (`benchmarks/expressiveness/scenarios/B13/manifest.json`)
- Todos os briefs estão em inglês, no mesmo formato de B01–B10 e **sem citar nomes de componentes NextMD**.
- **Zero alterações** em `packages/`, `docs/ai/`, `benchmarks/ai-harness/results/`, B01–B10, protocolo v1 ou `PROTOCOL.md`.

## 2. Requisitos comportamentais (fonte no manifesto) e não verificáveis
| Cenário | Requisitos verificáveis (`benchmarks/ai-harness/requirements.ts`) e frase do manifesto | Não verificáveis (`UNVERIFIABLE`) |
|---|---|---|
| **B11** (6: 2 est., 4 func.) | `three-columns` (*"three columns: To do, In progress, and Done"*); `six-cards` (`cardLike >= 6`, *"at least 6 initial task cards"*); `add-task` (*"text input and a 'New task' button that adds a new task card to the To do column"*); `move-card` (*"action button on cards ... moves the card to the next column"*); `column-counts` (*"visible task counter for each column that reflects its current card count"*); `empty-column-state` (*"empty-state message shown inside any column that currently has zero tasks"*) | `visual-fidelity` (paleta/espaçamento); `card-labels` (etiqueta semântica distinta do título em cada cartão sem checagem nominal) |
| **B12** (6: 1 est., 5 func.) | `progress-indicator` (*"visible 3-step progress indicator (Step 1 Dates, Step 2 Room, Step 3 Summary)"*); `guests-stepper` (*"guests counter with decrement (-) and increment (+) buttons clamped between 1 and 6"*); `step1-validation` (*"Next does not advance from step 1 when check-in or check-out date is missing or invalid"*); `step2-rooms-and-back` (*"selection of 1 among 3 rooms, each displaying its nightly price"* + *"Back and Next navigation"*); `step3-calculated-total` (*"calculated total (nights x nightly price)"*); `confirm-booking` (*"pressing Confirm displays a confirmation message and disables the Confirm button"*) | `visual-fidelity` (paleta/cartão centralizado); `cross-month-dates` (aritmética exaustiva de calendário/anos bissextos além de 3 vs 5 noites no mesmo mês) |
| **B13** (7: 1 est., 6 func.) | `eight-rows` (*"at least 8 initial employee rows showing name, department, salary, and status (Active or Inactive)"*); `search-filters` (*"search field that filters visible rows by employee name"*); `department-filter` (*"department filter that restricts visible rows to a chosen department (with an All option)"*); `sort-salary` (*"sort-by-salary button that toggles visible row order between ascending and descending salary"*); `dynamic-total` (*"sum of salaries of the currently visible rows (recalculated when filters change)"*); `empty-filter-state` (*"empty-state message displayed when active filters match zero rows"*); `theme-toggle` (*"light/dark theme toggle switch that switches the page appearance"*) | `visual-fidelity` (cores/tipografia claro e escuro); `column-alignment` (alinhamento geométrico tabular sem browser) |

## 3. Referências, alternativas não-nominais e mutações (`tests/ai-heldout-calibration.test.ts`)
| Cenário | Referência (`calibration/heldout/`) | Alternativa válida (estrutura distinta) | 3 Mutações (0 diag., falham exatamente o alvo) |
|---|---|---|---|
| **B11** | 0 diag., **6/6** (`@card`, `@grid`, `@badge`, `"Move ->"`) | 0 diag., **6/6** (`@box` estilizado, `@row`, texto `"To do (n)"`, 4/2/0, `"Advance"`) | (1) ignora texto do input → `['add-task']`; (2) contador fixo `"3"` → `['column-counts']`; (3) sem msg vazia → `['empty-column-state']` |
| **B12** | 0 diag., **6/6** (`@card`, `@input`, botões de quarto, alerta de validação) | 0 diag., **6/6** (`@box`, `@datepicker`, `@select` de quarto, `Next` desabilitado sem datas) | (1) sem teto `6` → `['guests-stepper']`; (2) total fixo `"$420"` → `['step3-calculated-total']`; (3) `Confirm` não desabilita → `['confirm-booking']` |
| **B13** | 0 diag., **7/7** (`@table`, `@select`, `@switch`, dois `@theme`) | 0 diag., **7/7** (zero `@table`: `@grid` linhas, botões de depto, `@toggle`, `bg=` inline) | (1) ordenação fixa `"asc"` → `['sort-salary']`; (2) total soma todos os funcionários → `['dynamic-total']`; (3) `@useTheme("ledgerLight")` fixo → `['theme-toggle']` |

Determinismo comprovado: avaliação em ordem direta e inversa sobre os 15 documentos (3 refs + 3 alternativas + 9 mutações) gera relatórios idênticos byte a byte.

## 4. Decisões com evidência e limitações de linguagem observadas (sem consertar)
1. **Correção pré-modelo no verificador (`B11.column-counts`):** na primeira execução da referência B11 (0 diag., 5/6), `column-counts` falhou porque buscava o botão `"New task"` habilitado *antes* de preencher o campo de texto (e a referência desabilita `"New task"` quando o campo está vazio). O erro era do verificador; a busca do botão foi movida para depois de `inp.set(...)` (citando *"visible task counter ... reflects its current card count"*).
2. **Limitações de linguagem observadas em B12 (não corrigidas em `packages/`):**
   - `@input` aceita apenas `type` em `text | number | email | password` (rejeita `type="date"`); datas exigem `@datepicker` (módulo `forms`) ou `@input` texto `YYYY-MM-DD`.
   - Não existem funções nativas `date.*` para diferença entre datas; o cálculo de noites usa `str.slice` + `number(...)` (aproximado entre meses de comprimentos distintos).
   - Em B11/B13, `list.push` funciona em runtime e consta em `docs/functions.md`, mas não é citado na lista resumida de `docs/ai/v2/modules/expressions.txt`.

## 5. Integração, verificação e custo estimado por modelo
- **Integração:** `benchmarks/ai-harness/modules.json` recebeu `B11` (`layout, reactivity, expressions`), `B12` (`forms, reactivity, expressions`) e `B13` (`forms, reactivity, expressions, themes`), preservando B01–B10; `tests/ai-protocol.test.ts` passou a fazer fallback para `calibration/heldout/` quando o cenário não tem histórico em `implementations/nextmd/`. `manual.ts prompt|check B11|B12|B13` e `run.ts --dry-run` validados offline sem vazamento de referência nem nomes `@...` no `TASK:`.
- **Verificação:** `npm run typecheck` (0 erros); `npm run check:bundle` (todos dentro dos limites, `bundle-budget-check.md` restaurado); `npx vitest run` **136/136 (2231) → 137/137 arquivos (2254/2254 testes, exit 0)** (+23 em `ai-heldout-calibration.test.ts`); B01–B10 inalterados; `git diff --stat main` confirma 0 alterações em `packages/` e `docs/ai/`.
- **Custo estimado (1ª rodada, 0 reparos, 1 amostra, por modelo, tokens o200k):** B11 = `5 768` in / `~1 111` out; B12 = `6 902` in / `~1 780` out; B13 = `7 645` in / `~967` out → **Total por modelo: 20 315 tokens de entrada + ~3 858–7 700 tokens de saída** (1–2× o tamanho das referências, sem contar tokens internos de raciocínio).

## 6. Limitações e regra anti-contaminação
- O verificador foi escrito pelo mesmo time e testa apenas n = 3 cenários (não substitui amostras maiores ou avaliação visual em browser).
- **Regra obrigatória de held-out:** **B11–B13 NÃO devem ser usados para ajustar a linguagem, diagnósticos ou `docs/ai/`**. No momento em que qualquer ajuste futuro for motivado por falhas em B11–B13, eles deixam de ser held-out e passam ao conjunto de calibração — exigindo a criação de novos cenários inéditos pré-registrados para medição sem viés.
