# Especificação experimental — Human Syntax e Compact Syntax (Fase 2.7.4.2)

**Status: experimental, isolada em `experiments/authoring-profiles/`. Nada em `packages/` a importa; os padrões de produção não mudam.**

## 1. Arquitetura
Uma linguagem, uma gramática, um parser (o existente), um registro, um sistema de tipos, um runtime. Um *perfil* é um **overlay de registro**: identificadores semânticos estáveis ↔ nomes por perfil, mais uma convenção de literais. O adaptador é uma passagem AST → AST sobre a saída do parser existente:

```
fonte do perfil ─parse(existente)→ AST ─toCanonical→ AST canônica ─validate / createRuntime (existentes)
AST canônica ─fromCanonical(perfil)→ AST do perfil ─printDocument(existente)→ fonte do perfil
```
Os nós são modificados in loco: spans originais (diagnósticos apontam para a fonte do perfil), comentários e linhas em branco do formatador são preservados. Sem regex sobre código-fonte; sem segundo parser; sem segundo runtime.

## 2. Perfis
| perfil | nomes | literais | valores |
|---|---|---|---|
| `canonical` | produção atual | atual (palavras soltas, números sem aspas) | atuais (`between`) |
| `human` | descritivos (`column`, `width`, `padding`, `background`, `color`…) | escalares nomeados entre aspas | compartilhados (`space-between`) |
| `compact` | propostos (`col`, `btn`, `w`, `h`, `p`, `bg`, `fg`…) | idem | idênticos |
| `lean` | congelado por evidência: só abreviações que economizam ≥1 token exato sem piorar | idem | idênticos |
| `quoted` | canônicos (ablação) | idem | idênticos |

Tabela de símbolos: `experiments/authoring-profiles/vocabulary.ts` (2 componentes, 24 propriedades, 1 mapa de valores com 3 entradas). Veredictos de tokenização: `docs/phase-2.7.4.2/data/vocabulary-verdicts.json`.

## 3. Literais
* **Escalar nomeado** (número, booleano, enum, cor, dimensão, string de propriedade tipada): sempre string entre aspas; interpretado pelo tipo da propriedade (esquema), nunca por coerção irrestrita:
  * número/dimensão/espaçamento: apenas `^-?(\d+(\.\d+)?|\.\d+)$` vira número; `"50%"`, `"full"`, `"24px"` permanecem strings (a escala de espaçamento é preservada: `padding="6"` = 24 px, `"24px"` = px); `""`, `" 5"`, `"+5"`, `"0x10"`, `"1e3"`, `"Infinity"` → `INVALID_LITERAL` em propriedades numéricas;
  * booleano: somente `"true"`/`"false"`;
  * enum: valor do vocabulário compartilhado; o legado (`between`) → `LEGACY_VALUE`;
  * string/cor: inalterado (uma string que parece número continua string).
* **Não são entre aspas**: expressões (`disabled=qty < 1`), bindings (`bind=qty`), ações (`click=n += 1`), listas/objetos, identificadores declarados, argumentos **posicionais**. Uma palavra solta não declarada em posição escalar é `MISSING_QUOTES`; declarada é uma expressão (a mesma regra do runtime).
* Strings dentro de expressões: valores de enum produzidos por `?:`, `??`, `||` seguem o vocabulário compartilhado; outras strings não são tocadas.
* Parâmetros de componentes do usuário: nomes nunca renomeados; só parâmetros tipados `number`/`boolean` seguem a regra de aspas; os demais passam intactos.
* Sem `eval`, sem execução dinâmica; a validação de produção roda sobre a AST canônica, então nenhum nome alternativo contorna sanitizadores.

## 4. Resolução por contexto
`size.width` → `width` próprio (@canvas, @rect, @image…) ou `w` universal; `text.color` → `fg` (fluxo) ou `color` próprio (@text em canvas); onde o componente tem `color` próprio (acento de @button/@badge) o perfil humano chama o `fg` universal de `textColor`. Um prop próprio com o mesmo nome de um nome de perfil vence (ex.: `@container.maxWidth`). Conceitos distintos **não** são unificados: `background` ≠ `fill`; `padding` (escala) ≠ `@canvas padding` (px).

## 5. Diagnósticos
`UNKNOWN_COMPONENT`, `UNKNOWN_PROPERTY`, `INVALID_ENUM`, `INVALID_LITERAL`, `DUPLICATE_PROPERTY`, `PROFILE_NAME`, `MISSING_QUOTES`, `LEGACY_VALUE`, `COMPONENT_NAME_COLLISION`, `NON_ROUNDTRIPPABLE`. Cada um traz código, severidade, intervalo (offsets na fonte original), `semanticId`, `suggestion` e `replacement` só quando inequívoco; `candidates` quando empata. Empates nunca são aplicados. O uso de `replacement` é testado: aplicar e revalidar remove o diagnóstico.

## 6. Limitações declaradas
Subconjunto: row/column/box/grid/card/heading/text/caption/badge/button/input/checkbox/select/switch/accordion/canvas/rect/circle/polygon/path + `@state/@computed/@if/@for/@component`. Folhas de declaração de `@theme/@style` passam intactas (nomes de propriedades dentro delas **não** são convertidos). Argumentos posicionais não são citados. No Compact, 15 pares (componente, prop) com prop próprio + universal duplicados (ex.: `chart.* height`/`h`, `image width`/`w`) são não expressíveis e **reportados** (`NON_ROUNDTRIPPABLE`), nunca mapeados em silêncio.
