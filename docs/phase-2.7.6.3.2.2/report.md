# Fase 2.7.6.3.2.2 — Verificação de compatibilidade dos enums

Somente verificação: **nenhum código de produção foi alterado.**

## Pergunta
A conversão de `string` para `enum` (2.7.6.3.2 e 2.7.6.3.2.1) muda a resolução de um identificador sem aspas que é, ao mesmo tempo, nome de um `@state` e valor do enum?

## Método
Sonda (`compat.mts`) executada em duas árvores: `75e7df1` (antes; `git worktree` com pacotes próprios, para não misturar com o código atual) e a atual (`5e6c12a`). Para cada uma das **12 propriedades** (`navigation.direction`, `sidebar.side`, `splitpane.direction`, `scrollarea.direction` e `format` de `chart.bar/line/area/donut/pie/scatter/radar/gauge`) e para cada valor `V` do conjunto, declarei `@state V = "<outro valor>"` e medi o valor resolvido para: `V` bare, `"V"`, `(V)`, `V + ""`, `V ?? "V"`, e `V` bare **sem** estado colidindo. 198 casos; evidência em `compat-diff.json`.

## Resultado: **existe uma mudança de comportamento (74 de 198 casos)**
| Forma | Antes (string) | Depois (enum) |
|---|---|---|
| `direction=row` com `@state row = "column"` | estado → `"column"` | **literal** `"row"` |
| `direction="row"` (aspas) | `"row"` | `"row"` (igual) |
| `row + ""`, `row ?? "row"` (expressões) | estado | estado (igual) |
| `(row)` | estado | **literal** (o parser descarta os parênteses; não escapa) |
| `row` sem estado colidindo | `"row"` | `"row"` (igual) |
| identificador que **não** é valor (`kind`) | estado | estado (igual) |

As diferenças são **somente** as formas bare e parenteses com colisão: 4 propriedades de layout × 2–3 valores, mais os 8 gráficos × 3 valores. Exemplo do enunciado: `@state row = "column"` + `@navigation(direction=row)` passa de coluna para linha.

## Causa
`resolve.ts:912-919` (ADR-2.7-02): em propriedade `enum`, identificador bare que é valor declarado é **sempre** o literal, mesmo havendo estado homônimo. Antes da conversão essas 12 eram `string`, onde o estado vence. Ou seja, as propriedades passaram a obedecer a regra que todos os demais enums já seguiam (`type=email`, `justify=between`, `color=green`…), não houve alteração da regra global.

## Incidência real
Nenhum documento do repositório (exemplos, `docs/ai`, benchmarks, testes) declara estado com nome igual a um valor e o usa bare nessas propriedades (varredura por `@state|@computed (row|column|left|right|x|y|both|number|currency|percent)`; só aparecem placeholders genéricos `@state x = v` na prosa). A suíte inteira passou sem alteração. O risco restante é de documentos externos com estado chamado `x`, `y`, `row`, `left`, `number`… usado bare como valor.

## Resolução direcionada: avaliada, **não implementada**
| Opção | Efeito | Trade-off |
|---|---|---|
| A. Manter (regra do ADR) | literal vence; `V + ""` ou renomear o estado para ler o estado | consistente com todos os enums; quebra o caso raro acima |
| B. Flag por propriedade (`stateWins`) nas 12, consultada em `resolve.ts:914` | restaura exatamente o comportamento antigo, sem mudar a regra global | muda runtime e o tipo `PropSpec`; **reabre a ambiguidade** que a ADR fechou (o significado do literal volta a depender de existir variável) e cria 12 exceções a documentar |
| C. Diagnóstico informativo quando um identificador bare literal colide com estado do mesmo nome | torna a mudança visível, sem alterar valores | muda o conjunto de diagnósticos de **todos** os enums (global), embora não a semântica |
Recomendação (decisão sua, por ser comportamento): **A**, opcionalmente com **C**. A opção B só se houver evidência de documentos externos afetados; ela contraria o princípio central da ADR-2.7-02.

## Testes de regressão (`tests/enum-collision.test.ts`, 146)
Para cada uma das 12 propriedades e cada valor: colisão bare → literal; mesma colisão entre aspas → literal; expressões `V + ""` e `V ?? "V"` → valor do estado; sem colisão → literal; controle negativo (estado de nome não declarado como valor é lido como estado); e um teste que documenta que `(V)` não escapa. Guarda a cobertura das 12 propriedades.

## Resultados
`vitest run`: 120 arquivos, **1808 testes verdes**; `tsc --noEmit`: 0 erros. Sem mudança de bundle (nenhum código de produção tocado).
