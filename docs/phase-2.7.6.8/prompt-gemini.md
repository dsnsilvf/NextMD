# Fase 2.7.6.8 — Atritos medidos com o Gemini 4 Neon (B06, B07, B09) e requisito `navigation` do B07

Você é um engenheiro sênior no repositório NextMD (monorepo TypeScript, testes vitest). Complete **somente esta fase**. Relatório final em português do Brasil. **Nenhuma chamada a IA externa** (nem `agy`, nem `claude`, nem API), nenhum benchmark real. Tudo offline, usando o resultado já gravado.

## 0. Evidência
`benchmarks/ai-harness/results/run-1796674613604.json` (provedor `agy-cli:gemini-4-neon-medium:isolated`, protocolo 2, B06/B07/B09, 2 amostras, 14 chamadas). Cada célula tem `outputs[]` (todas as rodadas), `firstErrors`, `errors`, `requirements`. **First-Pass Success 0/6; sucesso final 4/6.** Estes são os atritos (leia os trechos reais nos `outputs[0]` antes de agir):

1. **`px=` / `py=` em `@box`** (B06#0 e B06#1, `@box(..., px=6, py=4)`): aviso `unknown-prop: @box has no property "px" — Did you mean "pt"?` (sugestão **errada**). Hoje existem `mx`/`my` (margem horizontal/vertical) mas padding só tem `pad`, `pt`, `pr`, `pb`, `pl` (`packages/core/src/style.ts` ~linhas 194-199 e 236-237). `pad` já aceita `[vertical, horizontal]`.
2. **`bind` em parâmetro de componente** (B09#0 e B09#1: `error:bind-not-state: bind must reference a @state variable ("email" is not one)` e `("emailVal" ...)`; `validate.ts` ~linha 386, que já traz um hint). O erro faz a 1ª rodada falhar.
3. **`font: "Georgia, serif"` em `@theme`** (B09#0, B09#1): `bad-token` ("Write ONE family name, without commas", `resolve.ts` ~linha 767; o hint já existe).
4. **Nome de `@style` inexistente** (`Unknown style "sidebar"` em B07#1; `Unknown style "CARD"` em B09#1; `resolve.ts` ~linhas 572/628).
5. **`sm.bb` / `sm.br`** (B07#0, terminou em `failed-validation`): `unknown-style-prop: Unknown style property "sm.bb"`. `bb`/`br` sem prefixo existem.
6. **Requisito `navigation` do B07 é estreito demais** (as duas amostras terminaram com **só** `navigation` não atendido). `benchmarks/ai-harness/requirements.ts` ~linha 102: `c.count('navigation','sidebar','tabs') >= 1`. O Neon fez a barra lateral com botões que trocam `activeSection` (`click=[activeSection = "profile", ...]`) e o requisito funcional `navigation-switches` **passou**. O manifesto (`benchmarks/expressiveness/scenarios/B07/manifest.json`) pede "side navigation", "sections" e "sidebar with sections ... content shows the selected section", sem exigir um componente específico.

Autorizações do dono: as mudanças de linguagem marcadas (L) abaixo estão **aprovadas**. Todo o resto é diagnóstico (D), referência (R) ou calibração do benchmark (C). Qualquer outra mudança de linguagem: **só proposta no relatório**.

## 1. Estado do repositório e limites
Confirme com `git log`/`git status`. Só existe `main`. Crie `phase-2.7.6.8-neon-friction` a partir de `main`; commits pequenos (um por tarefa); **sem push**; não toque na `main`. Este arquivo já está commitado: **não o edite, apague nem commite de novo**. Arquivo não rastreado que você não criou: não toque, só registre.

Docs de IA (`docs/ai/v2/*`) são **geradas** (`scripts/gen-ai-v2.ts` a partir de `docs/ai/src/`); edite a fonte e regenere. Guarda: `core.txt` ≤ 4000 tokens o200k (hoje ≈ 3794; `tests/ai-reference.test.ts`).

**Proibido:** `benchmarks/ai-harness/results/*` (nenhuma alteração), `benchmarks/expressiveness/implementations/**`, protocolo v1, `PROTOCOL.md`, `firstTryPass`, limites de bundle, mensagens/hints sem verdade (cada texto novo deve ser **verdadeiro**; justifique no relatório). Os 4 cenários do piloto (B02, B05, B08, B10) e os testes `tests/ai-pilot-calibration.test.ts`, `tests/ai-calibration-full.test.ts`, `tests/ai-requirements.test.ts` **não podem mudar de resultado** (exceto o que a Tarefa F justificar para o B07).

## 2. Tarefas

### Tarefa A — `px`/`py` (L aprovado + D)
1. Reproduza o aviso atual e registre a sugestão errada. Confirme com `grep` se `px`/`py` aparecem em outro lugar (docs, exemplos, aliases).
2. **(L)** Adicione `px` (padding horizontal) e `py` (vertical) em `style.ts`, exatamente simétricos a `mx`/`my` (mesma escala de espaçamento ×4 px, mesmos limites que `pl`/`pr`/`pt`/`pb`, mesmo alvo `self` das outras props de padding, e mesmo regime de `aliases`/estado/cascata). Leia como `pad`/`pt`/`pl` são definidas e imitando-as; **não** invente `auto` (padding não aceita). `px=6` equivale a `pl=6, pr=6`; `py=4` a `pt=4, pb=4`.
3. Cuide da **precedência** entre `pad`, `px/py`, `pt/pr/pb/pl` (a mais específica vence?). Descubra como o repositório já resolve `pad` × `pt` e **siga o mesmo comportamento**; documente em `docs/decisions.md` (addendum curto, formato dos existentes) e `docs/spec.md`.
4. Docs/IA: atualize a fonte `docs/ai/src/core-head.txt` (linha de espaçamento) citando `px py`; regenere. Dentro do orçamento.
5. Testes: `px`/`py` válidos e geram `padding-left/right` e `padding-top/bottom`; `pad` continua igual; precedência fixada; **tabela antes/depois** provando que nenhuma outra prop mudou; o aviso do B06 desaparece nas duas amostras (use os `outputs[0]`).

### Tarefa B — `bind` em parâmetro de componente (R/D)
1. Extraia o trecho exato de B09#0/B09#1: como o componente foi declarado, como `bind=` foi usado, e em que ponto o modelo errou. Classifique: (a) parâmetro sem tipo `binding`, (b) uso de variável fora do escopo, (c) outro.
2. Veja o hint atual (`validate.ts` ~386). **(D)** Se o hint não disser como corrigir **neste caso** (parâmetro de componente), corrija **só o texto**: ex. declarar o parâmetro como `v: binding` e passar o estado ao chamar (`@Field("Email", v=email)`); verifique a sintaxe real em `docs/ai/src` e nos testes de composição antes de escrever; o texto deve ser executável.
3. **(R)** Se a regra está no módulo `composition`/core mas escondida, melhore a posição/forma com **um exemplo curto errado → certo** no `core-head.txt`, medindo tokens. Se já está claro, **não mude** e registre.
4. Testes: o erro continua `error`; o hint novo aparece no texto de reparo; o exemplo da doc compila **sem diagnósticos** (extraia-o e valide).

### Tarefa C — `font` com vírgulas no `@theme` (R)
O hint já existe e foi corrigido na rodada 2. Veja onde o modelo aprende a sintaxe: o módulo `themes` (auto-carregado no B09?) e o `core`. Se a documentação **não** diz "uma família, sem vírgulas, sem aspas" ou a diz depois do exemplo errado, faça **uma** edição curta na fonte. Se já diz, **nada a mudar**: registre a posição e conclua. Teste de que o exemplo do doc valida limpo.

### Tarefa D — nome de `@style` inexistente (D)
Leia B07#1 e B09#1: o que o modelo escreveu (`style=sidebar` sem declarar `@style(sidebar)`? `style=CARD` com `@style(card)` declarado, sensível a maiúsculas?). Cheque a mensagem `unknown-style` e a sugestão `nearest`. **(D)** Melhore somente se for falsa/inútil nos dois casos reais (ex.: dizer "declare `@style(name) {...}` dentro do `@theme` ou compare maiúsculas"). Se já é boa, não mude. Evidência antes × depois.

### Tarefa E — `sm.bb` / `sm.br` (investigar; L só se trivial)
1. Descubra **por que** `bb`/`br` aceitam valor sem prefixo e rejeitam `sm.bb`: a prop de borda por lado não é "responsiva"? Leia o mecanismo de prefixo (`BREAKPOINTS`, `isStyleProp`, `styleProp`).
2. Se for **apenas** um marcador/flag faltando para os lados de borda (`bt br bb bl` e `bw`), e permitir o prefixo é simétrico ao que `pad`/`m` já fazem e **sem custo de segurança nem de bundle perceptível**, implemente e teste; senão **não implemente** e descreva a proposta e o custo. Cada decisão com evidência no código.
3. Em qualquer caso, a mensagem de `Unknown style property "sm.bb"` deve dizer o que fazer (se o prefixo não for aceito: "use `bb` sem prefixo" ou a alternativa real).

### Tarefa F — Requisito `navigation` do B07 (C)
Em `benchmarks/ai-harness/requirements.ts`:
1. Reescreva o predicado estrutural para aceitar **navegação feita com botões**, desde que seja navegação de fato: p.ex. aceitar `navigation|sidebar|tabs` **ou** um contêiner lateral com ≥ 3 `button`/`navitem` cujos `click` atribuem a **mesma** variável de estado a literais **distintos**. Projete o predicado você mesmo, mantendo-o **falsificável** e determinístico.
2. Cada ajuste deve citar a frase do manifesto que o sustenta ("side navigation", "sections", "content shows the selected section").
3. Fixtures novas (em teste novo `tests/ai-neon-calibration.test.ts`): (i) a referência B07 (`benchmarks/ai-harness/calibration/B07.mdx2`) continua 11/11; (ii) o `outputs[2]` do B07#1 e o do B07#0 do resultado do Neon **passam** `navigation` (e meça o veredito final de cada um depois da mudança, **sem alterar o arquivo de resultado**); (iii) um documento com barra lateral de botões **inertes** (sem `click` que mude estado) **falha**; (iv) um documento sem nenhuma navegação **falha**.
4. Revise, só leitura e com evidência, se os requisitos de B06 e B09 também são estreitos demais diante das 4 saídas finais do Neon (todas aprovaram, então provavelmente não); registre a conclusão.

### Tarefa G — Verificação
1. `npm run typecheck`, `npx vitest run` completo (contagens antes/depois), guarda de tokens, `npm run check:bundle` (**sem subir limites**; registre o delta se `px`/`py` mexerem no bundle). Se o Vitest imprimir `Timeout calling "onTaskUpdate"` com todos os testes passando, é o estouro de RPC conhecido do `universal-props-audit`: registre.
2. Prove, offline, que a classificação (`firstTryPass`, `cleanPass`) das 50 gerações da 2.7.3, dos dois pilotos do Sonnet e dos 4 cenários do piloto **não mudou**; só o texto de diagnóstico e as props novas podem diferir.
3. **Antes × depois** reavaliando offline as 6 células do Neon (todas as rodadas, `outputs[]`): quais diagnósticos de 1ª rodada desaparecem e qual seria o veredito da 1ª rodada com o código novo (note que o resultado gravado não muda).
4. Se tocar `packages/renderer-react`, rode `npm run test:browsers`.

## 3. Restrições gerais
Arquivos permitidos: `packages/core/src/style.ts`, `packages/runtime/src/{validate,resolve}.ts` (só mensagens/hints), `packages/parser` (só se a Tarefa E exigir, e justificado), `docs/ai/src/*`, os gerados em `docs/ai/v2/*` e demais docs geradas, `docs/decisions.md`, `docs/spec.md`, `benchmarks/ai-harness/requirements.ts`, testes novos e `docs/phase-2.7.6.8/report.md`. Nada de `git push`, `git reset --hard`, apagar branches ou arquivos fora do escopo. Contradição entre este prompt e o código real: **pare a tarefa, registre e siga**. Não esconda falha de teste.

## 4. Relatório (`docs/phase-2.7.6.8/report.md`, português do Brasil, ≤ 120 linhas)
1. Resumo em 6 linhas. 2. Por tarefa (A–F): reprodução (antes), mudança (arquivo:linha), camada (L/D/R/C), por que o texto/predicado novo é verdadeiro, teste. 3. Antes × depois das 6 células do Neon (Tarefa G.3). 4. Tokens do core antes/depois e delta de bundle. 5. Verificação (typecheck, vitest antes/depois, classificação inalterada, testes com expectativa atualizada, listados). 6. Propostas não implementadas com custo/risco. 7. Próximo passo: repetir o piloto no Neon **somente quando o dono autorizar**; não executar. Termine com `git status` limpo em relação ao que você criou; informe os hashes. **Complete this phase only.**
