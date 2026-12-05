# Geração por IA em NextMD — resultado PRELIMINAR (Fase 2.7.1)

Run: `benchmarks/ai-harness/results/run-1796471125898.json` (saídas brutas incluídas); regrade estrito: `benchmarks/ai-harness/results/regrade/regrade.json` (`regrade.ts`, sem novas chamadas).

**Configuração.** Modelo `sonnet` via `claude -p` (login do dono, ferramentas desligadas, temperatura padrão do CLI — **não fixada**), só NextMD, prompt = `docs/ai/llms.txt` + briefing do cenário, B01–B04, 3 amostras por cenário, 1 rodada de reparo. 12 gerações, 13 chamadas.

| critério | resultado |
|---|---|
| aprovado mecanicamente (0 erros + textos exigidos) | 12/12 |
| de primeira (sem reparo) | 11/12 (B04#0 precisou de 1 reparo) |
| **aprovado limpo** (além disso, 0 avisos) | 10/12 — B03#2: 4× `unknown-prop`; B04#0: 3× `bad-style-value` |
| tokens de saída (mediana por cenário) | B01 ≈ 121, B02 ≈ 520, B03 ≈ 1.220–1.490, B04 ≈ 1.550–3.330 |

**Distância visual** (pixelmatch, % de pixels diferentes sobre a área comum, 1440×900, contra a referência HTML+CSS): B01 0,22 · B02 1,9–2,1 · B03 2,5–2,6 · B04 2,3–2,8 (as referências NextMD escritas à mão: 0,16 · 1,52 · 2,08 · 3,57). **Esta métrica é fraca**: páginas com fundo/tema iguais já pontuam baixo e ela não mede hierarquia, espaçamento nem tipografia; não foi revisada por humanos. Não a cite como "fidelidade".

## O que NÃO se pode concluir
* Que a IA gera boas interfaces em NextMD (12 amostras, um modelo, um dia, cenários relativamente simples).
* Que NextMD é mais eficiente que outra tecnologia: **nenhuma outra tecnologia foi gerada** (o runner só valida NextMD).
* Custo real: os tokens de entrada (~19,5 mil/chamada) incluem o prompt-base do Claude Code e não são o custo de gerar com `llms.txt` sozinho; só a saída é comparável.
* Independência: o agente que construiu o repositório não avaliou nada; mas o modelo gerador é da mesma família do assistente de desenvolvimento, e o conjunto de cenários e a referência foram escritos pelo mesmo agente.

Próximo passo, se se quiser algo conclusivo: ≥ 5 amostras por célula, várias tecnologias com verificação equivalente, temperatura fixa (API), revisão visual cega por humanos.
