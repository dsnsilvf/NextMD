# Fase 2.7.6.2.2.1 — Fechamento das ambiguidades de documentação

Escopo: apenas (1) fragmentos FRAG indistinguíveis de exemplos executáveis e (2) contradição sobre *bare words*. Zero chamadas a modelos; parser/runtime/sintaxe, snapshot e resultados históricos intocados.

## 1. Fragmentos (FRAG)
**Convenção agora escrita nas próprias referências** (Core, `complete`, `llms`, `guide`, módulo `syntax`, `ai-reference.txt`): *"um trecho em crase é sintaxe real (assume o estado/componentes que nomeia) a menos que seja uma SHAPE — um `@nome` solto, um cabeçalho sem seu bloco, placeholders `args`/`…`, ou lista de parâmetros como `@slider(min,max)`; adapte shapes, nunca as copie. Código executável está nos blocos cercados mdx2."* (≈ +170 tokens no Core.)

**Triagem dos 40 FRAG** — preservei o que é útil e conciso, troquei só o que induzia sintaxe inválida:
| Antes | Depois |
|---|---|
| 17 `children-elided` (`@if c { … } @else { … }`, `@for … { … }`, `@Card2("A") { … }`, `@fill(footer) { … }`, `@column(h=full) { header, …, footer }`, `@shell { @header {…} … }`, `@tabs … { … }`, `@accordion("T") { … }`, `@theme/@variant/@hover { … }`, `@component … { … @slot }`) | **0**. Reescritos na forma compacta *válida* (blocos compactos só de componentes): `@if cond { @badge("a") } @else { @badge("b") }`, `@column(h=full) { @box(h=48) @scrollarea(grow=1) @box(h=56) }`, `@shell(height=640) { @header @sidebar(w=220) @main @footer }`, etc.; blocos de declarações viraram prosa (“bloco `@theme(name)` com linhas `token: value`”). Agora são **CTX** (compilam limpos com o contexto que pressupõem). |
| 2 `alternatives` (`@chart.line\|area\|…`, `variant=primary\|secondary\|…` dentro do código) | **0**: um span por componente (`@chart.line`, `@chart.area`, …); `variant` enumerado fora do span. |
| 5 `signature` com `…`/`...`/`expr` (`@icon(…, color=...)`, `@navitem(… click=…)`, `@form(submit=…, valid=expr…)`, `@polygon([[x,y],…])`, `@link(href="https://…")`) | trocados por exemplos concretos válidos (ex.: `@polygon([[10,10],[50,10],[30,40]])`, `@icon(10, 10, "star", 20, color="#e11")`). |
| `@thead/@tbody/@tr/@th/@td` (lista com `/`) | texto sem span: “@thead @tbody @tr @th @td (blocks)”. |
| restantes: placeholders, nomes soltos, assinaturas de parâmetros, 1 cabeçalho | **23 FRAG**, tipados (`placeholder` 6, `name-only` 4, `signature` 12, `header-only` 1), cobertos pela legenda. |

Resultado: FRAG 40 → 23; CTX 22 → 32; NEG 2 (inalterado). Notação `⏎` e ‘uma linha com `…` dentro de bloco’ não existem mais em nenhum span, exceto o negativo declarado `@badge { … Ok }`.

## 2. Bare words
Semântica real (ADR-2.7-02, verificada por sondas no runtime): palavra solta é **referência a variável**, exceto (a) valor de *enum* (vence até um state homônimo: `type=email`) e (b) nome de paleta; em props de texto, identificador **não declarado** vale como o próprio nome (`@badge(Hello)` → “Hello”, sem diagnóstico), mas **state homônimo vence** (`@state Hello` → “S”); dentro de listas (`[a, b]`) e com hífen (`a-b`) são variáveis → `undefined-variable`; várias palavras → `expected-token`.

Antes: catálogo “bare words are strings (color=blue)”; Core “bare words are only names/enums”. Depois (mesmo conteúdo nos dois): bare = valor de enum ou nome de paleta (`justify=between`, `color=green`); qualquer outra é referência a variável; texto não declarado é aceito como o próprio nome, mas state homônimo vence — **não dependa disso, escreva texto entre aspas** (`@card("Hello")`). Aceito pelo runtime ≠ forma recomendada para IA.

## 3. Artefatos e testes
Regenerados: `catalog.generated.txt`, `llms.txt`, `docs/ai/v2/**`, `docs/phase-2.7.5/generated/{ai-reference.txt,coverage.json}` (via `scripts/gen-ai-reference.ts`, cuja fonte recebeu a legenda e os exemplos compactos). `ai-docs.json` restaurado via git.
Novos testes (`tests/ai-reference.test.ts`, `tests/catalog-consistency.test.ts`): legenda presente em todas as referências que um modelo recebe; nenhum span com bloco de uma linha com `…`, alternativas `a|b` ou `⏎` (exceto o NEG declarado); tipos de FRAG restritos aos quatro acima e limite de 24; **guarda do Core ≤ 4 000 tokens o200k (3 521; antes 3 347)** — observação: esse limite não tinha teste até agora, e o relatório 2.7.6.2.1 o citava como existente; corrigido; fatos de runtime das bare words (8 sondas); catálogo e Core sem as frases antigas e com a mesma semântica; `@card("Hello")` limpo e presente no Core.
**Expectativa alterada, declarada:** orçamento de tamanho do catálogo em `tests/host.test.tsx` 10200 → 10600 (catálogo 10 424 B) pela frase de bare words, com comentário no teste.
`npx vitest run`: 110 arquivos, **1533 testes** passando; `tsc --noEmit` limpo.

## 4. Pendências
- 23 shapes permanecem por serem curtas e úteis; dependem da legenda — não há como torná-las executáveis sem torná-las específicas.
- `@hover`/`@variant(button.danger)` soltos compilam limpos, o que não prova que o uso fora de contexto seja significativo.
- Prompts congelados e snapshot mantêm a redação antiga por design. Demais recomendações da 2.7.6.1 não implementadas.
