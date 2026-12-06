# Fase 2.7.6.3.4 — Deduplicação de diagnósticos no harness de benchmark (O3)

Somente infraestrutura de benchmark. Nenhum código de runtime/produção, resultado histórico ou prompt congelado foi alterado; nenhuma chamada de IA; o benchmark real não foi iniciado.

## 1. Reprodução
O harness fazia `[...inst.diagnostics, ...inst.runtime.render().diagnostics]`. A criação (`host.create`) traz o diagnóstico do validador (com hint); o `render()` traz o mesmo problema, no mesmo intervalo de código, reescrito e muitas vezes sem hint. Exemplos (`repro.mts`):
| Documento | Antes | Depois |
|---|---|---|
| `@row(justify=space-between)` | 3: `undefined-variable` "space" ×2 (criação com hint + render sem hint) e "between" | 2: "space" (com hint) e "between" (colunas 14 e 20, ambos mantidos) |
| `e.contains("@")` | 2: `unknown-method` com hint + versão de render sem hint e com outra redação | 1, com o hint do validador |
| `justify="space-between"` | 2 `bad-style-value` idênticos | 1 |

## 2. Implementação (`benchmarks/ai-harness/diagnostics.ts`, novo)
- Cada diagnóstico do render é **pareado um a um** com um da criação de mesmo `code` e mesmo intervalo (linha/coluna início e fim). Ocorrências do mesmo código em intervalos diferentes nunca se fundem; dois achados reais no mesmo intervalo relatados pelos dois lados continuam dois.
- Fica o **mais completo**: com hint > maior severidade > redação do validador. O hint nunca é perdido (copiado do outro lado se faltar) e a severidade nunca é rebaixada.
- Ordem **determinística**: posição no código-fonte, depois `code`, depois mensagem; independe da ordem de entrada. Efeito colateral aceito: o prompt de reparo, que usa os 8 primeiros erros, passa a mostrar os primeiros do código-fonte.
- Diagnóstico sem intervalo nunca é fundido. `collectDiagnosticsRaw` (concatenação antiga) existe só para o antes/depois.
- Usado em `run.ts` (`checkNextMD`, `warningsOf`), `lab/grade.ts` e `regrade.ts`. As sondas de investigação (`investigate/*`), visual e stress não foram tocadas.

## 3. Contagens (195 documentos gerados por IA, já armazenados; `compare.mts`)
| | Antes | Depois |
|---|---:|---:|
| diagnósticos não-info | 603 | **541** (−62; 33 documentos com duplicata) |
| erros | 286 | **266** |
| classificação "limpo" (zero × não-zero) alterada | — | **0 documentos** |
| flag "tem erro" alterada | — | **0 documentos** |
| pares (código, intervalo) perdidos | — | **0** |
| hints perdidos | — | **0** |
Entre os 50 documentos da rodada 2.7.3: B04#3 6→4, B05#0 11→6, B08#0 21→13, B08#1 49→46, B09#1 6→3, B10#0 18→14. Códigos mais afetados: `unknown-prop` (127 ocorrências brutas), `bad-prop` (50), `bad-style-value` (28), `render-error` (24), `unknown-component` (17), `unknown-function` (16).

## 4. Testes (`tests/harness-diagnostics.test.ts`, 23, offline)
Unitários (pareamento, hint, severidade, intervalos distintos, um a um, códigos diferentes, sem intervalo, imutabilidade, ordem determinística), exemplos ao vivo, 7 documentos gravados com contagens fixadas, invariantes sobre os 50 documentos gravados (nada perdido, contagem nunca cresce), **classificação de primeira passada inalterada nos 50**, e `warningsOf`/`runCell` com contagem deduplicada e determinística.

## 5. Resultados
vitest: 124 arquivos, 2026 testes verdes; tsc 0 erros; nenhum código de bundle foi tocado (orçamentos inalterados). Navegadores não reexecutados (nada de renderização mudou). A classificação "limpo" (`firstTryPass`) depende só de zero × não-zero de erros e avisos, portanto não muda; apenas o número `warnings` por célula (e `warningsCodes`) fica exato.

## 6. Limitações
- **Mesmo problema com códigos diferentes não é fundido** (cascata como `unknown-component` + `render-error` no mesmo ponto): são códigos distintos e fundir exigiria um mapa de cascatas; fica para a fase de verificação de requisitos.
- A chave é código + intervalo: dois diagnósticos legítimos de mesmo código e intervalo só são tratados corretamente porque o pareamento é um a um.
- Resultados históricos armazenados mantêm as contagens antigas por desenho; só novas execuções e reavaliações offline usam a contagem exata.
- As sondas `investigate/*`, `stress` e `visual` ainda concatenam sem deduplicar.
