# Fase 2.7.6.4.1 — Calibração do piloto v2 (B02, B05, B08, B10)

**Somente testes offline.** Nenhuma chamada externa, nenhum resultado histórico alterado, nenhum código de produção (runtime/renderer/bundles) tocado. O piloto **não foi executado**.

## 1. Correção do B10 (conteúdo em elemento inicialmente oculto)
Problema: `Save` e `Cancel` do B10 vivem num `@modal` fechado. A checagem estática de texto obrigatório nunca os vê, então nem a referência passava (lacuna conhecida do v1).
Correção, sem enfraquecer o requisito:
- `HIDDEN_TEXT` (em `requirements.ts`) declara, por cenário, os textos que só aparecem depois de uma ação (`B10`: `Save`, `Cancel`, ação "New order").
- No **v2**, esses textos saem da checagem estática e viram **um requisito funcional obrigatório** `hidden-content`: pressionar "New order" e então ambos precisam estar visíveis. Um documento sem modal, ou cujo botão não abre nada, **falha** (teste).
- O prompt v2 do B10 avisa o modelo de que esses textos ficam num elemento inicialmente oculto. Nos outros cenários e no v1 essa frase não existe.
- **v1 intocado**: a referência B10 continua com `missing:Save`/`missing:Cancel` no v1 (teste).

## 2. Veredito em três estados (v2)
Cada célula traz `verdict` (e `firstPassVerdict`):
- `verified-success`: limpo **e** todos os requisitos verificáveis atendidos;
- `failed-requirements`: limpo, mas algum requisito verificável falhou (lista em `requirements.status.failedRequirements`);
- `failed-validation`: erro, aviso ou texto obrigatório ausente.
Os **requisitos obrigatórios não verificáveis** ficam à parte (`requirements.status.unverifiedMandatory`, com motivo e `coverage`): nunca contam como atendidos nem como falhos, e um `verified-success` continua listando o que não foi verificado.

## 3. Calibração (`tests/ai-pilot-calibration.test.ts`, 46 testes)
| Cenário | Referência | Incompletas testadas (limpas, mas com requisito obrigatório faltando) | Quebradas |
|---|---|---|---|
| B02 | sucesso verificado na rodada 1 (6/6) | erro de senha sem estado inválido; SSO não desabilitado; Email sem `bind` | erro de sintaxe; componente inexistente; `bind` para variável não declarada |
| B05 | sucesso verificado (5/5) | sem área de rolagem; composer sem `bind` | idem |
| B08 | sucesso verificado (7/7) | sem clip; sem sombra; sem `path` | idem |
| B10 | sucesso verificado (9/9) | botão "New order" inerte (modal nunca abre); navegação inerte | idem |
- Referências: sem nenhum diagnóstico; texto obrigatório presente; todas as asserções estruturais e funcionais atendidas.
- Incompletas: `warningsOf` vazio e checagem estática de texto OK (o v1 as aceitaria), mas `failedRequirements` é exatamente o esperado e `verdict = failed-requirements`.
- Quebradas: `failed-validation`; nunca sucesso.
- **Reparo**: para um documento limpo com requisito faltando, a rodada 1 **não termina com sucesso**: o v2 dispara reparo, o prompt traz `Requirements of the task that the document does not meet yet:` com o texto do requisito e `Problems found: none reported by the validator`, nenhuma linha da referência vaza, e a célula só vira sucesso na rodada 2 quando o modelo corrige. Se nunca corrige, termina `failed-requirements` após 3 chamadas.
- **Determinismo**: avaliar duas vezes e em ordem inversa produz relatórios idênticos byte a byte.
- **v1 preservado**: para B02, B05, B08 todas as fixtures dão os mesmos `firstTryPass`, `warnings` e `errors` em v1 e v2; o B10 muda apenas nos textos ocultos. Nas 50 gerações armazenadas, v1 e v2 coincidem (B10 só na parte dos textos ocultos). O prompt de reparo v1 continua idêntico byte a byte ao histórico.

