# Fase 2.7.6.2.3 — Aplicabilidade das propriedades de gráfico (D4)

## 1. D4 recuperado e verificado
D4 (2.7.6.1): opções do esquema compartilhado `chartOpts` anunciadas para tipos que não as desenham — **52 por superfície** (bar 4, line 2, area 2, donut 12, pie 13, scatter 10, radar 9). Reproduzido com `docs/phase-2.7.6.2.3/advertised.mts` (somente leitura): antes, **218 ocorrências em 7 superfícies** (`llms.txt` 2, `core.txt` 6, `complete.txt` 52, `modules/charts.txt` 52, `ai-reference.txt` 52, `components.md` 52; o catálogo, 2). Depois: **0** (`advertised-after.json`).

Cada uma das 52 foi verificada contra registro, validador, renderizador e diagnóstico, com 22 valores de opção × 7 tipos × corpos de série única e múltipla (sonda gravada como teste permanente). Resultado: **registro** aceita as 52 (esquema compartilhado, de propósito); **validador** não emite erro/aviso; **renderizador** não muda o HTML em nenhuma das 52; **diagnóstico** `info: inapplicable-prop` existe para as 52 nomeadas — nenhuma classificação errada, nenhuma opção aplicável sem efeito, nenhum falso positivo.

## 2. Matriz de aplicabilidade (✓ desenha · — ignora)
| opção | bar | line | area | donut | pie | scatter | radar |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| `aspect`, `height` | ✓ | ✓ | ✓ | — | — | ✓ | ✓ |
| `grid`, `axes` | ✓ | ✓ | ✓ | — | — | ✓ | ✓ |
| `ymin`, `ymax`, `ticks`, `gradient`, `labels` | ✓ | ✓ | ✓ | — | — | — | — |
| `radius` | ✓ | — | — | — | — | — | — |
| `markers`, `curve` | — | ✓ | ✓ | — | — | — | — |
| `stroke` | — | ✓ | ✓ | ✓ | — | — | ✓ |
| `legend` | — | — | — | ✓ | ✓ | — | — |
Sempre aplicáveis: `title data format color colors tooltip`; `xlabel ylabel yscale` só em bar/line/area (esquema já restrito).

## 3. Classificação
Nenhuma das 52 é defeito de implementação ou de metadado do runtime: são **limitações intencionais do tipo** (donut/pie sem eixos, grade, pontos ou domínio; scatter/radar sem domínio fixo etc.), já comprovadas na 2.7.5.1.1. O defeito era de **documentação gerada** (assinaturas/tabelas listavam o esquema inteiro) e de **diagnóstico impreciso**:
| Achado | Classe | Correção |
|---|---|---|
| 52 × 6 superfícies anunciando opções ignoradas | documentação incorreta | geradores (`catalog.ts`, `gen-ai-v2.ts`, `gen-ai-reference.ts`, `gen-docs.ts`) filtram por `CHART_INAPPLICABLE` (fonte única); `components.md` omite as linhas e acrescenta “aceitas mas **não desenhadas**: …” |
| `height` posicional em `@chart.donut/pie("T", 300)` ignorado **em silêncio** (só a forma nomeada era avisada) | defeito de diagnóstico | `resolve.ts` mapeia argumentos posicionais ao nome da prop |
| Mensagem “has no use for … (shared options)” sem ação | diagnóstico não acionável | nova: `@chart.bar does not draw "curve": it has no effect here and is ignored` + dica: quem desenha (`@chart.line, @chart.area`) e o que o tipo desenha |
| `unknown-prop` em gráfico sugeria, em “Properties:”, opções que o tipo ignora | dica enganosa | `validate.ts` filtra a lista |
| Prosa/Core/catálogo não diziam que opções variam por tipo | documentação incompleta | linha **gerada** `describeChartApplicability()` no catálogo, Core (marcador `<<chart-kinds>>` no `core-head`), `complete`, módulo de gráficos e guide: “curve markers: line area · stroke: line area donut radar · legend: donut pie · radius: bar · …” |

## 4. Compatibilidade
Nada passou a erro/aviso: severidade continua `info`; documentos antigos com qualquer opção ignorada compilam sem erros ou avisos (teste). O único comportamento novo observável é um `info` adicional para a forma posicional de donut/pie. Registro/esquema e renderizador intocados; nenhuma funcionalidade nova de gráfico.

## 5. Testes e resultados
`tests/chart-applicability.test.tsx` (16): esquema totalmente classificado (opção nova não passa sem classificação); por tipo, “desenhada ⇔ fora da tabela” (efeito no HTML, diagnóstico dito e sem avisos); 52 entradas reais; diagnóstico (mensagem, dica, posicional, `unknown-prop`, compat); nenhuma superfície gerada anuncia opção ignorada; linha de aplicabilidade presente em catálogo/Core; Core ≤ 4 000 tokens o200k (**3 570**).
`npx vitest run`: **111 arquivos, 1549 testes** passando; `tsc --noEmit` limpo; `check-bundle`: host 245,8/260 KiB, todos ok (arquivo de resultado não gravado).
Expectativa alterada, declarada: orçamento de tamanho do catálogo em `tests/host.test.tsx` 10600 → 11000 (catálogo 10 772 B pela linha gerada).

## 6. Pendências
Nenhum bloqueio. Observações: a tabela vive em `@nextmd/runtime` (fonte única, sem mudar o esquema do registro); `info` não é exibido por todos os clientes — elevar a `warning` seria quebra de compatibilidade e ficou fora. Frozen benchmarks, snapshot e prompts históricos intocados. Fase 2.7.6.2.4 não iniciada.
