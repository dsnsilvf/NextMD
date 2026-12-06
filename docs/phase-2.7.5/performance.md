# Desempenho (micro-medições, `scripts/perf-275.ts`)
Mediana de 7 repetições, uma máquina (Node 26.13.1); valores absolutos só indicam ordem de grandeza.

| operação | ms |
|---|---|
| compilar + renderizar (média, 13 fixtures) | 0,34 / documento |
| `e.includes("@")` (método) | 0,0506 |
| `str.includes(e, "@")` (namespace) | 0,0480 |
| relatório estruturado (`buildReport`) | 0,61 / documento |
| formatar legível / compacto | 0,074 / 0,054 |

Conclusão: o método custa ≈5% a mais que a forma de namespace (despacho + checagem de receptor), irrelevante em escala de documento; o relatório estruturado compila e renderiza uma vez e enriquece — dentro de ~2× o custo de compilar. Dados: docs/phase-2.7.5/data/performance.json.
