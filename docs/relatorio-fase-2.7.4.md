# NextMD — Fase 2.7.4: AI Authoring & Token Efficiency (relatório)

Branch `phase-2.7.4-authoring-efficiency` (a partir de `phase-2.7.3-component-polish`, que já contém o calendário). Nada foi publicado, mesclado ou implantado; sem push.

## 0. Resumo honesto
**Entregue e verificado:** encerramento da 2.7.3 (calendário integrado, orçamentos novos aplicados), auditoria de tokens, análise causal das falhas de geração a partir dos dados brutos, diagnósticos acionáveis, **Core Reference de 3.163 tokens** (meta ≤4.000) + 11 módulos + referência completa, todos **gerados do registro e validados pelo compilador**, medição sintética dos modos A/B/C, harness atualizado, CLI com formato compacto para agentes, **kit de autoria independente verificado em diretório limpo**, ADRs.
**Benchmark com IA:** executado parcialmente após sua autorização (interrompido por uso) — **a meta de 85% na primeira tentativa não foi atingida (56–63%)**; **Não feito / pendente:** tokenizador oficial Claude não executado; **nenhuma mudança de sintaxe** (decisão fundamentada, ADR-2.7.4-1); expressões/interpolação e edição incremental estrutural não foram alteradas.

## 1. Estado inicial e final
| item | inicial (fim da 2.7.3) | final (2.7.4) |
|---|---|---|
| testes Vitest | 1.050 | **1.063** (97 arquivos; +13: diagnósticos de autoria 9, referências de IA 4) |
| navegadores reais | 205/205 Chromium · 204+1 skip Firefox · 204+1 skip WebKit | **idêntico** (205 · 204+1 · 204+1) |
| fuzz (2000) | 28 testes | 28 testes verdes |
| `npm run ci` | verde | verde |

## 2. Integração do calendário e encerramento da 2.7.3
* O calendário (commit `e3f555f`) foi integrado **na 2.7.3**, com sua autorização “+1 KiB” (host 241 / agregado confiável 249), depois de corte de Home/End e do ícone de calendário para caber; revisado: ARIA (`dialog`/`grid`/`gridcell`), teclado, nomes por `Intl`, sem HTML injetado, popup contido na superfície, **teste real nos 3 motores**. Sem nova dependência.
* **Contagem de componentes auditados** (inconsistência apontada): 154 no registro = **23 não visuais + 130 capturados + 1 sem captura declarada**; dos 130, **85 inspecionados e 45 não inspecionados** (85+45=130). O relatório 2.7.3 omitia a linha “1 sem captura”; está registrada na matriz. **As 45 inspeções restantes NÃO foram feitas na 2.7.4 (parcial).**
* Custo do encerramento da 2.7.3 (calendário): host +1,2 · agregado confiável +1,2 KiB (medido na 2.7.3). Custo próprio da 2.7.4 (só strings de dica dos diagnósticos): host **+0,6** (240,7→241,3) · worker +0,5 · agregado confiável +0,6 (248,9→249,5). **Esses dois ultrapassam os limites antigos (241/249) e só cabem por causa da autorização da 2.7.4** — registrado, não escondido.

## 3. Orçamentos (KiB gzip)
| unidade | medido | limite 2.7.4 | limite 2.7.3 (referência) |
|---|---:|---:|---:|
| host | 241,3 | 260 | 241 (**acima**) |
| isolated | 14,8 | 17 | 15 |
| guest | 177,8 | 195 | 180 |
| worker | 91,5 | 100 | 92 |
| agregado isolado | 284,1 | 312 | 285 |
| agregado confiável | 249,5 | 270 | 249 (**acima**) |
| playground JS | 681,2 | 750 | 690 |
| playground CSS | 8,9 | 12 | 9 |
`check:bundle` imprime as duas colunas; histórico preservado em `benchmarks/bundle-budget.json` (`history`, `referenceLimits`). Nenhuma dependência adicionada.

## 4. Auditoria de consumo de tokens (`docs/phase-2.7.4/token-audit.md`)
Tokenizadores: o200k/cl100k (OpenAI, exatos para essas famílias, **proxy** de Claude), claudeLegacy (legado, não representa Claude atual); contagem oficial Claude **não executada**. Achado: o “~19 mil tokens de documentação” **misturava ~12 mil tokens de sobrecarga fixa do cliente** (chamadas HTML sem referência já têm mediana de entrada 12.248) com a documentação (`llms.txt` = 5.207 tokens o200k). Nenhuma abreviação foi adotada: não há evidência de que encurtar nomes economize tokens.

