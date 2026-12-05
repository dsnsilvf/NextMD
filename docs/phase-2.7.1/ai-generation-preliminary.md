# Geração por IA — resultado PRELIMINAR, rodada 2 (Fase 2.7.1)

Run: `benchmarks/ai-harness/results/run-*.json` (saídas brutas) + `results/regrade/regrade.json` (regrade estrito, sem novas chamadas). A rodada 1 (B01–B04, 12 gerações) está no commit anterior deste arquivo e foi **substituída** por esta.

**Configuração.** Modelo `sonnet` via `claude -p` (login do dono, ferramentas desligadas, temperatura do CLI **não fixada**), B01–B10, até 5 amostras por célula, 1 rodada de reparo, teto de 140 chamadas (o teto cortou o HTML do B10 em 1 amostra). NextMD recebe `docs/ai/llms.txt`; HTML não recebe referência. 50 gerações NextMD, 46 HTML.

**Critério estrito (NextMD):** passa = 0 erros e todos os textos exigidos no render; *limpo* = além disso 0 avisos; um aviso força rodada de reparo. **HTML:** textos exigidos presentes no texto visível; não existe diagnóstico em HTML, então a checagem é **mais frouxa** que a do NextMD.

| | NextMD | HTML |
|---|---|---|
| gerações | 50 | 46 |
| passaram | 49 | 41 |
| limpas | 42 | 41 |
| de primeira | 22 | 31 |

| cenário | NextMD n | passou | limpo | de 1ª | rodadas médias | saída med. | warnings (códigos) | dist. visual vs ref. NextMD (%) | HTML n | passou | de 1ª | rodadas médias | saída med. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B01 | 5 | 5 | 5 | 5 | 1.0 | 121 | - | 0.2–0.2 | 5 | 5 | 5 | 1.0 | 769 |
| B02 | 5 | 5 | 5 | 3 | 1.4 | 566 | - | 1.2–2.9 | 5 | 5 | 5 | 1.0 | 1255 |
| B03 | 5 | 5 | 5 | 4 | 1.2 | 1210 | - | 2.0–2.4 | 5 | 5 | 5 | 1.0 | 2890 |
| B04 | 5 | 5 | 4 | 3 | 1.4 | 1767 | bad-style-value | 3.2–3.8 | 5 | 5 | 5 | 1.0 | 3705 |
| B05 | 5 | 5 | 4 | 1 | 1.8 | 2956 | invalid-child | 1.5–4.2 | 5 | 5 | 0 | 2.0 | 5872 |
| B06 | 5 | 5 | 5 | 1 | 1.8 | 2711 | - | 18.1–20.2 | 5 | 5 | 0 | 2.0 | 6695 |
| B07 | 5 | 5 | 5 | 5 | 1.0 | 883 | - | 1.4–1.4 | 5 | 5 | 5 | 1.0 | 2080 |
| B08 | 5 | 5 | 2 | 0 | 2.0 | 3109 | bad-prop,unknown-prop | 90.3–94.0 | 5 | 0 | 0 | 2.0 | 9621 |
| B09 | 5 | 5 | 5 | 0 | 2.0 | 3220 | - | 16.3–48.2 | 5 | 5 | 5 | 1.0 | 2962 |
| B10 | 5 | 4 | 2 | 0 | 2.0 | 4547 | bad-prop,invalid-color,unknown-prop | 1.6–3.3 | 1 | 1 | 1 | 1.0 | 4457 |

Distância visual = pixelmatch (limiar 0,15) contra a referência NextMD escrita à mão, 1440×900. **Métrica fraca** (fundos iguais pontuam baixo; não mede hierarquia/espaçamento/tipografia; sem revisão humana). Só NextMD foi renderizado e comparado; as saídas HTML não foram renderizadas.

## O que NÃO se pode concluir
* Superioridade de qualquer tecnologia. Os dois lados usam checagens de rigor diferente, o HTML sem referência e o NextMD com ~19 mil tokens de referência por chamada.
* Qualidade visual das páginas. Um modelo, um dia, N=5, cenários e referências escritos pelo mesmo agente que construiu o repositório.
* Custo: tokens de entrada incluem o prompt-base do Claude Code; só a saída é comparável, e a saída maior do HTML inclui CSS inline que o NextMD obtém do tema.
* B08 (geometria): o HTML falhou em todas as amostras e o NextMD passou mas raramente limpo; pode refletir o briefing/textos exigidos tanto quanto a tecnologia.

Achados úteis para o projeto: ver os códigos de aviso na tabela (o que a IA erra no NextMD) e B06/B10 (textos de UI em português; conteúdo em modal fechado).
