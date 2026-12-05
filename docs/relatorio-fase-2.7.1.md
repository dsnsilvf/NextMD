# NextMD — Fase 2.7.1: relatório final completo (PARCIAL no escopo; v3)

Branch `phase-2.7.1-design-completeness`. Este relatório separa o que foi **feito e verificado**, o que ficou **parcial** e o que **não foi feito**. Nenhum item pendente é apresentado como concluído. A Fase 3.0 continua suspensa.

## 1. Linha de base reproduzida
Typecheck limpo, 790/790 testes Vitest, bundles idênticos ao relatório da 2.7. A falha pré-existente do Escape no modal (Chromium, 5 de 6 tentativas) foi reproduzida antes de qualquer mudança.

## 2. Feito e verificado

| Área | Resultado | Evidência |
|---|---|---|
| Escape no modal / teclas perdidas | Causa raiz: versão de render repetida após escritas otimistas + escrita otimista que mutava nós memoizados. Corrigido sem tocar em backpressure. Foco volta ao abridor ao fechar overlay (modais aninhados). | ADR-2.7.1-01; `tests/browser/escape.test.ts` (7 casos: logo após digitar ×5, rajadas de 10 e 60 teclas sem perda, troca de foco, streaming com `update()` a cada 20 ms, modais aninhados) em Chromium, Firefox e WebKit |
| Auditoria de bundles | Composição documentada; modularização **não** adotada (sem ganho mensurável). Exemplos de documentação saíram dos specs (host −3,4 KiB). Orçamentos **não** alterados. | `docs/phase-2.7.1/bundle-audit.md`; ADR-2.7.1-03 |
| Colisão `@text` | Resolução contextual por escopo (`@canvas`), não namespaces | ADR-2.7.1-02; `tests/text-scope.test.tsx` |
| Propriedades visuais | Matriz de suporte com uma linha por propriedade (valor válido compila; inválido é diagnosticado). Achou e corrigiu `truncate`/`wrap`. Estados como props (`hover.bg=`, `focus.shadow=`, `pressed.scale=`); transformações em estados; `linear()`/`radial()`; sombras múltiplas e internas (≤4 camadas) | `tests/style/support-matrix.test.ts`, `direct-states.test.tsx`; ADR-2.7.1-04 |
| Layout de aplicação | `@scrollarea` sem altura fixa; superfície `application` com a altura exata; itens com tamanho px não encolhem; itens `grow` encolhem abaixo do conteúdo. Mensageria medida em 3 tamanhos + resize ao vivo + posicionamento (absolute/sticky/z) | `tests/browser/app-layout.test.ts` (5 casos × 3 engines); ADR-2.7.1-05 |
| Breakpoints do tema | `breakpoint.tablet: 800` → `tablet.cols=2`; prefixo desconhecido é diagnosticado | `tests/theme-breakpoints.test.tsx`; ADR-2.7.1-06 |
| Composição | `@badge`, `@chip`, `@navitem` aceitam bloco; `@label` para cabeçalhos ricos de `@tab`/`@accordion`; `nested-interactive` ampliado | `tests/composition.test.tsx` |
| Slots | Já havia nomeados/required/accepts/max/fallback/encaminhamento; adicionados slots com dados (`@slot(row, x=…)` + `@fill(row, as=d)`) e teste de recursão | `tests/slots-typed.test.tsx` |
| Estados e movimento | hover/focus/disabled verificados em 3 engines; transições internas agora respeitam `prefers-reduced-motion` (era uma falha real) | `tests/browser/states.test.ts` |
| Gráficos | Tabela de dados oculta como alternativa textual | `tests/chart-a11y.test.tsx` |
| Cascata de estilos | Ordem formalizada e testada | `docs/phase-2.7.1/style-cascade.md`; `tests/style/cascade-order.test.tsx` |
| Documentos de estresse A–G | 7 documentos reais (832–1182 caracteres), 21 renderizações em Chromium (3 tamanhos): 0 diagnósticos, 0 px de overflow horizontal. Achou 4 defeitos reais, corrigidos: `ratio` sem conteúdo, validador rejeitando estados/breakpoints de tema, ícone desconhecido silencioso, `h=full` com `flex-shrink:0` | `docs/phase-2.7.1/stress-documents.md`; `benchmarks/stress/` (capturas em `out/`) |
| Contador de tokens | Módulo separado `@nextmd/tokens` (fora de todos os bundles de runtime); tokenizers identificados (o200k/cl100k = OpenAI; `claudeLegacy` rotulado como legado, inválido para modelos Claude atuais); estimativa rotulada | `tests/tokens.test.ts` |
| Docs de IA | `docs/ai/guide.txt` e `llms.txt` atualizados; 11/11 exemplos validados pelo runtime real | `ai-docs.ts` |
| Auditoria de reatividade | Somente local; sem estado distribuído/CRDT | `docs/phase-2.7.1/reactivity-and-streaming.md` |

