# Fase 2.7.6.2.4.1 — Otimização de tamanho dos bundles

Método: mesmo `esbuild` de produção de `scripts/check-bundle.ts` (IIFE minificado, gzip nível padrão, KiB de 1024 B), com `metafile` para atribuição por arquivo (`docs/phase-2.7.6.2.4.1/composition.mts`). Cada commit foi extraído (`git archive`) e medido com a configuração idêntica. Limites não alterados.

## 1. Composição do worker (antes, 98,5 KiB gz / 305 KB minificado)
| pacote | bytes min. | % | maiores arquivos |
|---|---:|---:|---|
| runtime | 143 693 | 47,1% | `resolve.ts` 44,6K · `validate.ts` 22,7K · `runtime.ts` 12,4K · `functions.ts` 11,1K |
| core | 50 942 | 16,7% | `style.ts` 24,4K · `permissions.ts` 9,3K |
| components | 46 551 | 15,3% | `index.ts` 19,4K · `extra.ts` 12,5K (metadados do registro, em grande parte **descrições**) |
| host | 34 328 | 11,3% | `index.ts` 14,9K · `security.ts` 7,1K · **`catalog.ts` 5,0K · `a11y.ts` 2,6K · `introspect.ts` 2,0K** |
| parser / isolated | 25 255 / 4 175 | 8,3% / 1,4% | |

## 2. De onde veio o crescimento
Série do worker (gz KiB, cada commit medido igual):
| commit | worker | Δ |
|---|---:|---:|
| 2.7.6.1 (`f4a3c21`) | 94,56 | — |
| 2.7.6.2.1 (catálogo: regras, assinaturas de forma) | 95,24 | +0,68 |
| 2.7.6.2.2.1 | 95,37 | +0,13 |
| 2.7.6.2.3 (linha de aplicabilidade, tabela de gráficos) | 95,79 | +0,42 |
| **2.7.6.2.4** (diagnósticos e dicas) | **98,54** | **+2,75** |
Os “95,2 → 98,5” do relatório anterior = 2.7.6.2.1/2.2.1 → 2.7.6.2.4 (+3,3). A fase 2.7.6.2.4 acrescentou **+7 514 B minificados**: `resolve.ts` +4 110 (polígono, hints, `bare-word-text`, variantes/temas), `validate.ts` +2 044 (hints, `outside-canvas`, sugestões por contexto), `evaluate.ts` +512, `style.ts` +419, `worker.ts` +216 (canal de diagnósticos), `ast.ts`/`link.ts` +213. É texto de mensagens/dicas e lógica de diagnóstico — **necessário** (não é duplicação nem tree-shaking ineficaz). Na série, **+1,2 KiB** vieram de `catalog.ts` (2.1/2.3), código que o worker nunca executa.

## 3. Investigação (tarefa 3)
| Item | Evidência | Decisão |
|---|---|---|
| Código sem uso no worker | `Host.catalog()`, `a11y` e `introspect` são métodos de classe: o esbuild não os remove; `worker.ts` só usa `inst.runtime`, `update`, `applyPatch`, `respond`, `lock`… (protocolo sem mensagem para catálogo/a11y/introspecção) | **substituídos por stubs que lançam erro** no build do worker (−4,3 KiB) |
| Descrições do registro (docs de componente/prop/estilo/evento) | únicas leitoras: catálogo, completions, introspecção (fora do worker) e **uma** mensagem de runtime (`bad-prop` de propriedade `array`) | removidas do worker, **preservando as de `array`** (−6,4 KiB componentes, −1,7 KiB estilo/eventos); mesmo precedente do `stripExamples` (ADR-2.7.1-03) |
| Dependências desnecessárias | worker não inclui React/DOM; sem pacote externo relevante | nada a fazer |
| Tree-shaking ineficaz | `complete.ts` já sai do worker; só métodos de classe (acima) escapavam | tratado pelos stubs |
| Strings repetidas | hints iguais em validador/evaluate/resolve (ex.: `@state x = ""`), mas o gzip já comprime repetições; extrair constantes economizaria < 0,2 KiB e tocaria muitos pontos | **não feito** (baixo ganho/risco de refatoração) |
| Guest (178,6) e host (248,3) | guest contém `runtime` 19 KB e `core` 34 KB por dependência do renderer; host em-realm precisa de catálogo/docs | **fora do escopo**: exigiria separar o renderer do runtime (mudança arquitetural; ver §6) |

## 4. Otimizações implementadas (somente `scripts/build-guest.ts`)
`buildWorker()` usa os plugins “slim” (cortes via AST TypeScript nos literais de descrição; stubs dos três módulos host-only). Nenhum código-fonte de runtime/host/segurança foi alterado; o build antigo permanece disponível como `buildWorkerFull()` (referência dos testes). Nada foi movido entre fronteiras de isolamento.

## 5. Antes × depois (mesma configuração; builds frescos de produção)
| unidade | antes | depois | limite |
|---|---:|---:|---:|
| host | 248,3 | 248,3 | 260 |
| isolated | 14,9 | 14,9 | 17 |
| guest (JS+CSS) | 178,6 | 178,6 | 195 |
| **worker** | **98,5** | **86,0** (−12,5) | 100 |
| agregado não confiável | 292,0 | 279,6 | 312 |
| agregado confiável | 256,5 | 256,5 | 270 |
| playground JS (embute o worker) | 695,5 | 683,0 | 750 |
| playground CSS | 8,9 | 8,9 | 12 |
Folga do worker: 1,5 → **14,0 KiB** (meta ≥ 5 KiB atingida). O “681,2” do relatório anterior vinha de um `dist` do playground defasado; aqui ambos os lados foram reconstruídos.

## 6. Testes e limitações
`tests/bundle-slim.test.ts` (3): folga ≥ 5 KiB e ganho > 8 KiB; descrições removidas e as de `array` mantidas; e **equivalência**: os dois workers (completo × slim) são executados em `new Function` com `self` simulado sobre 71 documentos (39 sondas de diagnóstico, blocos das referências, casos de `bad-prop`/tema) e as mensagens emitidas (diagnósticos com código, dica e posição + árvore resolvida) são **idênticas byte a byte**. Verificado que o teste falha se a exceção de `array` for removida. Suíte: **113 arquivos, 1587 testes** passando; `tsc` limpo.
Limitações: (a) não há navegador instalado, então as suítes reais (`NMD_BROWSER=1`) não rodaram — o risco é coberto pela equivalência em Node, não substituído por ela; (b) qualquer novo leitor de `.doc` em runtime/worker passa a exigir ajustar a exceção (o teste de equivalência o pegaria se o corpus o exercitar); (c) reduzir guest/host de forma relevante exigiria desacoplar renderer/runtime ou dividir o host em entradas — trade-off arquitetural, não implementado. Fase 2.7.6.2.5 não iniciada.
