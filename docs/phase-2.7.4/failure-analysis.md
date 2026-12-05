# Análise das falhas de primeira geração (dados brutos 2.7.3)

Fonte: `benchmarks/ai-harness/results/run-1796474812829.json` (Sonnet via CLI, 5 amostras × 10 cenários = 50 gerações NextMD). A primeira saída de cada geração foi **revalidada** com o validador atual (`benchmarks/ai-harness/first-round.mts` → `first-round-diagnostics.json`), porque o harness antigo só guardava os erros da *última* rodada. Critério estrito do harness: aviso conta como falha.

**Resultado:** 22/50 limpas na primeira tentativa; **28 com algum diagnóstico**. Células por causa (uma célula pode ter várias):

| causa | células | natureza |
|---|---:|---|
| missing-required-text | 9 | Texto exigido ausente (conteúdo, não sintaxe). |
| drawing-prop-habit(bg/border/color/bw on shape) | 9 | Inconsistência real: formas de desenho usam fill/stroke; o resto da linguagem usa bg/border. A IA transfere o hábito. **Mantida a rejeição** (diagnosticada); dica nova indica fill/stroke. |
| bad-prop(points string / enum) | 7 | `@polygon(points="x,y x,y")` (hábito SVG). A linguagem exige lista; mensagem agora explica. |
| inline-declaration-block | 6 | `@style(x) { bg: "#fff" }` em uma linha (hábito CSS). Declarações são uma por linha; dica nova. |
| canvas-w/h-or-other-unknown-prop | 6 | `@canvas(w=,h=)` (width/height). Dica nova. |
| invalid-child | 5 | `@row` direto em `@shell` (filhos permitidos: sidebar/header/main/footer). |
| undefined-variable(hyphen enum / component name) | 5 | `justify=space-between` (lido como subtração) e `StatCard` usado como variável. Dicas novas. |
| inline-declaration-block (cascade) | 4 | Cascata do anterior (chave não fechada). |
| bind-not-state | 4 |  |
| bad-token | 3 |  |
| style-value(flex= / justify=) | 2 | Valor de enum que não existe (`flex=…`, `justify=space-between`). |
| decl-not-top-level | 2 |  |
| unknown-function | 2 |  |
| @use-on-local-component | 2 | `@use Nome(...)` em vez de `@Nome(...)`. Mensagem agora explica a diferença. |
| invalid-value | 1 |  |
| invalid-color | 1 |  |

## Leitura
* As falhas não vêm de “nomes pouco intuitivos” isolados: vêm de **hábitos de CSS/SVG/Tailwind** transferidos para a linguagem (`bg` em formas, `space-between`, polígono em string, declarações em linha, `@use`). Quase todas já eram **diagnosticadas** — o problema era o diagnóstico dizer *o que* estava errado, mas não *qual é a forma certa*.
* B08 (geometria) e B10 (shell) concentram os erros: ambos usam o domínio Drawing, onde o vocabulário difere do resto.
* A causa **mais comum é conteúdo, não sintaxe**: 9 células com texto exigido ausente (B06 “Page”/B10 “Save; Cancel” são lacunas conhecidas do próprio harness — texto em modal fechado/rótulo localizado — e não erros da IA). Os diagnósticos de primeira rodada estavam **perdidos** no resultado salvo (só a última rodada era gravada); corrigido no harness (`firstErrors`).
* Causas menores sem tratamento nesta fase: `bind-not-state` (4), `bad-token` (3), `decl-not-top-level` (2), `unknown-function` (2): `bind=` em variável que não é `@state`, tokens/valores inventados, declarações de `@state` fora do topo e funções inexistentes. Investigação adicional pendente.
* **Não** se permitiu propriedade arbitrária: `bg` em `@circle` continua gerando aviso `unknown-prop` (teste `tests/authoring-diagnostics.test.ts`).
* O efeito das dicas e do novo Core na taxa de aprovação de primeira geração **não foi medido** (exige chamar o modelo; ver `benchmarks/ai-harness/MATRIX-2.7.4.md`). A meta ≥85% permanece **hipótese não verificada**.
