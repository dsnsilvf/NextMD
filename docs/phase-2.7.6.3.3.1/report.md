# Fase 2.7.6.3.3.1 — Investigação semântica de bare words (somente investigação)

Nenhum código de produção foi alterado. Scripts de medição (somente leitura): `scan.mts`, `probe.mts`, `migrate.mts`; dados em `data/` (`census.json`, `probe.json`, `migrate.json`). Nenhuma chamada de IA.

## 1. Regras atuais (medidas no runtime, `probe.json`)
Um "bare word" é um identificador sem aspas como argumento de componente.

| Contexto da prop | Bare word = nome de variável em escopo | Sem variável |
|---|---|---|
| `enum` (`type=email`, `format=number`) | **literal vence** (ADR-2.7-02) → info `enum-collision` | literal; fora do conjunto → `invalid-value` |
| `variant` | **depende do valor**: se a variável contém um nome não nativo, a variável vence (variante custom); se contém nome nativo, o literal vence | nativo = literal |
| estilo universal (`justify=between`, `items`, `weight`, `bg=indigo`, `fg`) | **variável vence** (mesmo em conjuntos fechados: `@state between="center"` + `justify=between` → `center`) | palavra-chave ou token de paleta |
| texto / cor / url | variável vence | texto = o próprio nome (`@badge(Hello)`); `bare-word-text` só para typo de estado |
| número/booleano/qualquer (`pad=p`) | expressão: variável; indefinido → `bad-style-value`/`undefined-variable` | — |
| expressão (`{{ }}`, `a + 1`) | sempre variável; nome indefinido = erro | — |
| nome de função global (`upper`, `sum`, `round`) | `@state sum` + `sum([1,2])` → `not-callable` (estado sombreia a função); `@badge(upper)` sem estado → `""` | — |

Três regimes coexistem (enum literal-first; estilo/texto/cor variable-first; variant dependente do valor). Achado extra: `id=client` (bare) **não** gera chave estável de nó (`staticId` só aceita literal entre aspas): a chave cai para posição (`r.1.0`), com `id="client"` vira `r.1#client`.
**Correção:** o addendum da ADR-2.7-02 diz que em `variant` "a variável vence"; o correto é "vence quando seu valor não é uma variante nativa".

## 2. Uso medido (514 documentos analisáveis, dedup por hash)
Corpus: 47 `.mdx2` de benchmarks, 76 exemplos do repositório, 197 blocos de documentação, 195 saídas de IA armazenadas (`benchmarks/ai-harness/results`), 1 não analisável.

| Classe de bare word | Ocorrências | Comentário |
|---|---:|---|
| literal de estilo (`items`, `justify`, `weight`, `ta`…) | 1034 | todas sem variável homônima |
| literal de enum (`type`, `format`, `size`…) | 243 | |
| **colisão enum × variável** | **35** | **100% `@input(type=email|password)` com `@state email/password`**; em 35/35 a intenção é o literal |
| variante nativa | 175 | |
| cor/paleta (`color=green`) | 183 | |
| texto bare (quase só nomes: `@theme(x)`, `@style(x)`, `id=`) | 311 | texto de exibição bare é raro |
| **referência a variável** (texto 99, estilo 74, cor 2) | **175** | 8% dos bare words (1983 literais ≈ 92%); estilo-ref só em `bg/fg/border` (valores abertos), **0 em propriedades fechadas** |

Preferência de quem escreve (aspas vs bare, todo o corpus): enum 88% bare (280 vs 39), estilo 54% bare, cor 32% bare (183 vs 387), texto 8% bare. Nas saídas de IA: 1260 literais bare e 118 referências bare. A IA escreve enum sem aspas, como a documentação ensina.

