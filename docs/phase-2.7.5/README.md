# Fase 2.7.5 — Consistência semântica e base de linguagem nativa para IA

Relatório: `docs/relatorio-fase-2.7.5.md`.

| doc | conteúdo |
|---|---|
| component-audit.md · consistency-matrix.md · data/component-inventory.json · data/audit-findings.json | Milestone A: inventário vivo dos 154 componentes, 2.310 sondas, achados classificados |
| naming-policy.md | política de nomes (nenhuma renomeação) |
| literal-semantics.md | literais tipados lidos pelo schema |
| responsive-semantics.md | max-width, arredondamento de 8 px, aviso mobile-first |
| diagnostics-spec.md | relatório JSON, reparo seguro, cascata |
| compatibility.md · security-review.md · performance.md | compatibilidade, segurança, desempenho |
| generated/ai-reference.txt · generated/coverage.json | referência de IA gerada do registro (`npx tsx scripts/gen-ai-reference.ts`) |
| benchmark-methodology.md · benchmark-results.md · data/offline-stage0.json | suíte e Estágio 0 offline; estágios com modelo aguardam autorização |

Reproduzir: `npx vitest run` · `npx tsx scripts/audit-registry.ts` · `npx tsx scripts/gen-ai-reference.ts` · `npx tsx benchmarks/ai-harness/lab/offline275.ts` · `npx tsx benchmarks/ai-harness/lab/suite275-cli.ts --plan`.
