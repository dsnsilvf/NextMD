# NextMD — Fase 2.7.3: Component Polish & Visual Completion (relatório final)

Branch `phase-2.7.3-component-polish` (a partir da 2.7.2). Branch auxiliar `phase-2.7.3-calendar` (calendário, **fora** do principal — ver §6). Nada foi publicado, mesclado ou implantado. A Fase 3.0 continua suspensa. Nenhum orçamento foi alterado.

## 1. Linha de base reproduzida
1.016 testes Vitest (verde); navegadores: Chromium 154/154, Firefox 153+1 skip, WebKit 153+1 skip; 153 componentes no registro (hoje 154 com `@listitem`). **Achado de linha de base:** 2 testes de Firefox falhavam sob carga (esperas fixas); passam isolados. O Firefox também revelou, mais tarde, dois defeitos reais do select (§3), que antes não existia para testar.

## 2. Resultado final (verificado depois da última mudança)
| verificação | resultado |
|---|---|
| `npm run ci` (typecheck + Vitest + build + orçamentos) | **verde**, 95 arquivos, **1.046 testes** |
| navegadores reais (`tests/browser`, 15 arquivos) | **Chromium 204/204 · Firefox 203 + 1 skip · WebKit 203 + 1 skip** (o skip é o teste I5 do watchdog, restrito por desenho; pré-existente) |
| fuzz (`FUZZ_RUNS=2000`) | 6 arquivos, 28 testes verdes |
| regressão visual (3 motores) | 46 testes/motor: 16 baselines antigos **mantidos** + 30 novos por motor |
| auditoria de acessibilidade automática | 49 documentos por motor (inclui interfaces Custom e controles novos), verde |

Orçamentos (KiB gz, limites inalterados): host 239,6/240 · isolated 14,8/15 · guest 176,8/180 · worker 91,0/92 · agregado isolado 282,5/285 · agregado confiável 247,8/248 · playground JS 678,1/690 · playground CSS 8,9/9. **Folga mínima: 0,2–0,4 KiB** (host e agregado confiável).

## 3. Feito e verificado
| área | resultado | evidência |
|---|---|---|
| Contraste de campos | borda de input/select/textarea ≈1,7:1 → **3,4:1 (claro) / 3,9:1 (escuro)**; o teste que exigia 1,5:1 agora exige **3:1**; placeholder sem `opacity` | `tests/default-theme-contrast.test.ts`, `docs/phase-2.7.3/before-border/` |
| **Slider** próprio | `role=slider`, `aria-value*`, teclado (setas, PageUp/Down, Home/End), arraste por ponteiro, min/max/step, readonly/disabled, foco visível; trilho ≥3:1 | `tests/controls.test.tsx`, `tests/browser/controls.test.ts` (3 motores, **mouse e teclado reais**), `comparisons/Forms__slider.png` |
| **Rangeslider** | duas alças em um controle, não se cruzam; rótulos Mínimo/Máximo por i18n | idem |
| **Select** próprio | botão + listbox, setas/Home/End/PageUp/PageDown, digitação, Enter/Espaço, Esc/Tab/clique fora, opções desabilitadas puladas, texto sempre como texto (nunca HTML), popup contido na superfície; props `placeholder` | 4 testes unitários + 2 de navegador × 3 motores |
| Combobox/multiselect | popup ultrapassava a borda; anel duplo/caixa aninhada; hover roubava o destaque | `comparisons/Controls__*`, testes |
| Colorpicker, segmented, switch | amostra de cor plena; segmented ocupa só o conteúdo; trilho do switch com contraste | matriz |
| Tipografia | 14px mantido (comparação real 14×16); fallback de fonte de tema corrigido (serifada→serif, mono→monospace; nome sanitizado) | `docs/phase-2.7.3/typography.md`, `typo/`, `tests/theme-fonts.test.ts` |
| **Geist (OFL)** | baixado com sua autorização; WOFF2 variável latino de **24,7 KiB**; entregue ao sandbox como **bytes do host** (`config.fonts`), sem CDN, sem data URI; só o host pede; validado (≤4 fontes, ≤400 000 B); worker não recebe | `fonts/`, `tests/browser/fonts.test.ts` (4×3 motores), `docs/phase-2.7.3/geist/` |
| `@list` composto | `@list { @listitem(título, description=, icon=) { badge/botão } }` com semântica `ul>li`; listas de texto inalteradas | `tests/list-rich.test.tsx` |
| Gráficos | `xlabel`/`ylabel`, `yscale="log"` (décadas), números por locale (antes fixos em pt-BR), estado vazio localizado; **pizza corrigida** (fatias fora do lugar + buraco); **heatmap** legível no escuro | `tests/chart-axes.test.tsx` (11), `comparisons/Visualization__*` |
| i18n | +15 chaves (rating, paginação, área rolável, breadcrumb, mais ações, slide, contador, imagem, locale de números…); EN padrão + pt-BR; override só pelo host; **documento não altera mensagens** | `tests/i18n.test.tsx` |
| Temas | saas, mono, devtools, editorial, enterprise, aurora e padrão validados com os controles novos | `docs/phase-2.7.3/themes/` |
| Interfaces **Custom** | 9 documentos (Editorial, Developer/Terminal, Modern SaaS × auth, dashboard, settings) mudando tipografia, geometria, densidade, bordas, sombras, composição e hierarquia, **sem tocar no renderizador**; + demo de **componentes customizados** (props, slots nomeados, `@fill`); todos na galeria do Playground | `benchmarks/visual/interfaces/{custom,components}/`, `docs/phase-2.7.3/custom/` |
| Regressão visual | 30 baselines novos/motor: Custom, componentes, sondagem de controles em desktop/**tablet**/**superfície pequena embutida**, 2 interfaces default em tablet | `tests/browser/visual.test.ts` |
| Segurança | iframe sandbox, worker, CSP, brokers e limites **inalterados**; fontes só do host; sem imagens/data URI para desenhar controles; opções do select renderizadas como texto; sem mudança de modelo de permissões | `tests/security*`, `fonts.test.ts`, `controls.test.tsx` |
| Orçamentos | 8 renderizadores legados mortos removidos (−0,7 KiB); CSS enxugado | `docs/phase-2.7.3/budget-investigation.md` |

