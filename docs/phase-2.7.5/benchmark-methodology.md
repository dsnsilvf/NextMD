# Metodologia do benchmark (Fase 2.7.5)

## Pergunta
As mudanças de 2.7.5 (apelidos vivos, métodos familiares, avisos de armadilhas silenciosas, referência gerada, diagnóstico estruturado + reparo seguro) aumentam a taxa de documentos corretos de IA, ou o efeito vem só de a referência ser maior?

## Configurações (mesmo runtime e mesmas verificações de tarefa)
| | referência dada ao modelo | rodada de reparo |
|---|---|---|
| **A baseline** | A-current da 2.7.4.2 (1.949 tok o200k) | diagnósticos brutos |
| **B só-docs (controle)** | referência gerada 2.7.5 (6.409 tok) | **os mesmos** diagnósticos brutos |
| **C 2.7.5** | referência gerada 2.7.5 | diagnósticos estruturados (`linha:col código mensagem → correção`) + `fix --safe` aplicado antes da nota |

C−B isola o efeito do diagnóstico/reparo; B−A mistura conteúdo e tamanho da referência (3,3× maior) — **confundimento declarado**. A é executada sobre o runtime *novo* (não existe baseline de runtime antigo sem checkout); como o runtime só ampliou o aceito, isso favorece A no estágio 1.

## Cenários (6, realistas; briefs sem nomes de propriedade)
R1 catálogo responsivo (3/2/1 colunas) · R2 busca ao vivo (`toLowerCase().includes`) · R3 cartão de perfil estilizado · R4 formulário com validação (H3 da 2.7.4.2) · R5 gráfico de barras (H2) · R6 contador com reset. Cada um tem solução de referência canônica e armadilhas observadas que **devem** falhar na verificação (testado offline: `tests/suite275.test.ts`, 20 testes).

## Estágios
0. **Offline (feito, 0 chamadas):** validação dos cenários, replay das 24 respostas gravadas, detecção de armadilhas, tamanho de prompts.
1. **Triagem:** 6 × 3 × 2 amostras = **36 chamadas**.
2. **Holdout:** cenários novos escritos *depois* de ver o estágio 1 (não usados para ajustar nada).
3. **Eficiência de reparo:** `repairs=1`, mede rodadas e tokens até correto.

## Métricas
`taskSatisfied` (verificação funcional pós-interação), `clean` (sintaxe+semântica+sem avisos+tarefa), falhas silenciosas, nº de rodadas de reparo, tokens de entrada/saída por documento correto. Intervalos de Wilson; diferenças pareadas por (cenário, amostra). Com 12 documentos por célula só se detectam diferenças grandes — resultados são **indicativos**, não conclusivos.

## Execução e controles
`npx tsx benchmarks/ai-harness/lab/suite275-cli.ts --plan|--dry-run|--run --authorized="…"`. Modelo claude-sonnet-5-5, esforço médio, CLI (assinatura). Ordem intercalada; sessões independentes; todo resultado em disco, retomável; para após 3 falhas consecutivas do provedor; recusa sem `--authorized`. **Nenhuma chamada paga foi feita nesta fase.**
