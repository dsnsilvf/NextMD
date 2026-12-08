# Fase 2.7.6.13 — `list.search` e locale de `format.*` (correções motivadas pela rodada 2.7.6.12)

Feita pelo revisor (Claude). Offline; nenhum modelo chamado.

## Correção de um achado anterior
O relatório 2.7.6.12 dizia que `list.search` "não está na documentação v2". Isso estava impreciso: o módulo `expressions` já listava `list.where/search/sortBy/…`, mas **sem a assinatura**. Os modelos acertaram os nomes e erraram a ordem dos argumentos.

## Mudanças
1. `packages/runtime/src/functions.ts`: `list.search(lista, consulta, campos?)` agora lança `function-error` quando os nomes de campo dados não existem em nenhum item (lista de objetos não vazia). Antes devolvia lista vazia em silêncio (`list.search(rows, "name", q)` era o erro dos dois modelos). Casos válidos não mudam: consulta vazia, campo presente em algum item, lista vazia, itens que não são objetos.
2. `docs/ai/src/modules/expressions.md` (+ `docs/ai/v2/*` regenerados): a ordem de `list.search` e o padrão pt-BR de `format.currency/number/percent`, com o exemplo `format.currency(n, "USD", "en-US")`. **O padrão do locale não foi alterado** (decisão do usuário pendente).
3. `tests/search-currency.test.ts` (4 testes).

## Verificação
`npm run typecheck` limpo; `npx vitest run` 139 arquivos / 2268 testes (antes 138 / 2264), com o timeout RPC conhecido de `universal-props-audit`; `core.txt` não mudou (só o módulo `expressions`); bundle host 250,4/260, guest 175,1/195, worker 88,1/100 KiB gz.

## Limites
- É mudança de comportamento do runtime (erro onde antes havia lista vazia): um `list.search` com nome de campo que realmente não existe em nenhum item passa a falhar. Isso é intencional, mas quem usava o campo errado de propósito veria erro.
- Motivada por B11–B14: esses cenários não servem mais como medida independente desta correção; a validação precisa de cenários novos ou de projeto real.
