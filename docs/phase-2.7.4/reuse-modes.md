# Modos de reutilização (A standalone · B ambiente compartilhado · C design system)

**Experimento sintético, não de IA:** documentos reais, todos compilados com 0 erros/0 avisos, contados com `@nextmd/tokens` (o200k, proxy; não é Claude). Cenário: grade de cartões de métrica (3 e 6 cartões). **Visual não foi comparado pixel a pixel**: as variantes usam o mesmo `@card/@column/@caption/@heading`; a variante inline define borda/fundo/raio diretamente, as demais via `@style(stat)` — equivalência visual é uma suposição não verificada por captura.

## Custo por documento (6 cartões) e custo do ambiente
| modo | documento | ambiente (uma vez) |
|---|---:|---:|
| A-standalone-inline | 401 | 0 |
| A-standalone-component | 233 | 0 |
| B-shared-theme | 299 | 60 |
| C-design-system | 119 | 114 |

## Total acumulado (ambiente + N documentos de 6 cartões)
| modo | N=1 | N=2 | N=5 | N=10 | N=25 |
|---|---:|---:|---:|---:|---:|
| A-standalone-inline | 401 | 802 | 2005 | 4010 | 10025 |
| A-standalone-component | 233 | 466 | 1165 | 2330 | 5825 |
| B-shared-theme | 359 | 658 | 1555 | 3050 | 7535 |
| C-design-system | 233 | 352 | 709 | 1304 | 3089 |

Ponto de equilíbrio: C (design system) já empata com A-component em **N=1** neste exemplo porque o ambiente (114 tokens) é menor que a economia por documento; com ambientes grandes (um design system real tem dezenas de componentes) o equilíbrio desloca-se para N maior — **não medido**. O custo de *dizer à IA* o ambiente está incluído; o custo da **Core Reference** (3.163 tokens) é comum a todos os modos e não está somado.

## Custo de mudança global (trocar a cor primária)
| modo | tokens do patch | reescrita completa |
|---|---:|---:|
| A-standalone-inline | 144 | 401 |
| A-standalone-component / B / C (theme token) | 9 | 60 |

Um token de tema altera todos os usos com 1 linha; com estilos repetidos em linha o patch toca todas as ocorrências. Resultado esperado e confirmado numericamente, mas **sintético**.

Dados: `docs/phase-2.7.4/reuse-modes.json`; código: `benchmarks/reuse-modes.mts`.