## 5. Documentação em camadas (`docs/ai/v2/`)
| camada | tokens (o200k) | notas |
|---|---:|---|
| Core Reference | **3.163** | sintaxe, estado, eventos, layout, formulários, tabelas, tema, exemplo; assinaturas dos 31 componentes centrais geradas do registro |
| Módulos (11) | ver `token-audit.json` | layout, components, forms, reactivity, expressions, charts, canvas, themes, composition, accessibility, host; cada um declara dependências e traz exemplos validados |
| Completa | 19.004 | core + módulos + todo o registro; `docs/components.md` (38.583) e `spec.md` preservados |
**Schema-driven:** `scripts/gen-ai-reference.ts` falha se uma lista citar componente inexistente; `tests/ai-reference.test.ts` compila todos os exemplos (0 erros/0 avisos), rejeita `@nomes` fantasmas e confere propriedades das assinaturas com o registro. O teste **já pegou 2 erros de documentação** (`sumBy` sem `list.`; nomes fantasmas). **Limite:** afirmações em prosa fora de blocos de código só são verificadas parcialmente.

## 6. Falhas de geração (`docs/phase-2.7.4/failure-analysis.md`)
Dos dados brutos 2.7.3 (50 gerações; 22 limpas de 1ª): 28 com diagnóstico. Causa mais comum é **conteúdo** (9 células, parte lacunas do próprio harness B06/B10); depois **hábitos de CSS/SVG** em formas (`bg/border/color/bw` em `@circle/@path`…, 9 células), `@polygon(points="x,y …")` (7), `@style(x) { bg: … }` em linha (6), `@canvas(w=,h=)` (6), `space-between` (5), `@use` para componente local (2). Não se aceitou propriedade arbitrária: propriedade inventada **continua diagnosticada**.

## 7. Alterações (sem mudança de sintaxe)
Diagnósticos com forma correta: dica de `fill/stroke` em vez de `bg/border` (só quando o componente tem a propriedade), `width/height` em `@canvas`, aviso do hífen (`space-between`), uso direto de componentes locais, “declarações uma por linha” em `@style/@theme`, mensagem de lista para `points`. CLI: `nextmd check --agent` (uma linha por diagnóstico: `linha:col sev código mensagem → dica`). **Não medido** se isso melhora a taxa de acerto (precisa de modelo). ADRs 2.7.4-1…4 em `docs/decisions.md`.

## 8. Reutilização A/B/C (`docs/phase-2.7.4/reuse-modes.md`) — sintético, documentos reais compilados
6 cartões de métrica: A inline 401 tokens/doc · A com `@component` 233 · B tema compartilhado 299 (+60 ambiente) · C design system 119 (+114 ambiente). Acumulado em 10 documentos: 4.010 · 2.330 · 3.050 · 1.304. Troca global de cor: patch de 144 tokens (inline) vs 9 (token de tema). **Equivalência visual entre variantes assumida, não medida por captura; custo da Core não somado; ambiente de design system real (maior) não testado.**

## 9. Benchmark da linguagem 2.7.3 → 2.7.4
Como a sintaxe não mudou, os tokens de código-fonte dos 10 cenários são **idênticos** (nenhuma melhoria alegada). A melhoria é no custo de *aprender* (Core 3.163 vs `llms.txt` 5.207, −39% proxy) e na *corrigibilidade*. Tempos de parsing/validação/renderização, memória e fidelidade visual por cenário **não foram re-medidos nesta fase** (sem mudança em parser/renderizador além de strings de dica; suítes visuais dos 3 motores seguem verdes).

## 10. Benchmark com IA — resultados PARCIAIS (autorizado por você; interrompido por limite de uso)
Sonnet via CLI (`claude-cli:sonnet`), 10 cenários × 5 amostras planejadas por configuração, 1 reparo, validador desta branch, avaliação mecânica (aviso conta como falha). **As execuções foram interrompidas a pedido (uso a 99%)**: cada configuração tem 46–47 de 50 gerações (as últimas amostras de B10 faltam). Os dados vêm dos **logs** (`benchmarks/ai-harness/results/274-partial-from-logs.json`); **as saídas brutas dos documentos não foram gravadas** (o harness só grava ao final). Contexto frio (referência inteira em toda chamada); inclui ~12 mil tokens de sobrecarga fixa do CLI na entrada.

| config | gerações | 1ª tentativa limpa | aprovadas (final) | limpas (final) | mediana entrada | mediana saída | chamadas |
|---|--:|--:|--:|--:|--:|--:|--:|
| 2.7.3 docs (llms.txt) | 46 | 26 (56%) | 45 (97%) | 41 (89%) | 19793 | 1729 | 66 |
| 2.7.4 core | 46 | 28 (60%) | 46 (100%) | 46 (100%) | 16790 | 1851 | 64 |
| 2.7.4 core+módulos | 46 | 27 (58%) | 44 (95%) | 44 (95%) | 21570 | 2022 | 65 |
| 2.7.4 completa | 47 | 29 (61%) | 46 (97%) | 46 (97%) | 41865 | 1914 | 65 |
| 2.7.4 core+design system | 46 | 29 (63%) | 42 (91%) | 42 (91%) | 17010 | 1892 | 63 |