## 3. Verificação final
`npm run ci` (typecheck + 960 testes Vitest + build + orçamentos): verde. Orçamentos: host 236,3/240; isolated 14,6/15; guest 174,8/180; worker 90,7/92; agregado não confiável 280,1/285; agregado confiável 245,4/248; playground JS 666,2/690, CSS 8,4/9. Suítes de browser (`tests/browser`, 11 arquivos): Chromium 136/136; Firefox 135 passam + 1 skip; WebKit 135 passam + 1 skip. O skip é o teste I5 (watchdog de shell travado), restrito por desenho a engines que isolam a thread do iframe (pré-existente, declarado no próprio teste).

## 4. Parcial
* **Composição:** corpo rico em `@item` de menus dropdown/split, itens de lista e células de tabela não foi feito.
* **Gráficos:** títulos de eixo e escala logarítmica não foram feitos (há `format`, `ymin/ymax`, `ticks`, legenda, tooltip, gradiente, tabela oculta).
* **Design system padrão e 5 temas:** os 5 temas distintos da 2.7 (saas, mono, devtools, editorial, enterprise) continuam válidos e públicos; o redesenho do tema padrão **não** foi feito nesta fase.
* **Streaming:** robustez verificada por testes; **nova série de medições de vazão não foi produzida**.

## 4b. Adicionado depois da primeira versão deste relatório
| Item | Resultado | Evidência |
|---|---|---|
| Playground | aba **Medidas** (caracteres, bytes UTF-8, linhas, tokens **estimados** e rotulados como tal), copiar link, exportar/importar `.mdx2`, árvore renderizada, presets de largura da superfície | `apps/playground/src/Measure.tsx`; `tests/playground-share.test.ts`; verificado no navegador |
| README | galeria de documentos reais e capacidades da 2.7.1 | `README.md`, `docs/assets/phase271/` |
| Baseline B04 | HTML+CSS, Tailwind, Bootstrap, React+Tailwind, React+CSS escritos e renderizados; tokens: NextMD 1223, React+Tailwind 1541, React+CSS 1732, HTML+CSS 1807, Bootstrap 1961, Tailwind 2329 (o200k). **Um cenário, uma implementação por tecnologia, sem geração por IA.** Achou e corrigiu: `@heading(fs=…)` ignorado | `docs/phase-2.7.1/baselines-b04.md` |
| Harness de IA | runner validado offline com as 10 referências NextMD (8 passam; B06 e B10 falham por lacunas conhecidas e registradas). **Depois, rodado com modelo real: ver seção 8** | `benchmarks/ai-harness/` |
| Protocolo humano | apenas o protocolo; **nada foi executado** | `docs/phase-2.7.1/human-evaluation-protocol.md` |
| Performance | parse/compile/resolve dos documentos A–G, 3 rodadas, ambiente declarado; coluna de heap marcada como não confiável | `docs/phase-2.7.1/performance.md` |
| Fuzzing | `FUZZ_RUNS=2000`: 6 arquivos, 28 testes passam | execução local |
| Segurança | análise de ameaças por recurso visual | `docs/phase-2.7.1/security-visual-features.md` |

