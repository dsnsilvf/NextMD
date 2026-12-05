# Fase 2.7.4.1 — pacote de evidências
Relatório: `../relatorio-fase-2.7.4.1.md`. Matriz: `consistency-matrix.md`. Dados em `data/` (todos regeneráveis offline):
* `raw-diagnostics.json` ← `npx tsx benchmarks/ai-harness/investigate/dump-first.mts` (revalida os 50 documentos brutos de 2.7.3)
* `multi-metric.json` ← `…/regrade-multi.mts`
* `taxonomy.json`, `attribution.json` ← `python3 docs/phase-2.7.4.1/data/taxonomy.py`
* `doc-coverage.json` ← `python3 docs/phase-2.7.4.1/data/doc-coverage.py`
* `probes.json`, `probes-consistency.txt` ← `…/probes.mts`, `…/probes-consistency.mts`
* `consistency.py` (estatísticas do registro)
Nenhuma chamada a modelo foi feita para produzir estes arquivos.
