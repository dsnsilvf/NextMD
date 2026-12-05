# Desempenho de runtime (Fase 2.7.1) — documentos de estresse A–G

Ambiente: Node v26.13.1, Linux (CachyOS), máquina de desenvolvimento, **sem isolar a máquina** (outros processos ativos). Método: `benchmarks/phase27-perf.ts` — 5 aquecimentos + 30 execuções por medida, mediana e p90; 3 rodadas independentes (`benchmarks/results/phase271-perf-stress-r_*.json`). Frio vs. quente: as medidas são **quentes** (após aquecimento); não há medida de carga fria nem de navegador nesta rodada.

| documento | bytes | parse (ms, mediana das 3 rodadas) | compile | resolve (1º render) | heap/100 runtimes (MB) |
|---|---:|---:|---:|---:|---:|
| A-financial | 1016 | 0.157 (min 0.154, máx 0.161) | 0.226 | 0.338 | 0.27 |
| B-messaging | 1159 | 0.211 (min 0.191, máx 0.225) | 0.480 | 0.563 | 1.08 |
| C-editorial | 844 | 0.065 (min 0.064, máx 0.068) | 0.162 | 0.077 | 12.43 |
| D-devtools | 860 | 0.102 (min 0.075, máx 0.106) | 0.261 | 0.208 | -2.20 |
| E-ecommerce | 1184 | 0.121 (min 0.119, máx 0.178) | 0.332 | 0.298 | 4.35 |
| F-appshell | 832 | 0.084 (min 0.082, máx 0.084) | 0.219 | 0.207 | 1.76 |
| G-library | 1059 | 0.124 (min 0.123, máx 0.127) | 0.302 | 0.213 | -0.31 |

**Aviso sobre a coluna de heap:** há valores negativos e grandes diferenças entre documentos (coleta de lixo não determinística); a coluna **não é confiável** e não deve ser citada. Só os tempos têm variação baixa entre rodadas.

**Limites.** Isto mede parse/compilação/primeira resolução em Node, não renderização, layout nem pintura no navegador. Não é comparável com a série da 2.6/2.7 (outros documentos). Não há p95 (o script reporta mediana e p90).
