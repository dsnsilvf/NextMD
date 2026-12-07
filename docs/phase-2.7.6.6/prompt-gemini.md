# Fase 2.7.6.6 — Atrito da linguagem, rodada 2 (evidência cruzada de dois modelos)

Você é um engenheiro sênior no repositório NextMD (monorepo TypeScript, testes vitest). Complete **somente esta fase**. Relatório final em português do Brasil. **Nenhuma chamada a IA externa, nenhum benchmark, nenhum uso do `claude` CLI.** Tudo offline.

## 0. Contexto
O dono do projeto **aprovou explicitamente** as duas mudanças de linguagem marcadas como (L) abaixo (aceitar `"full"` em `minw`/`minh` e adicionar os ícones `list` e `menu`). Todo o resto segue restrito a diagnóstico (D) e referência (R).

Duas rodadas do piloto (Sonnet 5.5, `benchmarks/ai-harness/results/run-1796606618539.json` e `run-1796668941171.json`; saídas brutas em `cells[].outputs[0]`) e um teste manual com o Gemini (`docs/phase-2.7.6.6/evidence-gemini-B02-round1.mdx2`) mostraram atritos que **se repetem**. Esta fase trata os de maior evidência:

1. **`minh`/`minw` com `"full"`/`100vh`** (3 gerações, 2 modelos): `minh="full"` (Sonnet B10#1 e Gemini B02), `minh="100vh"` (Sonnet B02#1). Erro atual: `minh: must be px (0–4000) or a percentage`, sem dizer o que fazer. Em `packages/core/src/style.ts` (~linhas 129-134): `w`, `h`, `maxw`, `maxh` aceitam `"full"`; **`minw` e `minh` não**. O `core.txt` linha 19 diz "Sizes (`w h minw maxw minh maxh fs rounded`) are px; `w="full"`, `"50%"` ok", o que induz o modelo a generalizar.
2. **`{{ expr }}` dentro de string de argumento** (`interpolation-in-string`, 3 células do Sonnet na rodada 2: B10#0 ×2, B10#1 ×1). O aviso e a frase do core já existem (`validate.ts` ~linha 189; `core.txt` linha 9) e mesmo assim o erro se repetiu.
3. **`@form` com `resetText`/`submitText` sem `reset`/`submit`** (`form-no-action`, B10#1): `validate.ts` ~linha 424.

4. **Ícones `list` e `menu`** (Sonnet B10#0 e B10#1, as duas rodadas do piloto: `icon="list"`). O conjunto fechado tem 33 ícones e nenhum dos dois.

Fora de escopo, **não implementar**: outros ícones além de `list` e `menu`, aceitar unidades CSS (`vh`, `rem`) em tamanhos, qualquer sintaxe ou mudança de gramática/tokens, mudança de política de segurança, harness (`benchmarks/ai-harness/*.ts`), resultados históricos, aumento de limites de bundle. Para qualquer outra mudança de linguagem que você considere melhor remédio, **descreva a proposta no relatório e não a implemente**.

## 1. Estado do repositório
Confirme com `git log`/`git status`. Só existe a branch `main` (contém tudo). Crie `phase-2.7.6.6-friction-round-2` a partir de `main`; commits locais pequenos (um por tarefa); **sem push**, sem tocar na `main`. Este arquivo e `evidence-gemini-B02-round1.mdx2` já estão commitados: **não os edite, apague nem commite de novo**. Arquivo não rastreado que você não criou: não toque, só registre.

`docs/ai/v2/core.txt`, `modules/*.txt` e `complete.txt` são **gerados** (`scripts/gen-ai-v2.ts` a partir de `docs/ai/src/`, validado por `tests/catalog-consistency.test.ts`): edite a fonte em `docs/ai/src/` e regenere. Guarda: `core.txt` ≤ 4000 tokens o200k (hoje ≈ 3749; teste em `tests/ai-reference.test.ts`).

## 2. Tarefas

### Tarefa A — `minh`/`minw` (L + D + R)
1. Reproduza com teste o estado atual: `minh="full"`, `minh="100vh"`, `minw="full"` produzem `bad-style-value` (registre a mensagem) e a tabela de quais props de tamanho aceitam `full` hoje (`w h minw maxw minh maxh`).
2. **(L, aprovado)** Faça `minw` e `minh` aceitarem `"full"`, exatamente como `maxw`/`maxh` (em `packages/core/src/style.ts`, ~linhas 131 e 133: `dim(v, 0, 4000, { full: true })`, resultado `100%`). **Nada além disso**: `"fit"`/`"auto"` e unidades CSS continuam inválidos nesses props se hoje são inválidos; verifique o que `dim` faz com `full: true` e **não deixe `minw`/`minh` herdarem `fit-content`** se isso não fizer sentido para um mínimo (se herdar, restrinja de forma que só `"full"` seja novo e diga isso).
3. Registre a decisão em `docs/decisions.md` como addendum curto (siga o formato dos addenda existentes, ex. "ADR-2.7-02 addendum (Phase 2.7.6.3.3.2)"): motivo (evidência: 3 gerações, 2 modelos; simetria com `maxw`/`maxh`), compatibilidade (só aceita um valor que antes era erro: superconjunto estrito), e a nuance: `min-height: 100%` só tem efeito se o ancestral tiver altura definida (confirme lendo o CSS gerado pelo renderer; para página inteira o caminho é `h="full"` num contêiner raiz). Atualize `docs/spec.md` onde a tabela de tamanhos for descrita.
4. **(D)** Melhore a mensagem de `minw`/`minh` (e, para um padrão único, `w`/`h`/`maxw`/`maxh`): lista o que é aceito e avisa que `vh`/`vw`/`rem` não existem (use `"100%"`/`"full"` ou px). `code` e severidade inalterados; `100vh` continua inválido.
5. **(R)** Em `docs/ai/src/core-head.txt` (fonte da linha 19 do core), uma frase curta: `"full"` vale para `w h minw maxw minh maxh`; unidades CSS não existem. Regenere via `scripts/gen-ai-v2.ts`.
6. Testes: `minh="full"` e `minw="full"` válidos e geram `min-height/min-width: 100%`; `minh="100vh"` continua inválido com a mensagem nova; `minh=720`, `minh="50%"` continuam válidos; nenhuma outra prop mudou de comportamento (use uma tabela de casos para `w h minw maxw minh maxh` × `720 "50%" "full" "auto" "fit" "100vh" -1 5000`, comparando antes/depois: só `minw`/`minh` × `"full"` pode mudar).

### Tarefa B — `{{ }}` em string
1. Extraia de `run-1796668941171.json` os trechos exatos dos três usos (célula, linha, expressão). Classifique: (a) `{{ x }}` dentro de `@text("...")`/`@badge("...")`, (b) dentro de string de atribuição em ação, (c) outro.
2. Reproduza com teste que o aviso atual chega ao texto de reparo (use `warningsOf`/`checkNextMD`).
3. **(D)** O hint atual (`Concatenate instead: "..." + x ...`) é bom para o caso (a). Verifique se ele é correto e útil nos casos (b) e (c) reais; se gerar sugestão errada ou vazia em algum, corrija **só o texto/gerador do hint**. Se já está correto, **não mude nada** e diga isso.
4. **(R)** A frase do `core.txt` linha 9 existe e foi ignorada. Avalie (com os trechos reais) se o problema é posição/forma: por exemplo, mostrar o **erro e o certo lado a lado** (`@text("Hi {{ name }}")` ✗ → `@text("Hi " + name)` ✓) no lugar certo. Faça no máximo **uma** edição curta no core, medindo tokens. Registre no relatório se a evidência sustenta a edição.

### Tarefa C — `form-no-action`
1. Reproduza: `@form(resetText="Cancel")` sem `reset` → mensagem atual (leia o código real, ~linha 424). Veja o trecho real de B10#1 (`outputs[0]`).
2. **(D)** Se a mensagem não disser como corrigir, acrescente: `Add reset=[...] (e.g. reset=[draft = ""]) or remove resetText` (análogo para `submit`). `code`, severidade e a condição de disparo não mudam. Se já diz, **não mude** e registre.
3. Sem mudança no `core.txt` a menos que o módulo `forms` já descreva isso de forma errada (confira a frase "The submit/reset buttons exist only when ..."); nesse caso, só corrija o erro.

### Tarefa D — Ícones `list` e `menu` (L, aprovado)
1. Leia `packages/canvas/src/icons.ts` (mapa `ICONS`: caminhos SVG de traço em grade 24×24) e `packages/core/src/icons.ts` (`ICON_NAMES`, lista escrita à mão que o validador usa). Descubra, lendo o código e os testes, como as duas se mantêm em sincronia (há teste de paridade?) e **quaisquer testes que fixem a contagem 33**.
2. Adicione **exatamente dois** ícones, no mesmo estilo dos existentes (traço, `stroke-linecap/linejoin` do renderer, sem preenchimento):
   - `menu`: três linhas horizontais (hambúrguer), ex.: `'M4 6h16', 'M4 12h16', 'M4 18h16'`.
   - `list`: três linhas horizontais com marcadores à esquerda (ex.: `'M9 6h11', 'M9 12h11', 'M9 18h11', 'M4 6h.01', 'M4 12h.01', 'M4 18h.01'`). `list` e `menu` **devem ser visualmente distinguíveis**; justifique no relatório.
   Atualize `ICONS` e `ICON_NAMES` (mesma posição relativa, sem reordenar os existentes) e o que mais dependa (docs geradas do `@glyph`: `scripts/gen-ai-v2.ts`, `scripts/gen-docs.ts`; **não edite arquivos gerados à mão**).
3. **Bundle**: meça `npm run check:bundle` antes e depois e registre o custo real em bytes gzip. **Não aumente nenhum limite.** Se algum orçamento estourar, **pare essa tarefa, reverta só a Tarefa D, registre o número e prossiga com as demais**.
4. Mantenha `ICON_SUGGESTIONS` coerente: `list`/`menu` deixam de ser desconhecidos; não adicione sugestões novas. O teste de integridade `ICON_SUGGESTIONS ⊆ ICON_NAMES` e a lista de nomes proibidos da 2.7.6.5.1 continuam verdes. Não adicione aliases aceitos pelo runtime.
5. Teste: `@glyph("list")`, `@glyph("menu")` e `icon="list"` em `@button`/`@navitem` não geram `unknown-icon`; o SVG renderizado de cada um tem os traços esperados e **não** é igual ao do outro; todo ícone de `ICON_NAMES` existe em `ICONS` e vice-versa. Se o repositório já renderiza ícones em testes de navegador/captura, não é obrigatório rodá-los; se tocar `packages/renderer-react`, rode `npm run test:browsers`.
6. No relatório, liste as strings de caminho e o custo em bytes (bruto e gzip).

### Tarefa E — Verificação
1. `npm run typecheck`, `npx vitest run` completo e guarda de tokens. Contagens antes/depois.
2. Prove, offline, que a classificação não mudou: nas gerações armazenadas (50 da 2.7.3 e as duas rodadas do piloto) `firstTryPass`/`cleanPass` não podem mudar (só texto de diagnóstico). Use os testes existentes (`tests/ai-protocol.test.ts`, `tests/ai-pilot-calibration.test.ts`, `tests/harness-diagnostics.test.ts`) e, se preciso, um script curto de reavaliação. Se um teste que fixa texto exato falhar, atualize **só** o texto da sua tarefa e liste cada atualização.
3. Evidência antes × depois: para B02#1 e B10#1 (rodada 2 do piloto) e para a resposta do Gemini, mostre os diagnósticos que o prompt de reparo traria hoje × depois.
4. Browsers só se tocar `packages/renderer-react`.

## 3. Restrições
- Arquivos permitidos: `packages/core/src/style.ts` (Tarefa A: `minw`/`minh` e mensagens), `packages/core/src/icons.ts` e `packages/canvas/src/icons.ts` (Tarefa D), `packages/runtime/src/validate.ts`, `docs/ai/src/*`, os arquivos gerados em `docs/ai/v2/*` e demais docs geradas, `docs/decisions.md`, `docs/spec.md`, testes novos e `docs/phase-2.7.6.6/report.md`.
- Nada de `git push`, `git reset --hard`, apagar branches ou arquivos fora do escopo. Não suba limites de bundle.
- Contradição entre este prompt e o código real: **pare aquela tarefa, registre e siga com as demais**. Não improvise mudança de linguagem.
- Mensagens e hints novos devem ser **verdadeiros**: nada de sugestão semanticamente errada (na 2.7.6.5 isso exigiu correção). Para cada texto novo, diga no relatório por que está correto.
- Não esconda falha de teste: reporte com a saída.

## 4. Testes a escrever (offline)
`tests/friction-round2.test.ts`: A (tabela de casos descrita na Tarefa A.6), D (ícones), B (hint correto nos casos reais; aviso continua `warning`), C (mensagem nova; condição de disparo inalterada), texto de reparo contém as orientações, guarda de tokens.

## 5. Relatório (`docs/phase-2.7.6.6/report.md`, português do Brasil, ≤ 100 linhas)
1. Resumo em 5 linhas. 2. Por tarefa: reprodução (antes), mudança (arquivo:linha), camada (D/R), justificativa de que o texto novo é verdadeiro, teste. 3. Evidência antes × depois. 4. Tokens do core antes/depois. 5. Verificação (typecheck, vitest antes/depois, classificação inalterada, testes com texto atualizado). 6. Propostas **não implementadas** (mais ícones das listas comuns, `vh`/`rem`) com custo/risco; custo medido de bundle da Tarefa D. 7. Próximo passo: repetir o piloto **apenas quando o usuário autorizar**; não executar.

Termine com `git status` limpo em relação ao que você criou; informe os hashes dos commits. **Complete this phase only.**
