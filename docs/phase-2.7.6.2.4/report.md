# Fase 2.7.6.2.4 — Confiabilidade de diagnósticos e dicas

Escopo: apenas diagnósticos e dicas. Sem recurso novo de linguagem, parser intocado, sem chamadas a modelos, benchmarks/snapshot históricos intocados, nenhum orçamento aumentado.

## 1. Achados recuperados e reproduzidos
Fonte: relatório 2.7.6.1 (T01–T12, §6.3, cobertura de dicas 62%: `invalid-child` 22, `bad-prop` 40, `bad-style-value` 14, `bind-not-state` 6, `bad-token` 6, `decl-not-top-level` 4, `render-error` 12) + auditoria desta fase. `docs/phase-2.7.6.2.4/repro.mts` roda 39 sondas (somente leitura): `before.json` / `after.json`. Antes: 22 diagnósticos sem dica nas sondas; depois: **0** (teste).

| # | Achado (antes) | Correção (depois) |
|---|---|---|
| 1 | `@polygon("x,y x,y")`: `bad-prop` sem dica (T03, 6 células) | dica com a lista exata a escrever (`[[10, 10], [50, 10], [30, 40]]`) e o aviso de que a forma SVG é de `@path`; posição na string |
| 2 | `@polygon` com números soltos, par curto, objetos `{x,y}` ou < 3 pontos: **descartados em silêncio** | `bad-prop` por estrutura (índice do ponto, quantos foram ignorados, forma aceita); desenho inalterado |
| 3 | `invalid-child` sem dica (22) | dica: pais permitidos; para `@style` dentro de `@style`, “declaração de topo” |
| 4 | `bind-not-state`/`not-state`/`readonly` sem dica (6) | dica: `@state x = ""` ou parâmetro `: binding` (também nas versões de runtime) |
| 5 | `font="Georgia, serif"`, `flex=none`, `@theme font`: sem dica | dicas determinísticas (`font=serif`; flex = row/column/true; família única) |
| 6 | `@state` em bloco sem dica; `@use` local sem dica; `render-error` de componente desconhecido sem dica; `bad-key`, `unknown-variant`, `unknown-theme` sem dica | dicas adicionadas (variantes nativas entram nas sugestões) |
| 7 | `@text(bold=true)` → “Did you mean "bl"?” (borda esquerda); `colour` → `fblur` | hábito conhecido vence acidente de distância: `"weight"`, `"fg"`, `bgcolor→bg`; sugestão de ≤2 letras não é dada para palavra longa |
| 8 | `@canvas(…, w="full")` (§6.3): erro citava `width` embora o autor escreveu `w`, sem dica | `"w" (alias of "width") expects a number` + dica (“canvas tem tamanho numérico fixo”); `duplicate-prop` nomeia o alias; posição em `"full"` |
| 9 | `unknown-variant`/`unknown-theme` apontavam para `1:1` ou para o nome do componente | posição no argumento (`primry`, `"nope"`); `unknown-theme` sugere o nome mais próximo |
| 10 | `lenght("a")`: **dois** erros (`undefined-variable` enganoso + `unknown-function`) | um só: `unknown-function` com “Did you mean "len"?” (também no runtime) |
| 11 | `unknown-method`: dois diagnósticos, o do runtime sem dica | `dedupeDiagnostics` mantém o que traz a correção |
| 12 | Sugestões fora de contexto: `@circl` em fluxo sugeria `@circle`; `@bagde` em canvas sugeria `@badge` | candidatos filtrados pelo contexto (formas só em `@canvas`) no validador e no runtime |
| 13 | `@circle` fora de `@canvas`: limpo, mas **não desenha**; componente de fluxo dentro de `@canvas`: diagnóstico só como texto interno | `outside-canvas` e `not-drawable-in-canvas` (avisos; componentes de usuário não são afetados) |
| 14 | `@text(cuont)` com `@state count`: imprime “cuont” em silêncio | `bare-word-text` (aviso) só para quase-erro de state; palavras distantes e texto entre aspas não avisam |

## 2. Declarações sem contexto (tarefa 3)
- `@variant(button.danger) { … }` isolado **tem comportamento**: define uma variante do documento (`sheet.variants['button.danger']`; `variant=danger` a usa) — permanece limpo.
- `@hover { … }` isolado **não tem efeito** (a folha de estilo fica idêntica) — antes silencioso no topo e com mensagem errada dentro de `@box` (“só conta no topo”). Agora `style-misplaced` (info, severidade preservada): “bloco de estado: só vale dentro de `@style`/`@variant`/`@theme`” + dica do aninhamento correto.

## 3. Entrega de diagnósticos informativos (tarefa 5)
| Interface | Resultado |
|---|---|
| Host (`instance.diagnostics`) | entrega `info` com código, dica e intervalo exatos — **sem defeito** |
| CLI texto, `--agent`, `--json` | entregam `info` (com dica e `range`), `ok:true`, `counts.info` — **sem defeito** |
| SDK isolado (worker → guest → pai) | **defeito confirmado**: `onDiagnostics` recebia só `{severity, message}` (sem código/dica/posição) e o corte em 100 itens seguia a ordem do documento (muitos `info` podiam expulsar erros). Corrigido: itens trazem `code`, `hint`, `line/col` (validados e limitados no protocolo; formato anterior continua válido) e são ordenados erro → aviso → info antes do corte |
Severidade não foi alterada.

## 4. Testes
`tests/diagnostic-reliability.test.ts` (35): polígono (5 estruturas + válidos limpos), dicas por código (15), posições, sugestões válidas por contexto, expressões, bare-word, declarações sem contexto, canvas, CLI/host/protocolo isolado, e “nenhuma sonda sem dica”. `tests/ai-reference-snippets.ts`: 2 trechos de forma passaram a CTX (`@icon`/`@polygon` dentro de `@canvas`) — o diagnóstico novo apontou corretamente que eram válidos só nesse contexto; nenhuma expectativa enfraquecida.
`npx vitest run`: **112 arquivos, 1584 testes** passando; `tsc --noEmit` limpo.

## 5. Tamanhos e compatibilidade
Core: **3 570** tokens o200k (≤ 4 000, inalterado). Catálogo: 10 772 B (< 11 000, inalterado). Bundle (limites inalterados): host 248,3/260 KiB; worker **98,5/100** KiB (era 95,2; margem apertada); guest 178,6/195; agregado não confiável 292,0/312; confiável 256,5/270 — todos ok. Docs geradas sem mudança (diagnósticos não aparecem nelas); `docs/spec.md` ganhou o parágrafo dos novos códigos.
Compatibilidade: nenhum documento que compilava passa a ter **erro**; documentos antes limpos podem receber **avisos** novos apenas nos casos de no-op silencioso (polígono malformado, forma fora de canvas, componente de fluxo em canvas, palavra solta quase-state); comportamento de renderização inalterado. Mudança de wording: `type-mismatch` de alias, `style-misplaced` de blocos de estado, `bad-prop` do polígono.

## 6. Pendências
Nenhum bloqueio no escopo. Observações: o worker está a 1,5 KiB do limite; `style-misplaced` segue `info` (visível na CLI/host, mas clientes que só exibem avisos não o mostram — decisão de severidade fora do escopo); aceitar `@polygon` com string é decisão de linguagem (não feita). Fase 2.7.6.2.5 não iniciada.
