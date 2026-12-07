# Fase 2.7.6.8 — Atritos medidos com o Gemini 4 Neon (B06, B07, B09) e requisito `navigation` do B07

## 1. Resumo
- **Evidência offline (`benchmarks/ai-harness/results/run-1796674613604.json`):** 6 células (B06/B07/B09 × 2, Neon medium, protocolo 2, 14 chamadas); originalmente 0/6 1ª rodada e 4/6 final.
- **Mudança de linguagem aprovada (L):** `px` e `py` (padding horizontal/vertical, `self`, escala 0–24 × 4 px, sem `"auto"`) adicionados em `packages/core/src/style.ts`, eliminando o atrito de B06#0 e B06#1.
- **Diagnósticos e docs (D + R):** hint de `bind-not-state` corrigido para não dar conselho falso a parâmetros `: binding` (contradição real com o validador registrada como proposta); `font` de família única documentado em `modules/themes.md`; hints acionáveis em `unknown-style` (`@style(sidebar)` e sombreamento por parâmetro) e em `unknown-style-prop` (`sm.bb`/`sm.br` dentro de `@style`).
- **Calibração B07 (C):** `navigation` em `benchmarks/ai-harness/requirements.ts` aceita navegação lateral por ≥ 3 botões/navitems que trocam o mesmo estado de seção entre ≥ 3 literais distintos.
- **Reavaliação offline do Neon:** 1ª rodada sobe de **0/6 → 3/6** (`B06#0`, `B06#1`, `B07#0`); sucesso final (parando na 1ª rodada limpa verificada) sobe de **4/6 → 6/6**.
- **Verificação:** `typecheck` PASS; `vitest` **134/134** arquivos, **2215/2215** testes; `core.txt` = **3794** tokens o200k (+0); `check:bundle` verde; 4 cenários do piloto e 50 gerações 2.7.3 inalterados; `prompt-gemini.md` intocado.

