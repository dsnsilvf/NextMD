# Fase 2.7.6.2.4.2 — Verificação do worker slim

## Correção de um erro da fase anterior
A 2.7.6.2.4.1 afirmou "sem navegador instalado". Era falso: rodei `NMD_BROWSER=1` (valor inválido). O ambiente é `NMD_BROWSER=chromium|firefox|webkit` (playwright-core, cache `~/.cache/ms-playwright`) e os três motores estão instalados. Não há bloqueio de execução.

## Resultados (navegador real, worker slim de produção)
| Motor | `tests/browser` completo |
|---|---|
| chromium | 206/206 |
| firefox | 205 + 1 skip por desenho (`skipIf(ENGINE !== 'chromium')`) |
| webkit | 205 + 1 skip por desenho |

Novo `tests/browser/slim-worker.test.ts` (8 testes × 3 motores, todos verdes): inicialização/handshake, renderização, atualização de estado, eventos (grant `events.emit:*`), bindings, diagnósticos (com `code`/`hint`/`line`/`col`), aplicação de patches, permissões e isolamento. Nenhuma regressão encontrada no worker slim; nenhum código de produção precisou mudar.

## Salvaguardas automáticas (`tests/worker-slim-guard.test.ts`, 7 testes)
Análise estática do grafo real (metafile do esbuild do worker completo + AST do TypeScript), independente do corpus de 71 documentos:
1. Só `host/src/index.ts` importa `catalog`/`a11y`/`introspect`/`complete`.
2. Dentro dele, as funções removidas só são usadas por `catalog`, `schemas`, `inspectStyle`, `accessibilityReport` (lista exata).
3. Nenhum outro arquivo alcançável pelo worker cita essas funções nem chama esses métodos.
4. `worker.ts`/`bridge.ts` não referenciam a API de ferramentas.
5. Toda leitura de `.doc` alcançável pelo worker está numa lista exata e justificada; uma nova leitura (veria `""` no slim) quebra o teste, assim como entradas obsoletas.
6. As regras do build slim continuam casando (economia > 25 KB minificados).

Verificação negativa: acrescentei temporariamente uma leitura `.doc` e uma chamada `.inspectStyle()` em `resolve.ts`; 2 testes falharam como esperado. Revertido.

## Orçamentos (KiB gz, `check-bundle` sem `--write`)
host 248.3/260 · isolated 14.9/17 · guest 178.6/195 · worker 86.0/100 · untrusted 279.6/312 · trusted 256.5/270 · playground JS 683.0/750 · CSS 8.9/12. Todos passam; nenhum limite alterado.

## Suíte completa
`vitest run`: 114 arquivos, 1594 testes verdes. `tsc --noEmit`: sem erros. Bundles reconstruídos.

## Limitações restantes
- A guarda é estática: uma dependência via acesso dinâmico (`obj[nome]`) não seria vista; o corpus de equivalência e os testes de navegador cobrem esse resto.
- Artefatos históricos de benchmark regravados pelos testes de navegador foram restaurados com git.