## 3. Alternativas (medido sobre o corpus)
| | Compat. | Docs afetados | Tokens | Ambiguidade | Complexidade / bundle |
|---|---|---|---|---|---|
| **A0 atual** | — | 0 | 0 | 3 regimes | referência |
| **A1 literal entre aspas, bare = variável** | quebra | **243/514 (47%)**, 1983 palavras | **+0,35%** (221 742 → 222 520 o200k) | nenhuma | remove ~2,7 KiB gz de heurística (≈1% do orçamento do host) |
| **A2 literal-first + referência explícita** (sigilo hipotético `$x`) | quebra + **sintaxe nova** | 51/514 (10%), 175 refs | +0,03% | nenhuma | precisa de sintaxe nova; o esquecimento de marca da IA vira texto silencioso (`@heading(title)` exibe "title") |
| **A3 variável vence em enum** (stateWins) | quebra | **35/35 colisões do corpus invertidas** (todas pretendem o literal) | 0 | 2 regimes | pequena; já rejeitada na ADR |
| **A4 regra única por conjunto fechado** (membro do conjunto fechado ⇒ literal; senão variável se existir; senão o próprio nome) | só muda estilo fechado com variável homônima | **0/514** | 0 | 1 regra | pequena (unifica `bare()` e o ramo de estilo) |
| **A5 A0 + diagnóstico uniforme** (info para estilo fechado e `variant` em colisão) | nenhuma | 0 (info só aparece quando há colisão) | 0 | regra documentada, 3 regimes explicados | ~0,4 KiB gz (já pagos pelo `enum-collision`: 396 B) |

Código dedicado hoje (gzip de trechos): `bare()` 404 B, `literalEnum`+`bare-word-text` 701 B, ramo `variant` 467 B, `config()` 135 B, `validate` (`bareOk`+checagens) 568 B, `enum-collision` 396 B = **2 671 B gz**.

## 4. Migração automática sem mudar comportamento (`migrate.mts`)
Reescrita mecânica "bare que resolve para literal → string entre aspas" (por AST + análise de escopo; vale no runtime atual e em A1): **243 documentos, 0 diferenças de renderização.**
- 213 idênticos (nós e diagnósticos);
- 22 só perdem o info `enum-collision` (esperado: com aspas a intenção é explícita);
- 8 diferem **apenas nas chaves** de nó (`id=client` → `id="client"` ganha chave estável); sem efeito visual.
- Referências (175) não migram para A2 sem a sintaxe nova: não é verificável aqui. A análise de escopo é estática (estados vindos de `@use` externo não são vistos).
Ou seja: A1 é migrável de forma verificada, mas só **para aspas**, que já é válido hoje; o custo de A1 está em ensinar e quebrar, não em migrar.

## 5. Recomendação
**Adotar o modelo A4 como regra única, entregue em duas etapas, sem quebrar nada agora (A5 primeiro):**
1. Escrever a regra em uma frase ("em propriedade de conjunto fechado, um membro do conjunto sem aspas é sempre o literal; senão, é a variável se existir; senão, o próprio nome") e estender o info `enum-collision` a propriedades de estilo fechadas e `variant` (comportamento inalterado, 0 docs afetados).
2. Só depois, se desejado e com versão, alinhar o comportamento do estilo fechado (hoje variável vence); a evidência mostra 0 casos no corpus.
3. Oferecer a reescrita para aspas como lint opcional (verificada acima), nunca obrigatória.

**Rejeitadas:** A1 (quebra 47% dos documentos e 92% dos usos para ganhar +0,35% de tokens e remover ~2,7 KiB de código; contra o hábito medido da IA, 88% bare em enum); A2 (sintaxe nova, falha silenciosa quando a IA esquece a marca, beneficia só 8% dos usos); A3 (inverteria 35/35 colisões que querem o literal).

## 6. Limitações
Corpus é do próprio repositório e de saídas já armazenadas, não de usuários externos; saídas de IA estão em sintaxe canônica só em parte (alguns conjuntos "dual" não analisáveis); a classificação de escopo é estática; tokens de A2 usam um sigilo hipotético; nenhuma alternativa foi implementada, então compatibilidade de A1/A2/A4 é medida por reescrita sobre o runtime atual e por contagem, não por execução do novo modelo.
