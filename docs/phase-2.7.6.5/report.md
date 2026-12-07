# Fase 2.7.6.5 — Atrito da linguagem encontrado por modelos reais (piloto v2)

## 1. Resumo
- **O que mudou:** diagnósticos acionáveis para `href="#"` em `@link`, mapa de sugestões (somente diagnóstico) para ícones comuns como `"list"`, e dica de lista `[a++, b = false]` no lexer para `;`; notas curtas correspondentes em `docs/ai/v2/core.txt` e correção do erro documental `several with ";"` em `docs/ai/v2/modules/reactivity.txt`.
- **O que não mudou:** política de segurança do `@link` (`#`, `javascript:` e relativos seguem bloqueados), conjunto fechado de 33 ícones (nenhum ícone novo, nenhum alias aceito em runtime), gramática/tokens do parser (`;` segue erro `unexpected-char`), harness e classificação das gerações armazenadas.
- **Divergência registrada:** `docs/ai/v2/core.txt`, `modules/reactivity.txt` e `complete.txt` são gerados por `scripts/gen-ai-v2.ts` a partir de `docs/ai/src/` (validado por `tests/catalog-consistency.test.ts`); portanto, as notas foram editadas em `docs/ai/src/core-head.txt` e `docs/ai/src/modules/reactivity.md` e regeneradas via `scripts/gen-ai-v2.ts`.
- **Arquivos extras:** nenhum arquivo não rastreado ou fora do escopo encontrado; `docs/phase-2.7.6.5/prompt-gemini.md` intocado.
- **Verificação:** `npm run typecheck` verde; `npx vitest run` verde (**130/130** arquivos, **2138/2138** testes; antes: 129/2126); `core.txt` = **3749** tokens o200k (≤ 4000).

## 2. Por achado (A, B, C)
- **Achado A — Placeholder `#` em `@link`** (camadas **D + R**: diagnóstico guia o reparo e 1 frase no core previne o erro sem relaxar segurança):
  - *Antes:* `@link("Home", href="#")` → `warning:link-blocked: @link: an anchor must look like #id (letters, digits, - and _)`.
  - *Mudança:* `packages/runtime/src/resolve.ts:381-383` (`bad(why, hint)` + ramo exclusivo `href === '#'`) e `docs/ai/src/core-head.txt:24` → `docs/ai/v2/core.txt:24`.
  - *Mensagem nova:* `@link: bare "#" is not a valid anchor` + `hint`: `Use #id pointing to an element with id="..." in the document (e.g. href="#pricing" with @box(id="pricing")), or https://, mailto: or tel:`.
  - *Cobertura:* `tests/friction-diagnostics.test.ts` (bloco Task A + reparo v2).
- **Achado B — Ícone `"list"` e nomes comuns** (camadas **D + R**: mapa só de sugestão evita aumentar bundle/API e nota no core explicita conjunto fechado):
  - *Antes:* `icon="list"` / `@glyph("list")` → `nearest("list", ICON_NAMES)` retornava `undefined` (distância > 2), emitindo `Unknown icon "list"` sem sugestão.
  - *Mudança:* `packages/runtime/src/validate.ts:23-32,375-378` (`ICON_SUGGESTIONS` restrito a sinônimos visuais diretos em `ICON_NAMES`, ex.: `close → x`, `delete → trash`, `document → file`; sugestões enganosas/aproximadas como `list → file` e `menu → settings` foram removidas na 2.7.6.5.1) e `docs/ai/src/core-head.txt:19` → `docs/ai/v2/core.txt:19`.
  - *Mensagem nova:* para sinônimos diretos, `Unknown icon "delete" (did you mean "trash"?)`; para `"list"` (sem equivalente visual no conjunto fechado), permanece `Unknown icon "list"` sem `did you mean` + `hint` com a lista completa.
  - *Cobertura:* `tests/friction-diagnostics.test.ts` (bloco Task B: integridade `ICON_SUGGESTIONS ⊆ ICON_NAMES`, lista explícita de nomes proibidos e ausência de sugestão enganosa para `list`/`menu`).
- **Achado C — `;` como separador de ações** (camadas **D + R**: lexer sem contexto sintático de `@nome(...)` recebe dica genérica para `;`, e a documentação — que em `reactivity.md` ensinava erroneamente `several with ";"` e no `core.txt` omitia listas de ações — foi corrigida):
  - *Antes:* `@form(submit=a++; b = false)` → `error:unexpected-char: Unexpected character ";"` (linha 3, col 17).
  - *Mudança:* `packages/parser/src/lexer.ts:58`, `docs/ai/src/core-head.txt:12` → `docs/ai/v2/core.txt:12`, `docs/ai/src/modules/reactivity.md:1` → `docs/ai/v2/modules/reactivity.txt:5`.
  - *Mensagem nova:* `Unexpected character ";". ';' is not a statement separator. Several actions go in a list: [a++, b = false]` (span e `code` inalterados).
  - *Cobertura:* `tests/friction-diagnostics.test.ts` (bloco Task C + reparo v2).
