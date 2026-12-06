# Fase 2.7.6.3.2.3 — Diagnóstico de colisão em enums (decisão A + C)

## 1. Reconciliação 74 × 66
`compat-diff.json` tem **74** diferenças; a descrição do relatório 2.7.6.3.2.2 (“só formas bare e parênteses com colisão”) implica **66**:
- colisão com estado: 4 propriedades de layout (scrollarea 3 valores, navigation 2, sidebar 2, splitpane 2 → 9 valores) × {bare, parênteses} = **18**; 8 gráficos × 3 valores × 2 formas = **48**; total **66**;
- **+8** casos que **não são colisão**: `format=number` **sem** estado, um por gráfico (`chart.*.format · no state · bare number`). Antes da conversão, `number` bare em uma propriedade `string` resolvia para a **função global** `number` e o valor resolvido era `""`; agora é o literal `"number"`. Visualmente equivalente (o renderer trata `""` como número), mas é uma 2ª categoria de diferença que o relatório anterior não descreveu e que eu afirmei, incorretamente, ser “inalterada”. 74 = 66 + 8. Correção registrada aqui; o comportamento atual (`number` = literal) é o desejado e está testado.

## 2. Implementação (`packages/runtime/src/validate.ts`, no ponto onde os argumentos são validados)
- Novo diagnóstico **info** `enum-collision` quando um identificador sem aspas é valor declarado de um enum **e** existe variável de mesmo nome no escopo (state, computed e também parâmetro/variável de `@for`, porque a regra do runtime é por nome — a mensagem seria verdadeira nos mesmos casos).
- Mensagem: `"row" is a declared value of direction, so it is read as the literal "row", not as the variable "row" that is also in scope`. Hint: `Write direction="row" … or direction=row + "" to use the variable's value (or rename the variable)`.
- Regra única para todo enum do registro, sem exceção por propriedade e sem `stateWins`. **Valores resolvidos não mudam** (testado: literal continua vencendo).
- Único não coberto, por mecanismo e não por preferência: `variant` (`resolve.ts:369`) é resolvido por caminho próprio em que a **variável vence** (pode nomear um `@variant` custom); emitir a mensagem ali seria falso. Registrado em ADR e testado. Observação não alterada: as propriedades de estilo universais (`justify=between` com `@state between`) também seguem “variável vence”, fora do escopo.
- Dedupe: o diagnóstico é emitido na validação (uma vez por ocorrência no código-fonte), não por renderização nem por iteração de `@for`; o passe de render não o repete.
- Nota de ruído: o padrão comum `@state email` + `type=email` agora recebe o info (a correção é aspar: `type="email"`).

## 3. Documentação e migração
`core-head.txt` (+1 frase; Core continua ≤ 4000 tokens, guarda passa), `docs/spec.md` (parágrafo Bare words), `docs/decisions.md` (**ADR-2.7-02 addendum**: decisão, compatibilidade e migração — nas 12 propriedades convertidas, quem tinha variável homônima e dependia dela deve escrever `direction=row + ""`; parênteses não ajudam). `v2/*` regenerados; reexecutar os geradores não produz novo diff.

## 4. Testes (`tests/enum-collision-diagnostic.test.ts`, 141)
Para as 12 propriedades × cada valor × {state, computed}: colisão bare → 1 info com mensagem/hint corretos e valor inalterado; **ambas as correções sugeridas verificadas** (aspas mantém o literal, `v + ""` lê a variável) e sem diagnóstico; não colisões (nome não declarado como valor, sem variável, entre aspas, função global `number`, variável com outro nome); consistência (`input.type=email`, variável de `@for`, parâmetro de componente; `variant` não é reportado); dedupe (re-render, `@for` com 4 iterações = 1, duas ocorrências = 2 posições distintas); documentação.

## 5. Resultados
`vitest run`: 121 arquivos, **1949 testes verdes**; `tsc --noEmit`: 0 erros; navegadores reais: chromium 219/219, firefox e webkit 218 + 1 skip por desenho. Orçamentos (KiB gz): host 249,0/260 · isolated 14,9/17 · guest 178,9/195 · worker 86,7/100 · untrusted 280,4/312 · trusted 257,2/270 · playground JS 684,6/750 · CSS 8,9/12. Nenhum limite alterado.