## 4. Cobertura da verificação (pilot)
| Cenário | Estruturais | Funcionais | Não verificáveis | Cobertura |
|---|---:|---:|---:|---:|
| B02 | 4 | 2 | 2 (fidelidade visual; padding mobile) | 75% |
| B05 | 4 | 1 | 2 (fidelidade visual; painéis tablet/mobile) | 71% |
| B08 | 7 | 0 | 3 (qualidade da composição; escala com o viewport; hit-testing) | 70% |
| B10 | 7 | 2 (navegação; conteúdo oculto) | 3 (fidelidade visual; geometria do sparkline; layouts aninhados) | 75% |
Cobertura = verificáveis ÷ (verificáveis + não verificáveis). Um sucesso diz respeito só à parte verificável.

## 5. Estimativa atualizada do piloto
Claude Sonnet 5.5, 2 amostras por cenário (8 células), no máximo 2 reparos, teto de 24 chamadas, `core.txt` + módulos automáticos, protocolo v2, temperatura 0. Os prompts abaixo vêm do **runner real** com um provedor que só grava (formato e crescimento exatos).
| Cenário | Módulos | Prompt 1 | Prompt reparo 1 | Prompt reparo 2 | Saída por chamada (central) | Chamadas esperadas | Entrada esperada | Saída esperada |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| B02 | forms, reactivity | 6 738 | 7 229 | 7 721 | 424 | 5 | 35 656 | 2 120 |
| B05 | layout, reactivity, forms | 7 603 | 8 789 | 9 975 | 1 010 | 5 | 42 760 | 5 051 |
| B08 | canvas | 7 849 | 9 293 | 10 737 | 926 | 5 | 45 021 | 4 631 |
| B10 | layout, components, reactivity | 6 583 | 8 320 | 10 057 | 1 493 | 5 | 39 863 | 7 465 |
| **Total** | | | | | | **mín. 8 · esperado ≈ 20 · máx. 24** | **≈ 163 mil (máx. ≈ 202 mil)** | **≈ 19 mil (máx. central ≈ 23 mil; alto ≈ 46 mil; teto duro 144 mil)** |
Premissas: probabilidade de falhar o sucesso na rodada 1 = 100% (prior das gerações armazenadas, geradas com um enunciado pior); chance de a 1ª reparação também falhar assumida em 50%; a saída central usa o maior entre a média armazenada e a solução de referência; tokens pelo tokenizador legado da Anthropic (aproximação; o arquivo de resultado grava o uso real do provedor). Não calculei dinheiro: aplique a tarifa do Sonnet 5.5 aos totais. O limite de 24 chamadas nunca trunca o piloto (a guarda do runner reserva 3 chamadas por célula; 7 células × 3 = 21 ainda deixa a 8ª começar).

## 6. Comando final (NÃO executado; aguarda sua autorização explícita)
```
ANTHROPIC_API_KEY=<sua chave> npx tsx benchmarks/ai-harness/run.ts --run --provider=api --model=claude-sonnet-5-5 --protocol=2 --samples=2 --repairs=2 --scenarios=B02,B05,B08,B10 --reference=docs/ai/v2/core.txt --modules=auto --max-calls=24 --label=pilot-v2
```
Grava `benchmarks/ai-harness/results/run-<timestamp>.json` com `protocol: "bench-protocol-2"`, as saídas brutas, o uso de tokens do provedor e, por célula, `verdict`, `firstPassVerdict`, `requirements.status`.

## 7. Limitações
- Os requisitos medem presença e comportamento básico, não correção semântica nem aparência (cobertura de 70% a 75% nos quatro cenários).
- Requisitos B10 `navigation-switches` e `hidden-content` dependem de rótulos ("Orders", "New order") que o enunciado v2 menciona via manifesto; um modelo que renomeie esses rótulos falha o requisito sem estar errado. Mantive assim porque são os rótulos obrigatórios do manifesto (`requiredText` inclui "New order" e "Orders").
- Com n=2 o piloto valida o protocolo e a calibração dos requisitos; não permite estimar taxas.

## 8. Verificação
vitest: 128 arquivos, 2123 testes verdes; tsc 0 erros; nenhum código de bundle tocado (orçamentos inalterados). Navegadores não reexecutados (nenhuma renderização mudou).