- **Achado 4 (secundário):** `interpolation-in-string` já está documentado em `docs/ai/v2/core.txt:9` (`String ARGS are not interpolated: @text("Hi " + name)`) e não foi alterado.

## 3. Evidência antes × depois (3 documentos do piloto `run-1796606618539.json`, offline)
- **B02#1**
  - *Antes:* `warning:link-blocked: @link: an anchor must look like #id (letters, digits, - and _)`
  - *Depois:* `warning:link-blocked: @link: bare "#" is not a valid anchor — Use #id pointing to an element with id="..." in the document (e.g. href="#pricing" with @box(id="pricing")), or https://, mailto: or tel:`
- **B10#0**
  - *Antes:* `error:unexpected-char: Unexpected character ";"` | `warning:unknown-icon: Unknown icon "list" — Built-in icons: ...`
  - *Depois:* `error:unexpected-char: Unexpected character ";". ';' is not a statement separator. Several actions go in a list: [a++, b = false]` | `warning:unknown-icon: Unknown icon "list" — Built-in icons: ...` (sem sugestão para `list`; avisos `interpolation-in-string` inalterados)
- **B10#1**
  - *Antes:* `warning:unknown-icon: Unknown icon "list" — Built-in icons: ...`
  - *Depois:* `warning:unknown-icon: Unknown icon "list" — Built-in icons: ...` (sem sugestão para `list`; avisos `interpolation-in-string` inalterados)

## 4. Tabela de ícones (`ICON_NAMES` = 33 ícones) e propostas não implementadas
| Nome comum | Status | Sugestão | Nome comum | Status | Sugestão | Nome comum | Status | Sugestão |
|---|---|---|---|---|---|---|---|---|
| `plus`, `trash`, `edit`, `filter`, `lock`, `search`, `file`, `chart` | Presente | — | `document`, `doc` | Ausente | `file` | `cog`, `gear` | Ausente | `settings` |
| `chevron-down` | Presente | — | `pencil`, `pen` | Ausente | `edit` | `close`, `cancel` | Ausente | `x` |
| `arrow-right` | Ausente | `arrow` | `check-circle` | Ausente | `check` | `list`, `menu`, `dashboard` | Ausente | (sem equivalente) |
| `bell`, `calendar`, `clock`, `download`, `upload`, `link`, `eye`, `chat`, `message`, `info`, `warning`, `alert`, `folder`, `image`, `cart`, `credit-card`, `dollar`, `tag` | Ausente | (sem equivalente) | | | | | | |

- **Propostas de novos ícones (não implementadas):** `list`, `menu`, `bell`, `calendar`, `clock`, `download`, `upload`, `eye`, `info`, `alert`, `folder`, `link` (12 ícones prioritários para dashboards/CRUD). Custo medido em `packages/canvas/src/icons.ts`: 1969 B para 33 ícones ≈ **60 B/ícone** (~35 B gzip), ou ~720 B brutos (~420 B gzip) para os 12 ícones.

## 5. Tokens do core (`docs/ai/v2/core.txt`, o200k)
- **Antes:** 3682 tokens · **Depois:** 3749 tokens (+67) · **Limite:** 4000 · **Margem restante:** 251 tokens.

## 6. Verificação
- `npm run typecheck`: PASS.
- `npx vitest run`: antes **129 arquivos / 2126 testes** → depois **130 arquivos / 2138 testes** (todos verdes; `packages/renderer-react` não foi alterado, logo `test:browsers` dispensado).
- **Classificação inalterada (offline):** `tests/ai-protocol.test.ts` (50 gerações 2.7.3), `tests/ai-pilot-calibration.test.ts`, `tests/harness-diagnostics.test.ts` e `tests/friction-diagnostics.test.ts` (8 células do piloto v2) confirmam `firstTryPass`, `cleanPass` e `firstPassSuccess` idênticos.
- **Testes existentes com texto atualizado:** nenhum (0).

## 7. Limitações e o que ficou de fora
- Mudanças de linguagem não implementadas (proibidas nesta fase): (1) adicionar ícones ausentes de alta frequência (`list`, `menu`, `bell`, `calendar`, etc.) ao conjunto interno; (2) avaliar se múltiplos statements separados por `;` em props de ação valem o custo gramatical (a lista `[a++, b = false]` já existe e agora está documentada corretamente).
- Sem uma nova rodada com modelo real, não há como comprovar se as melhorias em diagnóstico e referência elevam o *First-Pass Success*.

## 8. Próximo passo sugerido
Repetir o piloto v2 de 8 células com o mesmo modelo para medir antes × depois no *First-Pass Success* e nas rodadas de reparo.
