# Fase 2.7.6.11 — Expansão do conjunto inédito: cenário B14 (≈ +30%)

Você é um engenheiro sênior no repositório NextMD. Complete **somente esta fase**, repetindo o método da 2.7.6.10 (leia `docs/phase-2.7.6.10/report.md` e `docs/phase-2.7.6.10/prompt-gemini.md` primeiro). Relatório em português do Brasil. **Nenhuma chamada a IA externa**; nenhum benchmark; tudo offline.

## 1. Por que
B11–B13 cobrem estado com listas (kanban), formulário/computado (reserva) e filtro/ordenação/tema (tabela). Faltam recursos que modelos reais usam muito e que os três não exigem: **`@component` com parâmetros reutilizado várias vezes** e **layout responsivo**. O B14 cobre isso. B11–B13 continuam **congelados**: não os altere.

## 2. Estado e limites
Crie `phase-2.7.6.11-heldout-b14` a partir de `main`; commits pequenos; **sem push**; não toque na `main`. Este arquivo já está commitado: não o edite.
**Proibido:** alterar `packages/`, `docs/ai/**`, `results/*`, B01–B13 (manifestos, referências, requisitos, testes existentes), protocolo, limites de bundle. Limitação de linguagem: relatar, não consertar. B14 **não** é motivo para ajustar docs ou linguagem (regra anti-contaminação).

## 3. Cenário B14 — Painel de hábitos semanal
Domínio novo e genérico. Brief (reescreva em inglês no manifesto, sem nomear componentes NextMD):
- 4 hábitos iniciais (ex.: "Read", "Run", "Water", "Sleep early"), cada um com uma linha de **7 dias** (Mon–Sun) clicáveis que alternam feito/não feito; estado inicial: pelo menos 2 hábitos com alguns dias já marcados.
- Cada linha mostra, **calculados**, "n/7 days" e uma barra de progresso proporcional a n/7; cada hábito tem uma meta semanal (ex.: 5) e mostra o selo "Goal met" **somente** quando n ≥ meta.
- Resumo no topo: total de marcações da semana ("x of 28") e o melhor hábito (o de maior n); se todos estiverem a zero, mostra "No activity yet".
- Botão "Add habit" com campo de texto que acrescenta um 5º hábito com 0 dias (e o total passa a ser "x of 35"); botão "Reset week" que zera todas as marcações.
- **Responsivo:** em tela larga os hábitos ficam em 2 colunas; em tela estreita (< 600) em 1 coluna.

## 4. Etapas (um commit cada, como em 2.7.6.10)
1. **Manifesto** `benchmarks/expressiveness/scenarios/B14/manifest.json`, mesmo formato. **Commit 1 = só o manifesto** (pré-registro).
2. **Requisitos** em `requirements.ts`, derivados só do manifesto, **por comportamento e sem nomes de componente** (inclusive para o requisito de reutilização: verifique que ≥ 4 linhas de hábito saem de **uma** definição ou padrão repetido pela renderização, não que exista `@component`; e que o reflow de colunas seja provado pelo mesmo tipo de checagem funcional usada em `grid-reflows`, não só por prefixos). Cada requisito cita a frase do manifesto; o resto vai a `UNVERIFIABLE`. Commit 2.
3. **Referência** `benchmarks/ai-harness/calibration/heldout/B14.mdx2` (0 erros, 0 avisos, 100% dos verificáveis), escrita sem moldar o verificador; rode-o depois. Ajuste de requisito só com evidência e registrado (permitido apenas antes de qualquer modelo). Commit 3.
4. **Alternativa válida** estruturalmente diferente (sem `@component`, `@for` sobre dados; ou o inverso do que a referência usar) que passa; **3 mutações** cirúrgicas que falham exatamente um requisito cada (ex.: selo "Goal met" fixo, barra com largura fixa, "Reset week" que não zera); determinismo. Em `tests/ai-heldout-calibration.test.ts` (acrescente; não altere os testes existentes de B11–B13). Commit 4.
5. **Integração:** `modules.json` (módulos para B14: `layout`, `reactivity`, `expressions`, `components` se existir, e `responsive` se existir; use os nomes reais de `docs/ai/v2/modules/`), `manual.ts`, `run.ts` aceitando B14, testes offline do prompt de 1ª rodada. Commit 5.
6. **Relatório** `docs/phase-2.7.6.11/report.md` (≤ 60 linhas): manifesto, requisitos com frase-fonte, não verificáveis, tabela referência/alternativa/3 mutações, limitações de linguagem, custo de 1ª rodada do B14 (tokens de entrada reais do prompt v2 e saída estimada) e o total do conjunto B11–B14 por modelo. Commit 6.

## 5. Verificação e relato
`npm run typecheck`, `npx vitest run` completo (contagens antes: 137 arquivos / 2254 testes), `npm run check:bundle` (desfaça a regravação de `benchmarks/results/bundle-budget-check.md`), e `git diff --stat main` mostrando que só há arquivos de B14 e o que as etapas 1–6 autorizam. Relate branch, commits, contagens, tabela e limitações.
