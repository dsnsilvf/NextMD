# Fase 2.7.6.5 — Atrito da linguagem que modelos reais encontram (três achados do piloto v2)

Você é um engenheiro sênior trabalhando no repositório NextMD (monorepo TypeScript, `packages/*`, testes com vitest). Complete **somente esta fase**. Relatório final em português do Brasil. **Nenhuma chamada a modelos de IA externos.** Não execute benchmarks.

## 0. Contexto (leia antes de mexer em qualquer coisa)

NextMD é uma linguagem de documento (Markdown + componentes `@nome(args) { ... }`) que modelos de IA devem conseguir escrever corretamente. Um piloto real (Sonnet 5.5, 8 células, `benchmarks/ai-harness/results/run-1796606618539.json`, resumo em `docs/phase-2.7.6.4.2/data/pilot-summary.json`, relatório em `docs/phase-2.7.6.4.2/report.md`) mostrou que **3 de 8 gerações falharam na primeira rodada** por três atritos da própria linguagem/documentação, não por falta de capacidade do modelo:

1. **`@link(..., href="#")`** (célula B02#1). O modelo usa `#` como âncora-placeholder. O runtime emite o aviso `link-blocked` ("@link: an anchor must look like #id (letters, digits, - and _)"), em `packages/runtime/src/resolve.ts` (~linha 381-386). O link vira texto morto.
2. **`icon="list"`** (B10#0 e B10#1). O nome não existe no conjunto interno. O validador emite `unknown-icon` (`packages/runtime/src/validate.ts` ~linha 366, `ICON_NAMES`) com sugestão `nearest(...)` e a lista completa em `hint`. O modelo erra porque "list" é um nome extremamente comum em bibliotecas de ícones.
3. **`;` como separador de ações** (B10#0): `@form(submit=created++; open = false; customer = "", ...)`. O lexer dá `unexpected-char` ("Unexpected character ';'", `packages/parser/src/lexer.ts` ~linha 58), sem dica de como escrever várias ações. A forma correta é uma lista: `[created++, open = false, ...]`.
4. (Secundário, recorrente nas gerações) `interpolation-in-string`: `{{ x }}` dentro de uma string de argumento renderiza literal. O aviso já existe e é bom; **não mexa**, só verifique a documentação.

Estado do repositório (não assuma, confirme com `git log`/`git status`): a branch `main` local contém todo o trabalho (as antigas branches de fase foram removidas; só existe `main`), com commits recentes `786c5b7` (piloto), `971e82b`, `6749f25`. Crie sua branch a partir de `main`: `phase-2.7.6.5-friction-fixes`. Não faça push. Não toque em `main`.

Ponto de partida: este próprio arquivo (`docs/phase-2.7.6.5/prompt-gemini.md`) já está commitado na branch de origem. Ele é a sua instrução: **não o edite, não o apague e não o inclua em nenhum commit seu**. Se `git status` mostrar qualquer arquivo não rastreado ou modificado que você não criou, **não o toque nem o commite**; registre-o no relatório.

Documentos de referência que o modelo lê: `docs/ai/v2/core.txt` (guarda: **≤ 4000 tokens o200k**, teste `tests/ai-reference.test.ts` linha ~96), `docs/ai/v2/modules/*.txt`, `docs/ai/v2/complete.txt`. `docs/spec.md` e `docs/decisions.md` são a especificação e o registro de decisões (ADRs).

## 1. Princípio da fase

Cada achado pode ser tratado em três camadas, nesta ordem de preferência. **Escolha a camada mais barata que resolve, justifique em uma frase no relatório, e não implemente as outras sem necessidade**:

- **(D) Diagnóstico**: o que o modelo recebe de volta no reparo diz exatamente como corrigir (mensagem + hint acionável).
- **(R) Referência**: o `core.txt`/módulo previne o erro de primeira.
- **(L) Linguagem**: o comportamento muda (aceitar o que o modelo escreve). **Só com ADR e só se o custo semântico for baixo e a mudança for compatível.** Para esta fase, mudanças de linguagem estão **proibidas para os achados 2 e 3**, e **limitadas ao que está descrito abaixo para o achado 1**. Se achar que (L) seria o melhor remédio para 2 ou 3, descreva a proposta no relatório e **não implemente**.

## 2. Tarefas

### Tarefa A — Placeholder `#` em links (achado 1)

1. Reproduza com um teste: `@link("Home", href="#")` produz hoje `link-blocked` warning, com a mensagem acima.
2. Decisão de comportamento (**não mude a política de segurança**: `#`-vazio, `javascript:` e relativos continuam bloqueados). Melhore apenas o **diagnóstico (D)**:
   - A mensagem para `href="#"` (e somente `#` sozinho) deve dizer o que fazer: usar `#id` apontando para um elemento com `id="..."` no documento (ex.: `href="#pricing"` com `@box(id="pricing")`), ou `https://...`. Adicione `hint` se o tipo de diagnóstico suportar (verifique o formato real de `diags.push` em `resolve.ts` e como os outros diagnósticos de runtime carregam `hint`; **não invente campo novo** se o tipo não tiver `hint`: nesse caso, ponha a orientação na própria `message`).
   - Mantenha o `code` (`link-blocked`) e a severidade (`warning`). Outras causas de bloqueio mantêm suas mensagens atuais.
3. Verifique se isso aparece no prompt de reparo do harness (`benchmarks/ai-harness/run.ts`, procure como os diagnósticos viram texto) sem alterá-lo: apenas confirme com um teste que a nova mensagem chega ao texto de reparo (use `warningsOf`/`checkNextMD` já existentes, ou o provedor falso).
4. **Referência (R)**: veja em `docs/ai/v2/core.txt` a linha do `@link` (~linha 59). Se já couber, acrescente no máximo **uma frase curta** (ex.: "`href` is `#id`, `https://…`, `mailto:` or `tel:`; never bare `#`"). Respeite o limite de 4000 tokens o200k: meça antes e depois e registre os números.

### Tarefa B — Ícones: `list` e nomes comuns (achado 2)

1. Liste `ICON_NAMES` (arquivo de definição; use `grep -rn "ICON_NAMES" packages`). O `core.txt` linha ~60 já lista alguns. Faça uma tabela no relatório: nomes comuns de bibliotecas (lucide, heroicons, material: `list`, `menu`, `search`, `plus`, `trash`, `edit`, `pencil`, `bell`, `calendar`, `clock`, `download`, `upload`, `filter`, `link`, `lock`, `eye`, `chat`, `message`, `info`, `warning`, `alert`, `arrow-right`, `chevron-down`, `close`, `check-circle`, `dashboard`, `chart`, `file`, `folder`, `image`, `cart`, `credit-card`, `dollar`, `tag`...) × presente/ausente no conjunto interno.
2. Verifique como `nearest()` sugere hoje para `list`. Se a sugestão for ruim/ausente, **melhore apenas o diagnóstico (D)** com **aliases de sugestão**: um pequeno mapa `nome-comum → nome-interno` usado **só na mensagem** ("did you mean ...?"), por exemplo `list → menu` ou o ícone equivalente que **realmente exista**. **Não** faça o runtime aceitar o alias (nada de resolver o ícone pelo alias): o aviso continua sendo aviso e o ícone continua desconhecido. Mapeie apenas para nomes presentes em `ICON_NAMES`, com um teste que falha se algum alvo do mapa não existir.
3. **Não adicione ícones novos** nesta fase (isso é decisão de produto e mexe em bundle). Se a tabela mostrar lacunas importantes, **liste-as no relatório como proposta**, com o custo estimado em bytes se for possível medir.
4. **Referência (R)**: se a lista do `@glyph` no `core.txt` for ambígua sobre o conjunto fechado, adicione no máximo uma frase "closed set; unknown names warn" **dentro do orçamento de tokens**.
5. Teste: `icon="list"` em `@button` e `@glyph("list")` produzem `unknown-icon` com a nova sugestão; um ícone válido não produz nada; o aviso não vira erro.

### Tarefa C — Várias ações separadas por `;` (achado 3)

1. Reproduza: `@form(submit=a++; b = false)` hoje falha com `unexpected-char`. Registre a mensagem exata e a posição.
2. Faça **somente diagnóstico (D)**, no parser/lexer (`packages/parser/src/lexer.ts`, ~linha 58 e onde `ParseError` vira diagnóstico): quando o caractere inesperado for `;` **dentro de uma lista de argumentos `@nome(...)`** e a posição estiver após uma expressão completa, a mensagem deve acrescentar: `Use a list for several actions: submit=[a++, b = false]`. Se o parser real não consegue saber o contexto, ponha a dica apenas para `;` (qualquer posição), com texto genérico: `';' is not a statement separator. Several actions go in a list: [a++, b = false]`.
   - **Nenhuma sintaxe nova.** `;` continua sendo erro. Nenhuma mudança na gramática ou em tokens.
   - O `code` (`unexpected-char`) não muda, para não quebrar testes e o harness.
3. Verifique o que o harness mostra no reparo para esse erro (o erro de parse vira texto em `run.ts`). Teste que a nova dica aparece no texto de reparo.
4. **Referência (R)**: veja se o `core.txt` ou `modules/reactivity.txt` já diz que múltiplas ações vão em lista; se não, acrescente **uma** frase com exemplo mínimo. Se já diz, **não acrescente nada** e registre no relatório que a documentação já cobria e o modelo errou mesmo assim (isso é dado para a decisão futura).

### Tarefa D — Prova de que nada piorou

1. `npm run typecheck`, `npx vitest run` (toda a suíte) e o guarda de tokens do core devem passar. Registre contagens (arquivos/testes) antes e depois.
2. Rode, offline, o harness sobre as **gerações já armazenadas** para provar que o comportamento de classificação não mudou: nas 50 gerações da rodada 2.7.3 e no resultado do piloto, `firstTryPass`/`cleanPass` não podem mudar (as mudanças são só de texto de diagnóstico). Reaproveite as ferramentas e testes existentes: `tests/ai-protocol.test.ts`, `tests/ai-pilot-calibration.test.ts`, `tests/harness-diagnostics.test.ts`. **Se algum teste que fixa texto exato de mensagem falhar, atualize a expectativa apenas se o texto mudado é o da sua tarefa, e liste cada atualização no relatório.**
3. Reavalie offline (sem modelo) os 3 documentos do piloto que falharam, extraindo-os do JSON do resultado (`cells[].rounds[0].output` ou o campo equivalente: confirme a estrutura lendo o arquivo), e mostre **antes × depois** o texto dos diagnósticos que o prompt de reparo traria. Isso é a evidência principal da fase.
4. Browsers não precisam ser reexecutados se nenhum código de renderização mudar. Se você tocar `packages/renderer-react`, diga e rode `npm run test:browsers`.

## 3. Restrições (valem para tudo)

- **Não** alterar: orçamentos/limites de bundle, `benchmarks/ai-harness/results/*` existentes, prompts congelados do protocolo v1, `PROTOCOL.md`, nem a semântica de `firstTryPass`.
- **Não** alterar o código do harness (`benchmarks/ai-harness/*.ts`), exceto se um teste provar que é necessário; nesse caso, justifique no relatório.
- Mudanças de produção permitidas apenas em: `packages/runtime/src/resolve.ts` (mensagem do link), `packages/runtime/src/validate.ts` (sugestão de ícone), `packages/parser/src/lexer.ts` (dica do `;`), `docs/ai/v2/core.txt` e `docs/ai/v2/modules/*.txt`, mais testes novos e `docs/phase-2.7.6.5/`.
- **Não** executar `git push`, `git reset --hard`, `git checkout .`, nem apagar branches/arquivos fora do escopo. Commits locais pequenos e descritivos (um por tarefa A, B, C, D) estão permitidos na sua branch.
- **Não** faça chamadas de rede para modelos. **Não** use o `claude` CLI nem a API.
- Se algo contradizer este prompt (por exemplo, o código real não está onde indiquei), **pare essa tarefa, registre a divergência no relatório e prossiga com as demais**. Não improvise mudança de linguagem.
- Não esconda falha: se um teste falhar e você não conseguir resolver dentro do escopo, reporte-o com a saída.

## 4. Testes a escrever (offline)

Um arquivo novo `tests/friction-diagnostics.test.ts` (ou nomes por tarefa), cobrindo:

- A: `href="#"` → `link-blocked` com a nova orientação; `href="#id"` ok; `href="javascript:..."` e `href="/x"` continuam bloqueados com as mensagens antigas; a política não mudou (o link continua sem `href` renderizado).
- B: `list` → sugestão do mapa; alvo do mapa existe em `ICON_NAMES`; ícone válido silencioso; nome totalmente desconhecido ainda usa `nearest`.
- C: `;` → `unexpected-char` com a dica; posição do erro (linha/coluna) inalterada; um documento válido com lista `[a++, b = false]` não produz diagnóstico; `;` dentro de string literal ou de Markdown não dispara nada.
- Texto de reparo: o prompt v2 de reparo contém as três novas orientações (use o provedor falso do harness; não faça chamada real).
- Guarda do core ≤ 4000 tokens o200k continua verde.

## 5. Relatório (`docs/phase-2.7.6.5/report.md`, português do Brasil, ≤ 120 linhas)

Estrutura obrigatória:
1. **Resumo em 5 linhas**: o que mudou, o que não mudou, resultado dos testes.
2. **Por achado (A, B, C)**: reprodução (antes), mudança (arquivo:linha), camada escolhida (D/R) e justificativa, texto novo da mensagem, teste que cobre.
3. **Evidência antes × depois** dos 3 documentos do piloto: diagnósticos do reparo.
4. **Tabela de ícones** (Tarefa B) e propostas de ícones novos (não implementadas), com estimativa de custo.
5. **Tokens do core**: antes/depois (o200k) e margem restante.
6. **Verificação**: typecheck, vitest (arquivos/testes antes e depois), classificação das gerações armazenadas inalterada, lista exata de testes cujo texto esperado foi atualizado.
7. **Limitações e o que ficou de fora** (mudanças de linguagem propostas e não feitas; o fato de que não há como saber, sem nova rodada com modelo, se isso melhora o First-Pass Success).
8. **Próximo passo sugerido** (uma frase): repetir o piloto de 8 células depois, para medir antes × depois. **Não executar.**

Termine o trabalho com `git status` limpo em relação ao que você criou (tudo commitado na sua branch, nada solto) e informe os hashes dos commits.

## 6. Critérios de aceitação

- [ ] Nenhuma política de segurança do `@link` mudou.
- [ ] Nenhum ícone novo; nenhum alias aceito pelo runtime.
- [ ] `;` continua sendo erro de sintaxe, só com mensagem melhor.
- [ ] `core.txt` ≤ 4000 tokens o200k, com números medidos.
- [ ] Suíte completa e `tsc` verdes.
- [ ] Classificação das gerações armazenadas inalterada.
- [ ] Evidência antes × depois dos 3 casos do piloto no relatório.
- [ ] Nada enviado ao GitHub; nenhuma chamada de IA externa.

**Complete this phase only. Do not start A4, bundle work, branch cleanup, or a new benchmark run.**
