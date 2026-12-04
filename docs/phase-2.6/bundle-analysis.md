# Análise de bundle — Phase 2.6 (proposta de orçamento; **nenhum orçamento existente foi alterado**)

Reprodução: `npm run build && npx tsx scripts/bundle-analysis.ts && npx tsx scripts/check-bundle.ts`. Medição: esbuild minificado, gzip, por ponto de entrada (`benchmarks/bundle-entries/*`, `benchmarks/results/bundle-decomposition.md`) e arquivos do build real do playground.

## Decomposição (gzip KiB)

| Componente | gzip | Conteúdo dominante |
|---|---:|---|
| Host, só núcleo (parser+runtime+components+host, sem React) | 85,5 | runtime 116K, components 46K, core 44K, host 31K, parser 23K (bytes min.) |
| Host + renderer React (in-realm: estático/trusted) | 229,8 | react-dom 205K, runtime 116K, renderer 84K, markdown-it 51K |
| Isolated, lado do host (parent + broker + protocolo) | 13,2 | core 25K, isolated 11K |
| Guest isolado (shell React + renderer + bootstrap) | 163,0 (+8,1 CSS) | react-dom 205K, renderer 84K, markdown-it 51K |
| Worker (parser + compiler + runtime + host + components) | 86,7 | runtime 116K, components 46K, core 44K |
| Playground inteiro hoje (5 chunks JS + CSS) | 658 JS / 8,3 CSS | app + labs + ambos os modos |

O orçamento antigo (361 411 B JS) media o playground de 2.5, que só tinha o modo in-realm. O playground de 2.6 entrega **os dois modos**, logo 658 KiB reflete funcionalidade nova (guest + Worker = 249 KiB), não regressão do modo anterior (índice 386 KiB ≈ 2.5 + Security/Labs + isolated parent).

## Cenários (o que cada tipo de página realmente baixa)

| Cenário | Carrega | gzip total |
|---|---|---:|
| Estático / trusted interativo (in-realm) | host + renderer | ≈ 230 (+CSS 8) |
| Interativo não confiável (isolado) | isolated-parent 13 inicial; ao montar o 1º documento: guest 163 + CSS 8 + Worker 87 (lazy, `createLazyIsolatedView`, chunks separados) | ≈ 271 (13 iniciais) |
| Mensageria com N documentos isolados | idem; guest e Worker são baixados **uma vez** e reutilizados | 271 + 0·N |

## Duplicação, tree-shaking, divisão

* **Duplicação inevitável pela fronteira de isolamento**: o guest (realm opaco) e o Worker não podem compartilhar módulos com a página do host. React/renderer/markdown-it aparecem no host in-realm e no guest; runtime/core/parser/components aparecem no host in-realm e no Worker. Compartilhar exigiria carregar código do host dentro do guest (o que enfraquece o isolamento) ou servir os mesmos módulos pela rede (o guest não tem rede, `connect-src 'none'`). **Não** foi feito.
* Um host que só usa o modo isolado **não** precisa do bundle in-realm: importa só `@nextmd/isolated` (13 KiB) e carrega guest/Worker sob demanda. Isso é o caminho de entrada recomendado para conteúdo de terceiros e já é um ponto de entrada separado.
* Tree-shaking: `react-dom` (205K min.) e `markdown-it` (51K min.) dominam o guest; não há exports mortos relevantes nos pacotes @nextmd (verificado pela composição por pacote). Redução adicional exigiria trocar markdown-it (impacto funcional) — fora do escopo sem aprovação.
* Lazy loading já aplicado: guest, Worker e Labs são chunks separados; nada disso entra no JS inicial do host isolado.
* Nada foi escondido movendo código entre chunks monitorados: os números acima somam todos os arquivos emitidos.

## Orçamentos propostos (para aprovação; `bundle-budget.json` permanece em 361 411 / 7 770)

| Orçamento independente | gzip KiB proposto | medido |
|---|---:|---:|
| Host in-realm (núcleo + renderer) | 240 | 229,8 |
| Isolated, lado do host (inicial) | 15 | 13,2 |
| Guest isolado (JS + CSS) | 180 | 171,1 |
| Worker | 92 | 86,7 |
| **Agregado — cenário não confiável interativo** (13 + 171 + 87) | 285 | 271 |
| **Agregado — cenário trusted/estático** | 248 | 238 |
| Playground completo (todos os modos + app) | 690 JS / 9 CSS | 658 / 8,3 |

Margem ≈ 5 % sobre o medido, igual à política atual. `npm run check:bundle` contra o orçamento **antigo** falha (+82 % JS) por motivo conhecido e documentado acima; a decisão de adotar os novos orçamentos é do mantenedor.
