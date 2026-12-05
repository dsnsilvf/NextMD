# Pré-registro — critérios fixados ANTES de qualquer chamada a modelo (Fase 2.7.4.2)

Data de fixação: antes de qualquer chamada paga (nenhuma foi feita). **Honestidade sobre o que já era conhecido:** os resultados offline (tokenização, equivalência, testes) já existiam quando este arquivo foi escrito; os critérios abaixo reproduzem o §20 da especificação do responsável e só **operacionalizam** definições. Não serão alterados depois de ver resultados de modelo.

## Definições (fixas)
* **Primeira tentativa limpa (`clean`)** = sintaxe válida ∧ semântica válida (sem erro de produção nem diagnóstico UNKNOWN_*/INVALID_*/DUPLICATE_*) ∧ conforme ao perfil (sem PROFILE_NAME/MISSING_QUOTES/LEGACY_VALUE) ∧ sem avisos de produção ∧ tarefa satisfeita (predicado determinístico sobre a saída resolvida, incluindo interação nos cenários S5/S6/H1–H3).
* **Falha silenciosa** = tudo acima válido, mas a tarefa não é satisfeita.
* Documentos originais são guardados antes de qualquer transformação. Nenhum reparo, regeneração ou correção automática entra na métrica de primeira tentativa. Perfis só normalizam o que o próprio perfil define (conversão por esquema); violações de perfil **contam como falha**.
* Funcional/visual: `functional` é medido apenas onde há predicado de interação; **qualidade visual não é medida** (nunca será inferida).
* Unidade de análise: célula (cenário × amostra). Intervalos: Wilson 95% (por configuração) e Newcombe (diferença); comparação pareada por (cenário, amostra) com contagens discordantes. **Nenhuma afirmação de significância estatística será feita** com n ≤ 36 por braço.

## Critérios (do §20 da especificação)
* **Human (B)** é "promissor" se: (i) taxa de `clean` de B − A ≥ ~15 pontos percentuais, lida junto com contagens e intervalo; (ii) redução de erros de nomenclatura/literal em relação a A; (iii) nenhuma regressão crítica de segurança ou semântica.
* **Compact (C)** é "promissor" se: (i) ≥ ~10% menos tokens **nos documentos gerados** que B; (ii) sem queda material de `clean` (queda de ~5 pp = preocupação, não margem de não inferioridade); (iii) menor consumo total (incluindo falhas) que B.
* **Arquitetura**: divergência semântica zero nos fixtures; segurança zero regressões; round-trip sem perda; sem parser/runtime duplicado; sem remoção de capacidades. Isto só estabelece **viabilidade**.

## Mapeamento para a matriz de decisão (fixo)
| resultado | condição |
|---|---|
| GO — Dual | B e C promissores e custo arquitetural aceitável |
| GO — Human only | B promissor, C não |
| GO — Selective | B não promissor como pacote, mas melhorias isoladas (ablação/offline) comprovam valor |
| CONDITIONAL GO | sinal B − A entre ~+5 e ~+15 pp, ou intervalo cobre 0 com melhoria nas categorias de erro-alvo; ou **qualquer perfil sem teste com modelo** |
| NO-GO | B − A ≤ 0, regressão crítica, ou premissa de benefício refutada |

## Desenho dos estágios
| estágio | conteúdo | chamadas | observação |
|---|---|---:|---|
| 1 (como especificado) | S1–S6 × {A,B,C} × 2 | 36 | `data/plan-stage1-as-specified.json` |
| 1 (recomendado) | S1–S6 × {A,B} × 3 | 36 | C fora: ver abaixo; mais poder para B − A |
| 2 (condicional) | H1–H3 × {A,B,C} × 2 | 18 | só se o estágio 1 mostrar sinal; cenários de validação **não** usados para afinar nada |
| 3 (condicional) | ablação `Q` (nomes canônicos + aspas + valores) S1–S6 × 2 | 12 | separa nomes de aspas: B − Q = nomes; Q − A = aspas+valores |
Máximo: 36 + 18 + 12 = 66 chamadas. **Por que C pode ser dispensada da rodada ao vivo:** a premissa de benefício do Compact é economia de tokens; medida offline em 14 documentos × 3 sintaxes, a diferença Compact vs Human é de ≈ −1,6% (o200k), −0,1% (cl100k), −1,6% (legacy). O critério de ≥ 10% **não é atingível** pelo vocabulário; a rodada ao vivo de C só poderia detectar *perda* de acerto, o que não mudaria a decisão. Se o responsável preferir a execução exatamente como especificada, o comando está em `data/plan-stage1-as-specified.json`.

## Condições de parada
Teto de chamadas (`--max-calls`), 3 falhas consecutivas do provedor, ou interrupção do responsável. Cada chamada concluída já está no disco; a retomada com o mesmo `--run-id` não repete chamadas. O consumo de cota da conta **não é legível** pela ferramenta: o limite é um teto de chamadas definido pelo responsável.