## 5. Não feito (explícito)
* Baselines **B05–B10** nas outras 5 tecnologias (exigem comportamento interativo em cada uma); reexecução dos benchmarks com critérios de prontidão e fidelidade por pixel para B04; custo de edição iterativa (19/78, 28/164, 12/65 **não** reconfirmados); modos A/B/C de design systems reutilizáveis.
* Geração por IA com **vários modelos e temperatura fixada** (só um modelo, Sonnet via `claude -p`, foi usado; ver seção 8) e pacote independente verificado em ambiente limpo.
* Estudo com humanos (só o protocolo).
* Auditoria de acessibilidade com ferramenta automatizada (axe-core não está instalado e instalar exige baixar um pacote; só há as verificações de navegador listadas).
* Redesenho do tema/design system padrão; dogfooding do site oficial; inspetor de estilos computados e desfazer/refazer próprios no playground (o editor tem o histórico nativo); ferramentas orientadas a schema além das existentes.
* Corpo rico em `@item`/lista/célula; título de eixo e escala log em gráficos.
* **Achado novo:** textos padrão da UI (paginação, "Fechar", "Abrir") estão em português; a biblioteca ainda não permite localizá-los.

## 6. Dívidas de DX encontradas e não corrigidas
`@row` quebra linha por padrão (sidebar+main exige `wrap=false`); argumentos string não interpolam `{{ }}`; a linguagem de expressões não tem métodos de string; o texto dos eixos dos gráficos escala com a largura.

## 7. Limites
Nada aqui prova qualidade visual universal nem superioridade de benchmark; os documentos de estresse são exemplos de expressividade, não uma pesquisa. Sem alegação de WCAG completo nem de prontidão para conteúdo hostil.

## 8. Geração por IA — rodada real (preliminar)
Detalhe completo e tabela por cenário: `docs/phase-2.7.1/ai-generation-preliminary.md`; dados brutos: `benchmarks/ai-harness/results/`.

**Configuração.** Modelo `sonnet` via `claude -p` (login do dono, sem ferramentas, temperatura do CLI **não fixada**), cenários B01–B10, até 5 amostras por célula, 1 rodada de reparo, teto de 140 chamadas. NextMD recebe `docs/ai/llms.txt` (~19 mil tokens); HTML não recebe referência. Critério estrito: passa = 0 erros e textos exigidos presentes; limpo = além disso 0 avisos.

| | NextMD | HTML |
|---|---|---|
| gerações | 50 | 46 |
| passaram | 49 | 41 |
| limpas | 42 | 41 |
| de primeira | 22 | 31 |
| saída mediana (tokens) | 2104 | 3106 |

**Leitura.**
* B01 e B07: NextMD acerta de primeira em 5/5. B08 (geometria): HTML 0/5, NextMD 5/5 passam mas só 2/5 limpas (`bad-prop`, `unknown-prop`).
* B10 (app shell): NextMD 4/5 passam, 2/5 limpas (`bad-prop`, `invalid-color`, `unknown-prop`); HTML ficou com 1 amostra (o teto de chamadas cortou o resto).
* Erros recorrentes da IA no NextMD: `bad-prop`/`unknown-prop` (props inventadas), `invalid-child`, `bad-style-value` — insumo direto para melhorar docs e mensagens de diagnóstico.
* Distância visual (pixelmatch contra a referência NextMD): baixa na maioria; B06/B09 16–48% e B08 90–94% (desenho muito diferente). **Métrica fraca**; só o NextMD foi renderizado.

**O que não se pode concluir.** Superioridade de tecnologia: os dois lados têm rigor de checagem diferente (HTML sem diagnóstico, checagem mais frouxa) e contextos diferentes. Um modelo, um dia, N=5, cenários e referências escritos pelo mesmo agente que construiu o repositório; sem revisão humana. Custo não comparável (tokens de entrada incluem o prompt-base do CLI).

## 9. Resumo do que falta
B05–B10 nas outras 5 tecnologias; reconfirmar custo de edição; redesenho do design system; axe-core; corpo rico em menu/lista/tabela; título de eixo e escala log; localização dos textos padrão; HTML B10 com mais amostras; estudo com humanos (só o protocolo existe).

## 10. Pacote
`nextmd-fase-2.7.1-v3.zip` é só arquivo de repasse (fora do git; `*.zip` ignorado). Zips antigos de versões anteriores ainda existem no histórico remoto; removê-los exige reescrever histórico e force-push, não feito sem pedido explícito.
