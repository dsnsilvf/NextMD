# Fase 2.7.6.3.3.2 — Consolidação do diagnóstico de bare words (A5)

**Nenhuma semântica de resolução foi alterada.** Só o validador emite mais informações; parser, resolve e renderer ficaram intactos.

## Implementação (`packages/runtime/src/validate.ts`, +10 linhas)
O diagnóstico info `enum-collision` (mesmo código, mesma infraestrutura e mesma deduplicação por ocorrência no código-fonte) agora cobre três caminhos, com mensagem que diz **quem vence hoje**:
| Caminho | Vence | Mensagem |
|---|---|---|
| enum do registro | literal (ADR-2.7-02) | inalterada |
| `variant` com nome nativo | depende do **valor** da variável | "se a variável contém um nome de variante nativo, usa-se o nativo; se contém um `@variant` custom, usa-se a variável" |
| estilo universal de conjunto fechado (`justify items ta tt place overflow bstyle flex pos decor textwrap`) | a **variável** | "o valor da variável é usado, não a palavra-chave" |
Props de valor aberto (`bg`, `fg`, `border`, texto, url) não têm conjunto fechado e não geram aviso. A dica sempre traz a correção aplicável (`prop="valor"`, `prop=nome + ""`, ou renomear) e todas foram verificadas por teste.

## Documentação
- `docs/decisions.md`: addendum 2.7.6.3.3.2 com tabela dos 4 regimes; o texto errado da 2.7.6.3.2.3 ("em variant a variável vence") foi corrigido no lugar; **A4 está marcado como proposta, não comportamento atual, e não implementado**; seção sobre `id` bare vs entre aspas.
- `docs/spec.md`: parágrafo de bare words atualizado (variant, estilo fechado, "regra única é só proposta") e a regra de identidade de nó.
- **Identidade de nó:** só `id="x"` (literal entre aspas, 1–64 caracteres) entra na chave do nó (`r.1#x`); `id=x` bare é string válida mas a chave fica posicional (`r.1.0`), então reordenar irmãos não preserva DOM/estado/foco. Não alterado.

## Testes
`tests/bareword-diagnostics.test.ts` (32): 10 propriedades de estilo fechado (valor resolvido fixado, as duas correções diferem e silenciam), variant (nativo → literal; custom → variável; correções), enum inalterado, deduplicação (@for ×4 = 1; duas ocorrências = 2; re-render não acrescenta), só info (nenhum warning/erro novo), documentação e a chave `#id` real. Um teste antigo que afirmava "variant não é reportado" foi atualizado (comportamento intencionalmente alterado só no diagnóstico).

## Resultados
vitest: 123 arquivos, 2003 testes; todos verdes (um teste de formatação estourou o tempo em execução paralela e passou isolado, 4/4). tsc 0 erros. Orçamentos (KiB gz): host 249,2/260 (+0,2), worker 86,9/100, isolated 14,9/17, guest 178,9/195, playground JS 684,6/750, CSS 8,9/12; nenhum limite alterado. Suíte de navegadores não reexecutada: a mudança é só do validador e nenhum código de renderização foi tocado.

## Limitações
Estado definido por `@use` externo não entra no escopo do validador (como antes). A mensagem de `variant` não consegue saber o valor da variável em tempo de validação, por isso descreve os dois casos.