## 2. Por tarefa (A–F)
- **Tarefa A — `px`/`py` (L + D + R):**
  - *Antes:* B06#0 L49 e B06#1 L42 (`@box(..., px=6, py=4)`) → `warning:unknown-prop: @box has no property "px" — Did you mean "pt"?` (sugestão falsa). `grep` confirmou ausência prévia de `px`/`py` como props de estilo.
  - *Mudança:* `packages/core/src/style.ts:199-200` (`px` → `paddingLeft/Right`, `py` → `paddingTop/Bottom`, `space(v, 0, 24, c)`, `target: 'self'`, sem `"auto"`, mesma precedência por ordem de declaração/camada de `pad × pt/pr/pb/pl` e `m × mx/my`); `docs/decisions.md:277-280`; `docs/spec.md:212`; `docs/ai/src/core-head.txt:19` → `docs/ai/v2/{core,complete}.txt`, `docs/components.md`, `docs/phase-2.7.5/generated/*`.
  - *Verdade/teste:* `px=6` equivale exatamente a `pl=6, pr=6`; `py=4` a `pt=4, pb=4`; `"auto"` rejeitado. Coberto em `tests/ai-neon-calibration.test.ts` (bloco Task A + B06#0/#1 limpos) e `tests/style/support-matrix.test.ts`.
- **Tarefa B — `bind` em parâmetro de componente (bug do validador corrigido na 2.7.6.8.1):**
  - *Antes (evidência real):* B09#0 L312/354 (`@component KitShowcase(..., email: binding)` + `@input(..., bind=email)`) e B09#1 L397/441 (`@component SpecimenBoard(..., emailVal: binding)` + `@input(..., bind=emailVal)`), ambos chamados corretamente com `@state` (`email=lightEmail` / `emailVal=lightEmail`). O runtime (`resolve.ts:815,898`) já lia e gravava corretamente (tanto `bind=v` quanto `bind=v.email`), mas `packages/runtime/src/validate.ts:386` esquecia `refKinds.get(root.name) !== 'binding'` e rejeitava com `error:bind-not-state`.
  - *Mudança (2.7.6.8.1, aprovada):* `packages/runtime/src/validate.ts:386-387` aceita `bind=` quando `refKinds.get(root.name) === 'binding'` (incluindo caminhos como `bind=v.email`, sem relaxar parâmetro comum nem variável de `@for`, e evitando falso `bind-type` por sombreamento); restaurados o hint original verdadeiro em `validate.ts:386` e o texto original de `docs/ai/src/modules/composition.md:1` → `docs/ai/v2/modules/composition.txt`.
  - *Verdade/teste:* `bind=v` e `bind=v.email` com `v: binding` validam limpos e atualizam o `@state` do chamador; parâmetro comum e variável de `@for` seguem `error:bind-not-state`; B09#0/#1 `outputs[0]` deixam de emitir `bind-not-state`. Coberto em `tests/ai-neon-calibration.test.ts` (Task B).
- **Tarefa C — `font` com vírgulas no `@theme` (R):**
  - *Antes:* B09#0 L7/144 e B09#1 L7/182 (`font: "Georgia, serif"`). `modules/themes.md` (auto-carregado em B09) não dizia que `font` aceita uma única família sem vírgulas/aspas.
  - *Mudança:* `docs/ai/src/modules/themes.md:1,7` → `docs/ai/v2/modules/themes.txt` explicita `font` de família única e adiciona `font: Georgia` ao exemplo cercado.
  - *Verdade/teste:* exemplo compila com zero diagnósticos em `tests/ai-reference.test.ts` e `tests/ai-neon-calibration.test.ts` (Task C).
- **Tarefa D — Nome de `@style` inexistente (D):**
  - *Antes:* B07#1 L10/124 (`@style(sidebar)` + `style=sidebar`: `defineStyle` em `resolve.ts:703` guarda nomes de componentes nativos em `t.components`, não em `t.styles`); B09#1 L382/386 (`@component AtelierCard(eyebrow, ...)` + `@text(eyebrow, style=eyebrow)`: o parâmetro `"MONOGRAPH CARD"` sombreou o estilo `eyebrow`).
  - *Mudança:* `packages/runtime/src/resolve.ts:628` detecta `t.components[nm]` (explica que `@style(sidebar)` estiliza `@sidebar` automaticamente e sugere renomear) e, quando não há `nearest`, lista estilos declarados e orienta `quote style="..."` em caso de sombreamento.
  - *Verdade/teste:* ambos os diagnósticos refletem exatamente `resolve.ts:624-629,703`; testado em `tests/ai-neon-calibration.test.ts` (Task D).
- **Tarefa E — `sm.bb` / `sm.br` (investigação + D):**
  - *Antes (contradição com hipótese inicial):* `sm.bb`/`sm.br` **já funcionam** como argumentos de componente (`@box(sm.br=0, sm.bb=1)` → 0 diagnósticos). Em B07#0 `outputs[2]` L13-14, o modelo escreveu `sm.br: 0` e `sm.bb: 1` **dentro do bloco `@style(sidebarSurface)`**, onde prefixos de breakpoint não existem em `cascade`.
  - *Mudança:* sem mudar parser/folhas de estilo (não é flag trivial), `packages/core/src/style.ts:348-357` adiciona `bpHint` em `unknown-style-prop` orientando mover `sm.br`/`sm.bb` para o componente ou usar sem prefixo no `@style`. Testado em `tests/ai-neon-calibration.test.ts` (Task E).
- **Tarefa F — Requisito `navigation` do B07 (C):**
  - *Antes:* `c.count('navigation', 'sidebar', 'tabs') >= 1` rejeitava os dois B07 do Neon apesar de `navigation-switches` passar. O manifesto (`B07/manifest.json`) pede `"side navigation"`, `"sections"` e `"content shows the selected section"`, sem exigir componente específico.
  - *Mudança:* `benchmarks/ai-harness/requirements.ts:61-72,115` adiciona `buttonSectionNav(c)` (aceita também ≥ 3 `@button`/`@navitem`/componentes de nav atribuindo a mesma variável de estado a ≥ 3 literais distintos).
  - *Auditoria B06/B09 (leitura):* em B06, Neon atingiu 9/9 já na rodada 1; em B09, ambas as amostras passaram 9/9 na rodada 2 (na rodada 1 faltou `@card` por terem usado `@box`, justo frente ao manifesto `"a card"`). Testado em `tests/ai-neon-calibration.test.ts` (Task F: ref 11/11, Neon B07#0/#1 aprovam, botões inertes e ausência de nav falham).

## 3. Antes × depois nas 6 células do Neon (`run-1796674613604.json`, offline; arquivo intocado)
| Célula | 1ª rodada (antes → depois) | Final / rodada de sucesso (antes → depois) | Observação |
|---|---|---|---|
| B06#0 | `failed-validation` (`px`,`py`) → **`verified-success`** | `verified-success` (R2) → **`verified-success` (R1)** | 0 diags, 9/9 reqs na R1 |
| B06#1 | `failed-validation` (`px`,`py`) → **`verified-success`** | `verified-success` (R2) → **`verified-success` (R1)** | 0 diags, 9/9 reqs na R1 |
| B07#0 | `failed-requirements` (`navigation`) → **`verified-success`** | `failed-validation` (R3) → **`verified-success` (R1)** | R3 (`outputs[2]`) passa `navigation`, resta `sm.br/bb` com hint |
| B07#1 | `failed-validation` (`style=sidebar`+`nav`) → `failed-validation` (`unmet=[]`, hint) | `failed-requirements` (R3) → **`verified-success` (R2/R3)** | R2 e R3 limpos e 11/11 |
| B09#0 | `failed-validation` (`bind`+`font`+`card`) → `failed-validation` (sem `bind`, resta `font`+`card`) | `verified-success` (R2) → `verified-success` (R2) | `bind-not-state` eliminado; `themes` ensina `font` |
| B09#1 | `failed-validation` (`bind`+`font`+`style`+`ghost`+`card`) → `failed-validation` (sem `bind`, hints novos) | `verified-success` (R2) → `verified-success` (R2) | `bind-not-state` eliminado; `unknown-style` com hint |

## 4. Tokens do core e delta de bundle
- **`docs/ai/v2/core.txt` (o200k):** antes **3794** → depois **3794** (+0; limite 4000; margem 206).
- **Bundle (`npx tsx scripts/check-bundle.ts`, sem elevar limites):** `host` 249.7 → **250.0 KiB gz** (+0.3, lim. 260), `guest` 175.1 → **175.1 KiB gz** (+0.0, lim. 195), `worker` 87.4 → **87.7 KiB gz** (+0.3, lim. 100), `aggregate untrusted` 268.6 → **269.0 KiB gz** (lim. 312), `aggregate trusted` 257.9 → **258.2 KiB gz** (lim. 270). Tudo **ok**.

## 5. Verificação
- `npm run typecheck`: PASS (`packages/renderer-react` não alterado → `test:browsers` dispensado).
- `npx vitest run`: antes **133 arquivos / 2199 testes** → depois **134 arquivos / 2215 testes** (todos os 2215 verdes; +12 em `tests/ai-neon-calibration.test.ts`, +4 em `tests/style/support-matrix.test.ts`; registrado 1 erro conhecido de RPC `[vitest-worker]: Timeout calling "onTaskUpdate"` durante `tests/universal-props-audit.test.tsx`, 95,1 s).
- **Classificação inalterada:** `tests/ai-pilot-calibration.test.ts` (46/46), `tests/ai-calibration-full.test.ts` (46/46), `tests/ai-protocol.test.ts` (18/18, 50 gerações 2.7.3), `tests/ai-requirements.test.ts` (20/20, `{docs: 50, clean: 20, all: 18, silent: 13}`) e `tests/ai-neon-calibration.test.ts` (ambos os pilotos do Sonnet = 16 células) idênticos.
- **Expectativas atualizadas (2):** `tests/style/support-matrix.test.ts` (+`px`/`py` em `SAMPLES`); `tests/registry-audit.test.ts:16` (`UNIVERSAL_PROPS.length` 82 → 84).

## 6. Propostas (implementada na 2.7.6.8.1 e não implementadas)
- **Bug em `validate.ts:386` (aceitar `: binding` em `bind=` nativo) — IMPLEMENTADA na 2.7.6.8.1:** `refKinds.get(root.name) !== 'binding'` corrigido com proteção em `bind-type`; elimina `bind-not-state` na 1ª rodada de B09#0 e B09#1.
- **Breakpoints (`sm.`/`md.`/`lg.`) dentro de `@style(...)` (não implementada):** exigiria cascade sensível à largura da superfície em `style.ts` + `resolve.ts` (custo médio de código/bundle e risco de regressão de cache); o hint atual cobre o caso redirecionando para argumentos de componente.

## 7. Próximo passo
Repetir o piloto no Gemini 4 Neon (B06, B07, B09) **somente quando o dono autorizar**; nenhuma chamada externa foi feita nesta fase.
