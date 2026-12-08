# Relatório — Fase 2.7.6.11: B14 (expansão do conjunto inédito, +1 cenário sobre B11–B13)

Executada pelo revisor (Claude) a pedido do usuário; mesmo método da 2.7.6.10. Offline, sem chamada a modelo. Zero alterações em `packages/`, `docs/ai/`, `results/`, B01–B13.

## 1. Pré-registro
Commit 1: só `benchmarks/expressiveness/scenarios/B14/manifest.json` — "Weekly habit tracker (Streakly)", brief em inglês sem nomes de componentes. Cobre o que B11–B13 não exigem: lista renderizada por uma linha reutilizada (4–5 vezes), contagens calculadas, e reflow responsivo 2→1 colunas.

## 2. Requisitos (todos por comportamento; frase-fonte = linha do manifesto)
| id | frase do manifesto | tipo |
|---|---|---|
| `habit-rows` | four habits Read/Run/Water/Sleep early, each row with "n/7 days" | estrutural |
| `day-labels` | seven toggles Mon to Sun | estrutural |
| `day-toggle-updates-totals` | toggles flip; summary "x of 28" | funcional |
| `initial-state-and-goal-badge` | initial marks, one at goal, one at zero; "Goal met" only at 5+ | funcional |
| `goal-badge-follows-count` | idem, durante 28 toggles | funcional |
| `progress-bars-proportional` | progress bar proportional to n/7 | funcional |
| `reset-and-empty-summary` | "No activity yet"; "Reset week" clears every mark | funcional |
| `add-habit` | "Add habit" appends a 5th habit, summary "x of 35" | funcional |
| `two-column-reflow` | 2 columns wide, 1 narrow | funcional (`--cols` renderizado a 1200 e 480) |

Não verificáveis: `visual-fidelity`; `best-habit-name` (o nome do melhor hábito: redação e posição variam e atribuir nome a contagem sem checagem nominal não é confiável em render estático); `single-definition-reuse` (a reutilização é provada por 4 contagens renderizadas, não pela fatoração do código).

## 3. Referência, alternativa e mutações (`tests/ai-heldout-calibration.test.ts`)
| | resultado |
|---|---|
| Referência `calibration/heldout/B14.mdx2` (`@component` + `@card` + `@progress` + `@grid`) | 0 diag., 9/9, `verified-success` |
| Alternativa (sem `@component`, `@box`, barra desenhada com largura em %, estado de marcas com outros nomes) | 0 diag., 9/9, `verified-success` |
| Mutação 1: `@progress` com valor fixo | falha só `progress-bars-proportional` |
| Mutação 2: grade sem `sm.cols=1` | falha só `two-column-reflow` |
| Mutação 3: "Reset week" sem efeito | falha só `reset-and-empty-summary` |
Determinismo (ordem direta × inversa) agora cobre os 4 cenários (30 testes no arquivo).

## 4. Decisões com evidência (pré-modelo, permitidas)
1. A 1ª versão de `progress-bars-proportional` usava "Reset week" para isolar o estado; a mutação 3 mostrou que isso acoplava dois requisitos (a mutação falhava os dois). Corrigido: o requisito agora compara barras e contagens antes e depois de um toggle, sem depender do Reset. Registro: mudança motivada por teste do verificador, antes de qualquer modelo.
2. Ao escrever a referência cometi o atrito já conhecido (`? primary : outline` com palavra solta em expressão → `undefined-variable`); o hint da 2.7.6.9 aponta para as aspas e corrigiu em um passo. É evidência a favor do hint, mas é uma amostra de 1.

## 5. Limitações
- O autor da referência, do verificador e desta revisão é o mesmo agente (Claude); a independência é parcial. A referência foi escrita antes do verificador rodar sobre ela, mas o verificador foi escrito antes dela.
- O melhor hábito e o reuso por definição única não são verificados.
- O reset exige modelar as marcas como lista única ou outra forma que permita limpar; isso induz um estado "achatado" (não há `list.map`). Não é limitação do B14 em si, mas é um custo da linguagem a observar nos modelos.
- **Regra anti-contaminação:** B11–B14 não podem motivar ajustes de docs/linguagem/diagnósticos sem novos cenários.

## 6. Custo da 1ª rodada (0 reparos, 1 amostra)
Entrada do prompt v2 real (chars → o200k pelo mesmo fator de 3,45 chars/token de B11–B13): B11 5 768; B12 6 902; B13 7 645; **B14 ≈ 7 270** (25 079 chars). Saída estimada B14 ≈ 1 000 (referência) → 1 300–2 000 por modelo, mais raciocínio.
**Conjunto B11–B14 por modelo: ≈ 27 600 de entrada, ≈ 5 000–9 700 de saída.** Para 3 modelos ≈ 83 mil de entrada.
