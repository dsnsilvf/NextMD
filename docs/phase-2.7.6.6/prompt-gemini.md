# Fase 2.7.6.6 — Atrito da linguagem, rodada 2 (evidência cruzada de dois modelos)

Você é um engenheiro sênior no repositório NextMD (monorepo TypeScript, testes vitest). Complete **somente esta fase**. Relatório final em português do Brasil. **Nenhuma chamada a IA externa, nenhum benchmark, nenhum uso do `claude` CLI.** Tudo offline.

## 0. Contexto
Duas rodadas do piloto (Sonnet 5.5, `benchmarks/ai-harness/results/run-1796606618539.json` e `run-1796668941171.json`; saídas brutas em `cells[].outputs[0]`) e um teste manual com o Gemini (`docs/phase-2.7.6.6/evidence-gemini-B02-round1.mdx2`) mostraram atritos que **se repetem**. Esta fase trata os de maior evidência, **somente por diagnóstico (D) e referência (R)**:

1. **`minh`/`minw` com `"full"`/`100vh`** (3 gerações, 2 modelos): `minh="full"` (Sonnet B10#1 e Gemini B02), `minh="100vh"` (Sonnet B02#1). Erro atual: `minh: must be px (0–4000) or a percentage`, sem dizer o que fazer. Em `packages/core/src/style.ts` (~linhas 129-134): `w`, `h`, `maxw`, `maxh` aceitam `"full"`; **`minw` e `minh` não**. O `core.txt` linha 19 diz "Sizes (`w h minw maxw minh maxh fs rounded`) are px; `w="full"`, `"50%"` ok", o que induz o modelo a generalizar.
2. **`{{ expr }}` dentro de string de argumento** (`interpolation-in-string`, 3 células do Sonnet na rodada 2: B10#0 ×2, B10#1 ×1). O aviso e a frase do core já existem (`validate.ts` ~linha 189; `core.txt` linha 9) e mesmo assim o erro se repetiu.
3. **`@form` com `resetText`/`submitText` sem `reset`/`submit`** (`form-no-action`, B10#1): `validate.ts` ~linha 424.

Fora de escopo, **não implementar**: ícones novos (`list`, `menu`...), aceitar `"full"`/`100vh` em `minh`/`minw`, qualquer sintaxe ou mudança de gramática/tokens, mudança de política de segurança, bundle, harness (`benchmarks/ai-harness/*.ts`), resultados históricos. Se achar que uma mudança de linguagem é o melhor remédio, **descreva a proposta no relatório e não a implemente**.

## 1. Estado do repositório
Confirme com `git log`/`git status`. Só existe a branch `main` (contém tudo). Crie `phase-2.7.6.6-friction-round-2` a partir de `main`; commits locais pequenos (um por tarefa); **sem push**, sem tocar na `main`. Este arquivo e `evidence-gemini-B02-round1.mdx2` já estão commitados: **não os edite, apague nem commite de novo**. Arquivo não rastreado que você não criou: não toque, só registre.

`docs/ai/v2/core.txt`, `modules/*.txt` e `complete.txt` são **gerados** (`scripts/gen-ai-v2.ts` a partir de `docs/ai/src/`, validado por `tests/catalog-consistency.test.ts`): edite a fonte em `docs/ai/src/` e regenere. Guarda: `core.txt` ≤ 4000 tokens o200k (hoje ≈ 3749; teste em `tests/ai-reference.test.ts`).

## 2. Tarefas

### Tarefa A — `minh`/`minw`
1. Reproduza com teste: `minh="full"`, `minh="100vh"`, `minw="full"` produzem `bad-style-value` com a mensagem atual (registre-a). Registre também quais props de tamanho aceitam `full` (tabela `w h minw maxw minh maxh`).
2. **(D)** Mude **somente o texto** da mensagem de `minw`/`minh` (e, se fizer sentido, `maxh`/`maxw`/`w`/`h` para um padrão único) para dizer o que fazer: use px ou porcentagem (`minh="100%"`), `h="full"` para altura total, e que `vh`/`vw`/`rem` não existem. Mantenha `code` (`bad-style-value`), severidade e a regra de validação **inalterados** (o valor continua inválido). Se existir `hint` no tipo, use-o; senão ponha na mensagem.
3. **(R)** Corrija `docs/ai/src/core-head.txt` (fonte da linha 19): deixe explícito que `"full"` vale para `w`, `h`, `maxw`, `maxh`; que `minw`/`minh` aceitam px ou `"%"`; e que unidades CSS (`vh`, `rem`) não existem. Uma frase curta, dentro do orçamento de tokens. Regenere via `scripts/gen-ai-v2.ts`.
4. Nuance a documentar no relatório (sem implementar): `min-height: 100%` só funciona se o pai tiver altura definida; diga se isso é motivo para o "full" não existir em `minh`, lendo o renderer/CSS gerado em vez de supor.

### Tarefa B — `{{ }}` em string
1. Extraia de `run-1796668941171.json` os trechos exatos dos três usos (célula, linha, expressão). Classifique: (a) `{{ x }}` dentro de `@text("...")`/`@badge("...")`, (b) dentro de string de atribuição em ação, (c) outro.
2. Reproduza com teste que o aviso atual chega ao texto de reparo (use `warningsOf`/`checkNextMD`).
3. **(D)** O hint atual (`Concatenate instead: "..." + x ...`) é bom para o caso (a). Verifique se ele é correto e útil nos casos (b) e (c) reais; se gerar sugestão errada ou vazia em algum, corrija **só o texto/gerador do hint**. Se já está correto, **não mude nada** e diga isso.
4. **(R)** A frase do `core.txt` linha 9 existe e foi ignorada. Avalie (com os trechos reais) se o problema é posição/forma: por exemplo, mostrar o **erro e o certo lado a lado** (`@text("Hi {{ name }}")` ✗ → `@text("Hi " + name)` ✓) no lugar certo. Faça no máximo **uma** edição curta no core, medindo tokens. Registre no relatório se a evidência sustenta a edição.

### Tarefa C — `form-no-action`
1. Reproduza: `@form(resetText="Cancel")` sem `reset` → mensagem atual (leia o código real, ~linha 424). Veja o trecho real de B10#1 (`outputs[0]`).
2. **(D)** Se a mensagem não disser como corrigir, acrescente: `Add reset=[...] (e.g. reset=[draft = ""]) or remove resetText` (análogo para `submit`). `code`, severidade e a condição de disparo não mudam. Se já diz, **não mude** e registre.
3. Sem mudança no `core.txt` a menos que o módulo `forms` já descreva isso de forma errada (confira a frase "The submit/reset buttons exist only when ..."); nesse caso, só corrija o erro.

### Tarefa D — Verificação
1. `npm run typecheck`, `npx vitest run` completo e guarda de tokens. Contagens antes/depois.
2. Prove, offline, que a classificação não mudou: nas gerações armazenadas (50 da 2.7.3 e as duas rodadas do piloto) `firstTryPass`/`cleanPass` não podem mudar (só texto de diagnóstico). Use os testes existentes (`tests/ai-protocol.test.ts`, `tests/ai-pilot-calibration.test.ts`, `tests/harness-diagnostics.test.ts`) e, se preciso, um script curto de reavaliação. Se um teste que fixa texto exato falhar, atualize **só** o texto da sua tarefa e liste cada atualização.
3. Evidência antes × depois: para B02#1 e B10#1 (rodada 2 do piloto) e para a resposta do Gemini, mostre os diagnósticos que o prompt de reparo traria hoje × depois.
4. Browsers só se tocar `packages/renderer-react`.

## 3. Restrições
- Arquivos permitidos: `packages/core/src/style.ts` (**apenas mensagens**), `packages/runtime/src/validate.ts`, `docs/ai/src/*`, os arquivos gerados em `docs/ai/v2/*`, testes novos e `docs/phase-2.7.6.6/report.md`.
- Nada de `git push`, `git reset --hard`, apagar branches ou arquivos fora do escopo. Não suba limites de bundle.
- Contradição entre este prompt e o código real: **pare aquela tarefa, registre e siga com as demais**. Não improvise mudança de linguagem.
- Mensagens e hints novos devem ser **verdadeiros**: nada de sugestão semanticamente errada (na 2.7.6.5 isso exigiu correção). Para cada texto novo, diga no relatório por que está correto.
- Não esconda falha de teste: reporte com a saída.

## 4. Testes a escrever (offline)
`tests/friction-round2.test.ts`: A (mensagens novas para `minh`/`minw`; valor continua inválido; `minh="100%"` e `minh=720` continuam válidos; `h="full"` válido), B (hint correto nos casos reais; aviso continua `warning`), C (mensagem nova; condição de disparo inalterada), texto de reparo contém as orientações, guarda de tokens.

## 5. Relatório (`docs/phase-2.7.6.6/report.md`, português do Brasil, ≤ 100 linhas)
1. Resumo em 5 linhas. 2. Por tarefa: reprodução (antes), mudança (arquivo:linha), camada (D/R), justificativa de que o texto novo é verdadeiro, teste. 3. Evidência antes × depois. 4. Tokens do core antes/depois. 5. Verificação (typecheck, vitest antes/depois, classificação inalterada, testes com texto atualizado). 6. Propostas **não implementadas** (aceitar `full` em `minh`/`minw`, ícones) com custo/risco. 7. Próximo passo: repetir o piloto **apenas quando o usuário autorizar**; não executar.

Termine com `git status` limpo em relação ao que você criou; informe os hashes dos commits. **Complete this phase only.**
