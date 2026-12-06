# Fase 2.7.5.1.1 — Fechamento da auditoria semântica

Escopo: resolver todos os achados que a 2.7.5.1 deixou abertos. Sem componentes novos, sem sintaxe nova, sem redesenho do parser. **Zero chamadas a modelo.** Resultados históricos do benchmark intactos (só os *fixtures* do laboratório T02 foram atualizados, como pedido).

## 1. Resultado

| Item | Antes | Depois |
|---|---|---|
| Propriedades “sem efeito” (documento mínimo) | 264 | **264 classificadas com evidência, 0 em aberto** |
| Achados “Ambiguous behavior” na auditoria | 251 | **0** |
| `@canvas(w=, h=)` | erro `unknown-prop` | aceito (= `width/height`) |
| `@outlet home` | aceito, sem efeito (aviso) | **implementado** |
| Auditoria | 5,4 s | 6,2 s (termina com código 0; 453 sondas contextuais) |

Classificação das 264 (`docs/phase-2.7.5.1.1/data/residual-findings.json`):

| Classe | Qtde |
|---|---:|
| Context-dependent behavior | 191 |
| Intentional limitation | 52 |
| Working as intended | 14 |
| Confirmed defect (corrigido) | 6 |
| Dead or unsupported property (implementada) | 1 |

## 2. Como foi provado (metodologia)

A sonda mínima era o problema, não só as propriedades. A auditoria agora distingue **contexto não suportado pela sonda** de **propriedade realmente ignorada**:

* **Sonda estática contextual** (`scripts/audit-registry.ts`): desenho com traço/preenchimento base, irmão sobreposto (`z`), `rightOf` (`gap`/`align`), máscara (`maskOpacity`), `@connect` com dois ids, grupo girado (`origin`), `flow` com filhos, `@canvas` com os dois lados, `@keyframe` dentro de `@animation`; amostras de *string* livres derivadas da doc (`"y | x | both"`, `"number | currency | percent"`), listas de cores válidas; e uma repetição **sem o corpo sintético** que a sonda injeta em todo contêiner (ele substituía `text`).
* **Testes de interação/dados** (`tests/residual-audit.test.tsx`, 74 casos): menu aberto (`item.*`, `align`), teclado/ponteiro (`step`, `readonly`, `max`, `clearable`), tempo (`timer.*`), Web Animations (`animate.*`, `timeline.*`), `@emit` (payload/into), calendário aberto (`min/max`), gráficos. Cada caso grava `{id, classe, evidência}` em `residual-evidence.json`; a auditoria **falha (exit 1)** se um achado ficar sem evidência aprovada, e `tests/registry-audit.test.ts` confere os 264 ids contra o registro vivo.

## 3. Defeitos confirmados e correções

| Defeito | Correção | Teste |
|---|---|---|
| `@text`/`@icon` do canvas aceitavam `transition` e descartavam | `canvas/layout.ts`, `svg.ts`: emitem `transition:all Ns` | `audit-fixes` |
| `@canvas(width=…)` ou `(height=…)` sozinho ignorado em silêncio (só os dois fixam a superfície) | `unsupported-prop` explicando | `audit-fixes` |
| `chart.line/area labels` aceito e nunca desenhado | `charts.tsx`: `labels=true` escreve o valor sobre cada ponto (padrão continua desligado) | `residual-audit` |
| `@outlet home` declarado desde o commit `8f63354` e nunca lido | implementado: cadeia **page → fallback → home** (também cobre `page=""`); `home` inexistente continua avisando `unknown-page` | `audit-fixes` |

**`@outlet home`.** Propósito original: “nome da página inicial”. Implementar era compatível (antes: página vazia + aviso; agora: mostra a página) e a opção rejeitar/depreciar quebraria os documentos que já a escrevem e o catálogo de IA. Sem `home` o comportamento é idêntico ao anterior.

**`@canvas w/h`.** Mesma semântica de `width/height` (alias de `ComponentSpec`, como já em `@rect/@arrow/@node`). Fixtures T02 (`benchmarks/ai-harness/lab/{challenges,scenarios}.ts`) passaram a usar a falha que ainda existe — `@canvas(w=320)` com um lado só — e `authoring-diagnostics` agora afirma a aceitação. Nada em `results/` foi tocado.

## 4. Limitações intencionais (52) — documentadas e agora **avisadas**

Opções do esquema de gráficos compartilhado que um tipo não tem com o que desenhar (ex.: `donut/pie` sem `grid/axes/ymin/ticks/curve/…`, `bar` sem `stroke/markers/curve`, `scatter/radar` sem `legend/labels/ymin…`, `line/area` sem `legend/radius`). O esquema é compartilhado para um gráfico poder mudar de tipo sem erro; antes elas sumiam em silêncio. Evidência: para cada par tipo×opção, o desenho é **idêntico** com e sem a opção e há um diagnóstico `info: inapplicable-prop` (tabela `CHART_INAPPLICABLE` em `packages/runtime/src/chart-options.ts`; não gera aviso/erro nem muda a saída). Um teste garante que opções que o tipo **desenha** não são reportadas.

Os demais grupos: 191 dependem de contexto (menu aberto, dados, `rightOf`, traço visível…), 14 eram artefato de amostragem (`format`, `colors`, `direction`), tudo com diferença observável provada.

## 5. Testes e compatibilidade

* Suíte completa: **109 arquivos, 1.504 testes passam** (+79 desta fase); `tsc --noEmit` limpo.
* Compatibilidade: nenhum documento válido muda de significado. Mais nomes aceitos (`@canvas w/h`), mais diagnósticos (`unsupported-prop` para lado único, `info` para opções inaplicáveis), `@outlet home` passa a ter efeito, `labels=true` em line/area passa a desenhar. Sem regressão de segurança (R12 universal-props passa).
* Desempenho: auditoria 6,2 s; sem impacto em render (os acréscimos são ramos condicionais).

## 6. Bloqueios

Nenhum. Decisão de projeto registrada (não bloqueio): `ymin/ymax/ticks` em `scatter` e `ymax` em `radar` seriam implementáveis, mas são recurso novo (o eixo atual é automático); permanecem como limitação documentada e avisada.

## 7. Arquivos

* Produção: `packages/canvas/src/{layout,svg}.ts`, `packages/components/src/{index,layout}.ts`, `packages/renderer-react/src/charts.tsx`, `packages/runtime/src/{resolve,index,chart-options}.ts`.
* Auditoria/testes: `scripts/audit-registry.ts`, `tests/{residual-audit.test.tsx,audit-fixes.test.tsx,authoring-diagnostics.test.ts,registry-audit.test.ts}`, fixtures `benchmarks/ai-harness/lab/{challenges,scenarios}.ts`.
* Gerados/docs: `docs/phase-2.7.5/{consistency-matrix.md,naming-policy.md,component-audit.md,data/*.json}`, `docs/components.md`, `docs/phase-2.7.5.1/data/pending-findings.json`, `docs/phase-2.7.5.1.1/data/{residual-before,residual-evidence,residual-findings}.json`.