### Defeitos reais encontrados por esta fase (e corrigidos)
Pizza com geometria errada · heatmap ilegível no escuro · marcador da timeline cortado · texto de imagem fixo em português · rótulos de contador/rating fixos em português · números dos gráficos fixos em pt-BR · popup do combobox saindo da superfície · entrada de teclado do select com **corrida de estado** e **destaque roubado pelo mouse parado** (achados só pelo Firefox real) · cor primária do tema SaaS de 4,47:1 (abaixo de AA) · fallback de fonte serifada/mono.

## 4. Auditoria visual — cobertura honesta
`docs/phase-2.7.3/component-audit-matrix.md` (gerada por `benchmarks/visual/matrix273.ts`): **154 componentes**; 23 não visuais (justificados: Logic, Style, Theme, Security, Time); **130 capturados** em claro+escuro no runtime isolado; **85 inspecionados individualmente**; **45 capturados mas não inspecionados** (principalmente Drawing, Layout e Motion, que são contratos geométricos/declarativos, deliberadamente não forçados ao visual de botão/campo). **A fase não revisou 100% dos componentes.** Folhas de contato: `docs/phase-2.7.3/audit/` (antes) e `audit2/`, `audit3/`, `audit4/` (depois).

## 5. Referências
Ver `docs/phase-2.7.3/references.md`. shadcn/ui: código real (2.7.2) usado como régua. **Tailwind Plus, Radix, Linear e Vercel/Geist Design System: não examinados** (registrado; nenhuma comparação inventada). O pacote `geist` foi consultado/baixado apenas como fonte.

## 6. Pendências e decisões suas
| item | estado | o que decidir |
|---|---|---|
| **Calendário próprio** | **Pronto e testado** no branch `phase-2.7.3-calendar` (commit `e3f555f`): grade mensal, teclado, min/max, nomes por `Intl`, ARIA. Custo medido: host **+1,2 KiB** (240,8/240), agregado confiável **+1,2** (249,0/248), guest +1,1. **Estoura 2 orçamentos**, por isso não entrou no principal (que mantém o `type=date` nativo). | Autorizar **host 241 e agregado confiável 249** (+1 KiB), ou liberar ~1,2 KiB em outro lugar antes (ex.: tabela de entidades do markdown-it — muda o Markdown). Depois é só mesclar o branch. |
| Slider vertical | não implementado | É um slider em pé (alça sobe/desce). Só se quiser. |
| Geist por padrão | fonte e plumbing entregues, mas o integrador precisa passar os bytes (`config.fonts`) ou usar `@font-face` | Decidir se o host de referência/Playground público deve ativá-lo por padrão (o Playground já ativa). |
| Cobertura visual | 45 componentes só capturados | Continuar a auditoria numa fase futura. |
| Esperas fixas nos testes de navegador | 14 `setTimeout` fixos ainda existem; os testes novos usam espera por condição | Trocar os antigos por espera por condição. |
| Guarda do catálogo (teste) | `catalog.length < 9000` → `< 9100` (props de eixo/placeholder). Não é orçamento de bundle; eficiência de tokens está fora do escopo da fase. | Confirmar. |
| Limites conhecidos | texto sobre gradiente não é checado pela auditoria de contraste (pulado, não contado como aprovado); `@text("{{ x }}")` não interpola (dívida de DX da 2.7.1) | — |

## 7. Limites
Sem alegação de conformidade WCAG completa nem de prontidão para conteúdo hostil; a auditoria automática não substitui teste com tecnologia assistiva. Capturas vêm de um único ambiente (Linux, fontes do sistema; o Geist só aparece quando fornecido). O estado do ambiente (máquina sob carga de um jogo) provocou um `Timeout calling onTaskUpdate` do Vitest numa execução intermediária; as execuções finais, em máquina mais livre, passaram.

## 8. Estado do git e pacote
Branch `phase-2.7.3-component-polish` (commits `fb39e52` … até o último deste relatório), `phase-2.7.3-calendar` à parte. **Não** houve push, merge nem publicação. `nextmd-fase-2.7.3.zip` é só arquivo de repasse (fora do git; `*.zip` ignorado) com: relatório, matriz, antes/depois, interfaces Custom, temas, tipografia/Geist, orçamentos e logs de verificação.
