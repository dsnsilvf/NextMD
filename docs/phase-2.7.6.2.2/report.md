# Fase 2.7.6.2.2 — Consistência da documentação executável

Escopo: RC4, D6 e problemas equivalentes nas referências de IA mantidas. Zero chamadas a modelos; parser, runtime e sintaxe intocados; snapshot (`docs/phase-2.7.6.2.1/snapshot-before`), prompts congelados (`docs/phase-2.7.4.2/references`), fixtures e resultados históricos intocados.

## 1. Método e “antes”
`docs/phase-2.7.6.2.2/scan.mts` (somente leitura) julga com o runtime atual todo bloco cercado e todo trecho `@…` em crase das referências mantidas (`llms.txt`, `guide.txt`, `catalog.generated.txt`, `v2/*`, `v2/modules/*`, `ai/modules/*`, `phase-2.7.5/generated/ai-reference.txt`). Saída: `before.json` / `after.json`.

Antes: 166 ocorrências (82 textos distintos) de trechos rejeitados + **2 blocos cercados inválidos** (os “INVALID” de `components-slots.txt` e `state-events.txt`). Dos 82, **17 trechos em crase + os 2 blocos cercados** eram exemplos apresentados como válidos que a linguagem rejeita (os demais eram fragmentos, hoje declarados):

| Exemplo (antes) | Defeito | Correção |
|---|---|---|
| `@badge { @glyph("check") Ok }`, `@button(click=save) { @glyph("save") Save }`, `@link(href="#id") { @glyph("arrow") text }` | texto/filho após `{` na mesma linha (`unexpected-text`) | bloco cercado com filhos em linhas próprias (guide, `components.md`) |
| `@fill(row, as=d) { {{ d.item }} }` | idem | bloco cercado `@component List2` + `@fill` (guide, `composition.md`) |
| `@style(panel) { bg: "#fff" ⏎ rounded: 12 }`, `@theme(t) { background: … }`, `@theme(brand) { primary … ⏎ @style … }`, `@style(name)/@variant(...)/@theme(name) { … }` | declaração inline e notação `⏎` ambígua | frase descrevendo “uma declaração por linha” + exemplo cercado existente |
| `@table { Name | Qty ⏎ Ana | 3 }`, tabela rica numa linha (`guide`, `tables-links-charts`, `core-head`) | idem | descrição das linhas + bloco cercado “Rich table” |
| `@tab(id=x) { @label { … } panel }`, `@column(h=full) { @box(h=48) … }` | idem | blocos cercados “Content in components” e “App layout” |
| bloco `@heading("{{ n }}", level=2)` (`state-events.txt`) e `@Panel("Item {{ n }}")` (`components-slots.txt`) | `interpolation-in-string` (renderizava `{{ n }}` literal) | `"Count: " + n`, `"Item " + n` |

Contradição de interpolação: o catálogo vivo (`catalog.ts`) dizia “`{{expr}}` interpolates”; agora “interpolates ONLY in Markdown lines, never inside a string argument (write "a" + n)”, igual a `core.txt`/`ai-reference.txt`/`expressions.md`. O prompt congelado A-current (que contém o exemplo contraditório) não foi tocado.

## 2. Fontes corrigidas e artefatos regenerados
Fontes: `docs/ai/guide.txt`, `docs/ai/src/core-head.txt`, `docs/ai/src/modules/{components,composition,themes}.md`, `docs/ai/modules/{components-slots,state-events,styles-themes,tables-links-charts}.txt`, `packages/host/src/catalog.ts` (somente texto da linha de regras).
Regenerados: `docs/ai/catalog.generated.txt`, `docs/ai/llms.txt`, `docs/ai/v2/**` (via `scripts/gen-ai-v2.ts`). `ai-docs.ts`: **15 exemplos, 15 válidos** (antes 11/9); `ai-docs.json` restaurado via git (resultado histórico). O núcleo v2 continua dentro do limite de 4 000 tokens.

## 3. Cobertura dos exemplos (depois)
- Blocos cercados: 51 nas referências mantidas, **todos com zero erros e zero avisos**, sem exceção (teste).
- Trechos em crase balanceados e rejeitados como escritos: 64 textos distintos (132 ocorrências), **todos declarados explicitamente** em `tests/ai-reference-snippets.ts`, um a um (sem padrões, globs ou exceções por arquivo):
  - **22 válidos-com-contexto** (`CTX`): compilam limpos quando o contexto que pressupõem é fornecido (ex.: `@state var`, componente `Stat`, `@canvas`, tema).
  - **40 FRAG** (fragmentos ilustrativos, com motivo tipado: `placeholder`, `children-elided`, `signature`, `alternatives`, `name-only`, `header-only`): devem continuar *não* limpos; se algum passar a ser válido, o teste exige movê-lo.
  - **2 NEG** (negativos intencionais): `@box { hi }` e `@badge { … Ok }`, com o código esperado (`unexpected-text`) verificado e a linha de prosa obrigada a dizer que está errado (`never|✗|error|not|…`).

## 4. Testes
`tests/ai-reference.test.ts` (estendido, expectativas anteriores intactas) + `tests/ai-reference-snippets.ts` (declarações). Sete novos testes: blocos cercados limpos; todo trecho aceito ou declarado; declarações exatas/únicas/não mortas (e não obsoletas: um trecho declarado que passa a ser aceito falha); CTX limpos no contexto; FRAG realmente não-documentos; NEG rejeitados com o código; nenhuma referência ensina interpolação em string. Prova de eficácia: reintroduzir `@badge { @glyph("check") Ok }` em `guide.txt` faz o teste falhar (`presents a rejected example … unexpected-text`); revertido.
`npx vitest run`: **110 arquivos, 1526 testes passando**; `tsc --noEmit` limpo.

## 5. Pendências (fora do escopo)
- Não implementadas as demais recomendações da 2.7.6.1 (D4/D5/D9, `polygon` com string, hints, regras silenciosas).
- Os fragmentos com `{ … }` na mesma linha permanecem como ilustração de forma; um autor que os copie literalmente erraria — o `core.txt` já declara o erro e há NEG para o caso. Convertê-los em blocos cercados aumentaria o prompt (núcleo ≈ limite de tokens).
- Prompts congelados 2.7.4.2 e o snapshot mantêm os defeitos antigos por design (baseline do A/B).
- `catalog.generated.txt` continua a afirmar “bare words are strings (color=blue)”, enquanto o core diz “apenas nomes/enums”; o runtime aceita ambos (C15 limpo) — não é erro executável, deixado como está.
