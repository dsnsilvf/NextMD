# Fase 2.7.6.8.1 — Corrigir o validador de `bind=` em parâmetro `: binding` (correção da 2.7.6.8)

Você entregou a 2.7.6.8 (branch `phase-2.7.6.8-neon-friction`). A revisão encontrou **um defeito**, na Tarefa B. Corrija **somente isto**, na mesma branch, com **um commit novo**. Relatório em português do Brasil. Nenhuma chamada a IA externa, sem push. Este arquivo já está commitado: não o edite nem o apague; arquivo não rastreado que você não criou: não toque.

## Defeito
Você descobriu que `packages/runtime/src/validate.ts:386` rejeita `bind=v` quando `v` é parâmetro declarado `v: binding`, enquanto o runtime (`resolve.ts` ~815 e ~898) o resolve, e o próprio `core.txt` documenta `v: binding (writable ref)`. Reproduzi: 

```mdx2
@state a = ""
@component F(label, v: binding) { @input(label, bind=v) }
@F("Email", v=a)
```
dá `error:bind-not-state`. Isso é um **bug do validador**, não uma regra da linguagem. A entrega registrou-o como "proposta" e, no lugar, **escreveu a limitação no hint e em `docs/ai/src/modules/composition.md`** ("native bind= currently requires a top-level @state"), ensinando aos modelos que um recurso documentado não funciona. Os dois Neon do B09 declararam `: binding` corretamente e foram punidos por isso na 1ª rodada. O dono do projeto **aprova a correção do bug**.

## O que fazer
1. **Confirme no código**, antes de mudar, que o runtime realmente escreve através do parâmetro `: binding` (leia `resolve.ts` e os testes de composição; escreva um teste que digita no controle e verifica que o `@state` do chamador muda). **Se o runtime NÃO escrever corretamente, pare, não corrija o validador, e relate a evidência.**
2. **Corrija o validador**: `bind=` aceita a variável quando `refKinds.get(root.name) === 'binding'` (a linha que você propôs; verifique também o caso de caminho, ex. `bind=v.email`, e **não** relaxe nada além de `: binding`: parâmetro comum (`v` sem `: binding`) e variável de `@for` continuam `error:bind-not-state`).
3. **Reverta o texto enganoso**: restaure em `validate.ts:386` o hint verdadeiro para parâmetro comum/variável de laço (o original: declarar `v: binding` e passar um `@state`, ou ligar a um `@state` de topo) e remova a ramificação que afirma que `: binding` não funciona. Reverta a frase equivalente de `docs/ai/src/modules/composition.md` e regenere `docs/ai/v2/*` (`scripts/gen-ai-v2.ts`). Não edite arquivos gerados à mão.
4. **(R)** O que os Neon mostraram foi o contrário do erro: eles usaram `: binding` certo. Se, relendo `outputs[0]` de B09#0 e B09#1 do resultado `run-1796674613604.json`, houver **outro** motivo real para a 1ª rodada ter falhado nesse ponto (ex.: passar o argumento com sintaxe errada no chamador), documente-o e trate só se couber em uma frase curta do core; senão, nada.
5. **Testes** (em `tests/ai-neon-calibration.test.ts` ou novo): (i) o exemplo acima valida **limpo** e digitar no controle atualiza `a`; (ii) parâmetro sem `: binding` continua `bind-not-state` com o hint original verdadeiro; (iii) variável de `@for` continua erro; (iv) `bind=v.campo` com `v: binding` se comporta como no runtime (se o runtime não suportar caminho, mantenha erro e diga); (v) os trechos reais de B09#0/#1 (componente com `email: binding`/`emailVal: binding`) deixam de gerar `bind-not-state`. Atualize **somente** as expectativas que fixavam o hint/limitação errados e liste-as.
6. **Verificação**: `npm run typecheck`, `npx vitest run` completo (contagens antes/depois), guarda de `core.txt` ≤ 4000 tokens, `npm run check:bundle` (sem subir limites). Reavalie offline as 6 células do Neon e mostre a 1ª rodada **antes × depois desta correção** (esperado: B09#0 e B09#1 perdem o `bind-not-state`; reporte o que mais restar). Prove que a classificação dos pilotos anteriores (4 cenários, 50 gerações, Sonnet ×2) não mudou. Atualize em `docs/phase-2.7.6.8/report.md` **apenas** a seção da Tarefa B, a tabela do Neon e a seção 6 (a proposta vira "implementada"). 

## Limites
Só `packages/runtime/src/validate.ts`, `docs/ai/src/modules/composition.md`, os gerados, testes e o relatório. Nada de mudança de linguagem além de aceitar o que o runtime já aceita. Não toque em `benchmarks/ai-harness/results/*`. **Complete this phase only.** Informe o hash do commit e termine com `git status` limpo em relação ao que você criou.
