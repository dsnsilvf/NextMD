# Fase 2.7.6.5.1 — Correção de sugestões de ícone ruins (revisão da 2.7.6.5)

Você é o engenheiro que entregou a fase 2.7.6.5 (branch `phase-2.7.6.5-friction-fixes`). A revisão encontrou **um defeito na sua entrega**. Corrija **somente isto**, na mesma branch, com um commit novo. Relatório em português do Brasil. Nenhuma chamada a IA externa. Sem push. Não toque em `main`.

Este arquivo (`docs/phase-2.7.6.5/fix-prompt-gemini.md`) já está commitado: não o edite, não o apague. Qualquer arquivo não rastreado que você não criou: não toque, só registre.

## Defeito
Em `packages/runtime/src/validate.ts`, o mapa `ICON_SUGGESTIONS` contém sugestões semanticamente erradas. Uma sugestão errada é pior do que nenhuma, porque o modelo aceita "did you mean ...?" e troca por um ícone sem relação:
- `menu → settings` (hambúrguer virando engrenagem).
- `list → file` (lista virando documento).

## O que fazer
1. **Auditoria completa do mapa.** Para **cada** entrada de `ICON_SUGGESTIONS`, responda no relatório, em uma tabela: nome comum → alvo, o alvo existe em `ICON_NAMES`?, o significado visual é o mesmo ou muito próximo (sim/não, 1 frase)? Seja rigoroso: só fica o que um designer aceitaria como o mesmo conceito (ex.: `close → x`, `delete → trash`). Se o alvo apenas "serve de aproximação", remova.
2. Remova do mapa toda entrada reprovada na auditoria (no mínimo `menu` e `list`). Não troque por outro alvo "menos ruim". Sem entrada, o aviso volta a usar `nearest(...)` (que pode não sugerir nada; isso é o comportamento desejado).
3. Não adicione ícones, não faça o runtime aceitar aliases, não mude mensagens além do necessário, não altere o `core.txt` (a nota de conjunto fechado fica como está; confirme que ela não cita as sugestões removidas).
4. Testes em `tests/friction-diagnostics.test.ts`: ajuste os que fixam `list → file` para exigir que `list` e `menu` **não** produzam sugestão enganosa (a mensagem fica `Unknown icon "list"` sem "did you mean" quando `nearest` não achar nada; verifique o comportamento real e fixe-o). Mantenha o teste de integridade `ICON_SUGGESTIONS ⊆ ICON_NAMES` e adicione um teste que falha se uma entrada reprovada voltar (lista explícita dos nomes proibidos).
5. Atualize `docs/phase-2.7.6.5/report.md`: corrija a seção 2 (achado B), a seção 3 (evidência B10: sem sugestão para `list`) e a tabela da seção 4 (as linhas `list`/`document` e `menu`). Não reescreva o resto.

## Verificação
`npm run typecheck`, `npx vitest run` (toda a suíte), guarda do core ≤ 4000 tokens o200k. Registre contagens (arquivos/testes). A classificação das gerações armazenadas e do piloto não pode mudar.

## Entrega
Um commit `2.7.6.5.1: remove misleading icon suggestions` na branch `phase-2.7.6.5-friction-fixes`, `git status` limpo em relação ao que você criou. Relate hash, a tabela da auditoria e os números dos testes (≤ 40 linhas). **Complete this phase only.**
