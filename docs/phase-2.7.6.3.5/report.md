# Fase 2.7.6.3.5 — Verificação estruturada de requisitos no harness

Somente infraestrutura de benchmark; nenhum runtime, prompt congelado, manifesto ou resultado histórico alterado; sem IA; benchmark real não iniciado.

## O que mudou
- `benchmarks/ai-harness/requirements.ts` (novo): 5–9 requisitos verificáveis por cenário B01–B10, tirados do manifesto (`design`, `requirements`, `interactive`, `minSvgs`, `responsive`), checados sobre a **estrutura do código** (AST) e a **saída renderizada** (contagem = maior entre ocorrências no código e elementos realmente renderizados, para que um `@for` valha por N). Só presença de recursos, nunca gosto ou pixels.
- `run.ts`: cada célula `nextmd` ganha `requirements` (total, atendidos, não atendidos, primeira tentativa, `silentFailure`, `firstTrySilentFailure`). **Somente relatório**: `pass`, `firstTryPass` e `cleanPass` continuam idênticos, então resultados novos e antigos são comparáveis. Os requisitos não entram no prompt de reparo.

## Evidência (offline, 50 gerações da rodada 2.7.3)
Das 20 gerações que o harness antigo considerava limpas (sem erro/aviso, texto presente), **13 (65%) omitem algum recurso pedido**. Exemplos conferidos à mão: B01#0 sem ícone; B02#0 com o botão SSO não desabilitado e o erro de senha só após o envio; B07#0 só com `switch` (sem checkbox) e sem mensagem de validação. Contando também a rodada parcial: 62 documentos, 30 limpos, 21 silenciosos.

## Calibração
As referências B01–B06, B08 e B10 atendem a todos os requisitos. **B07 e B09 não**: a referência B07 não tem componente reutilizável, e a B09 omite `variant` ×3, input com erro, badge e componente próprio, que o manifesto pede. Isso fica fixado em teste como lacuna da referência (não foi "ajustado" para passar).

## Testes
`tests/ai-requirements.test.ts` (21): tabelas, falseabilidade (documento vazio atende 0), calibração das referências, "acrescentar o recurso troca só aquele requisito", casos gravados, contagens fixadas das 50 gerações (50/20/19/13) e integração com `runCell` (classificação inalterada; primeira tentativa separada da final; html sem o campo).

## Limitações
Os predicados medem presença, não correção semântica (um `disabled` pode estar no botão errado). Os requisitos são derivados de manifestos em prosa, por isso as referências B07 e B09 mostram que a prosa e os exemplos nem sempre coincidem. Decidir se requisitos devem entrar em `pass` ou no reparo é decisão de protocolo para o benchmark real.