Leitura prudente: **a 1ª tentativa limpa ficou em 56–63% em todas as configurações — a meta ≥85% NÃO foi atingida**; as diferenças entre configurações (±2–3 gerações) estão dentro do ruído com n≈46. O Core (3,2k tokens) igualou ou superou a referência antiga com ~15% menos tokens de entrada (mediana 16.790 vs 19.793) e foi a única com 100% aprovada/limpa ao final (46/46); a referência completa custa o dobro de entrada (41.865) sem ganho; core+módulos e core+design system não melhoraram (design system: 91% final — não investigado; pode ser falha do ambiente de teste ou da instrução). Tokens de raciocínio, custo financeiro, qualidade visual e equivalência funcional **não foram medidos**. A referência antiga re-executada deu 56% de 1ª tentativa (vs 44% na rodada original): variação entre rodadas é grande, o que limita qualquer comparação com a linha de base anterior.

## 11. Pacote independente (`nextmd-authoring-kit.zip`)
Core, módulos, referência completa, `schema/registry.json`, 10 exemplos validados, `bin/nextmd.mjs` (validador/formatador, `--agent`), `bin/tokens.mjs`, 10 desafios (só enunciados, **sem soluções**), README. **Verificado em diretório limpo, só Node** (10/10 exemplos `--strict` limpos, `fmt --check` ok, contador de tokens ok). **Parcial:** não inclui o renderizador visual nem captura de screenshots (exigem o monorepo/navegador).

## 12. Segurança e regressões
Nada em sandbox/worker/CSP/brokers/limites foi tocado; mudanças só em mensagens de diagnóstico, parser (apenas texto da dica), CLI e documentação. Suítes: CI completo, 3 navegadores, fuzz 2000, regressão visual e auditoria de acessibilidade verdes. Auditoria externa continua necessária.

## 13. Requisitos
| § | requisito | estado |
|---|---|---|
| 2 | auditoria/baseline, orçamentos, calendário | **concluído** (inspeções visuais restantes: **pendente**) |
| 3 | preservar qualidade | **concluído** (baselines visuais 2.7.3 intactos e verdes; sem novas capturas) |
| 4 | auditoria de tokens | **parcial** (documentação e exemplos medidos; categorias por sintaxe — diretiva/props/strings — **não** decompostas; tokenizador oficial não executado) |
| 5 | referências em camadas | **concluído** |
| 6 | schema-driven | **parcial** (assinaturas geradas e testadas; prosa manual só em parte verificada) |
| 7 | previsibilidade | **parcial** (causas analisadas, dicas implementadas; efeito não medido) |
| 8 | revisão de sintaxe | **parcial** (avaliada; decisão de não alterar, ADR) |
| 9 | compressão semântica | **parcial** (componentes/tema medidos em A/B/C; nada novo na linguagem) |
| 10 | defaults inteligentes | **pendente** |
| 11 | expressões e dados | **pendente** (interpolação em string continua dívida) |
| 12 | diagnósticos | **parcial→concluído para os padrões observados**; correções automáticas estruturadas **não** implementadas |
| 13 | edição incremental | **parcial** (só troca global de tema medida, sintética) |
| 14 | modos A/B/C | **concluído** (sintético) |
| 15 | benchmark da linguagem | **parcial** (ver §9) |
| 16 | benchmark com IA | **parcial** (46–47/50 por configuração, sem saídas brutas; sem raciocínio/custo/visual) |
| 17 | metas experimentais | Core ≤4.000: **atingida**; 1ª tentativa ≥85%: **não atingida** (56–63%); pós-reparo ≥98%: atingida só pelo Core (100%); sem avisos ≥95%: Core 100%, antiga 89% (parcial, n≈46) |
| 18 | pacote independente | **parcial** |
| 19 | experiência humana | **parcial** (formatador e round-trip existentes e verdes; sem avaliação com humanos — nenhum participante inventado) |
| 20 | segurança/regressões | **concluído** |
| 22 | relatório/ZIP | **concluído** |

## 14. Limitações
Contagens de tokens são proxy (OpenAI); sem medição por Claude; experimentos sintéticos (A/B/C) não são dados de IA; kit sem renderizador; 45 componentes ainda sem inspeção individual; B06/B10 do harness têm lacunas conhecidas.

## 15. Git
Branch `phase-2.7.4-authoring-efficiency`; commits da fase após `87e5943`. Sem push/merge/deploy. ZIPs são só repasse (ignorados pelo git).
