# NextMD — Relatório final da Phase 2.7 (Syntax Redesign, Design Freedom & Developer Experience)

Branch `phase-2.7-design-language` · base `1e0d649` (Phase 2.6) · 15 commits · 453 arquivos · +14.771 / −1.432 linhas. Phase 3.0 **não** foi iniciada. Nenhum merge, nenhum pacote publicado.

> **Classificação final: Phase 2.7 PARCIALMENTE concluída.** O núcleo (sintaxe de blocos, parser/printer/formatador, modelo de caixa, composição em tabelas/botões, links, responsividade, propriedades universais, temas, gráficos configuráveis, DX) está implementado e verificado. **Vários itens da Definition of Done (§32) NÃO estão atendidos** — lista completa na seção 16. Não declaro prontidão para produção nem para conteúdo hostil.

## 1. Resumo da implementação
* **Sintaxe:** hierarquia somente por blocos `{ }`; a indentação é cosmética. Um único parser (o antigo foi removido), um printer, um formatador idempotente (`nextmd fmt [--write|--check]`), parser incremental/streaming reescrito.
* **Modelo de caixa unificado:** `@box`; tamanho e aparência descrevem o mesmo elemento visível.
* **Composição:** tabelas ricas (`<table>` real com componentes nas células), `@link` integrado à política de segurança, botões com conteúdo.
* **Responsividade:** argumentos com prefixo de breakpoint (`md.cols=2`) sobre a largura da superfície.
* **Propriedades universais** novas, **gráficos** com 15 opções, **cinco temas** de demonstração só com o sistema público, **autocomplete** e "did you mean" ampliado, diagnósticos de autoria de componentes.
* **Benchmark rodada 2**, **pacote de IA v2.7**, **playground** e **dogfooding** atualizados.

## 2. Alterações sintáticas
Documento real do repositório (`examples/dashboard.mdx2`). **2.6** (hierarquia só por indentação, commit `1e0d649`):
```
@nextmd 0.1
# Dashboard

Resumo de vendas do **trimestre**.

@grid(3)
  @metric("Receita", "R$ 24.580", trend="+12%")
  @metric("Clientes", 148, id="clientes")
  @metric("Pedidos", 32, trend="-3%")
```
**2.7** (blocos explícitos, formatado pelo `nextmd fmt`):
```mdx2
# Dashboard

Resumo de vendas do **trimestre**.

@grid(3) {
  @metric("Receita", "R$ 24.580", trend="+12%")
  @metric("Clientes", 148, id="clientes")
  @metric("Pedidos", 32, trend="-3%")
}

@grid(2) {
  @card("Faturamento") {
    @chart.bar(id="revenue") {
      Jan: 12000
```
Regras: `@nome(args) { filhos }`; `}` no início de linha fecha o bloco (escape `\}`); `\@` escapa diretiva no início de linha; `@else` junta-se à chave (`} @else {`); `@if/@for/@component` exigem bloco; blocos compactos de uma linha só aceitam componentes; blocos de código são opacos. Limites: `maxDepth 40`, `maxNodes 20000`, `maxLineLength 4000`, `maxBlockChildren 20000`. Regra de ambiguidade (ADR-2.7-02): em propriedade `enum`, um identificador igual a um valor declarado é o literal.

## 3. Breaking changes
* Toda a indentação estrutural deixou de funcionar; **não existe modo legado** (decisão explícita, ADR-2.7-01).
* Linhas Markdown que começam com `}` ou `@` precisam de escape.
* `@button` passou a aceitar corpo; `table` ganhou filhos estruturais.
* Todos os exemplos, testes e documentos foram migrados (verificação AST a AST entre parser antigo e novo antes de remover o antigo).

## 4. Decisões arquiteturais
ADR-2.7-01 (blocos explícitos), -02 (literais vs referências), -03 (caixa única), -04 (responsividade), -05 (links), -06 (temas como dados), -07 (`complete()` como função, por causa do orçamento do worker), -08 (harness captura estado liberado). Texto completo em `docs/decisions.md`; filosofia da linguagem em `docs/language/philosophy.md`.

## 5. Comparação entre gramáticas (custo em tokens)
Mesmos documentos, 2.6 → 2.7 (o200k; `docs/phase-2.7/token-impact.md`): B01 +5,8 %, B02 +4,0 %, B03 +7,5 %, B07 +5,0 %, B08 +1,6 %, B09 +7,8 %; 34 documentos: **+4,5 %** em média, de 0,7 % a 12,1 %. **O custo da sintaxe é positivo**: a troca por blocos foi feita por robustez de geração/streaming/colagem, não por economia de tokens. Nenhum modelo de IA foi executado, então "melhor para IA" **não está medido**.

## 6. Melhorias de design (o que antes exigia workaround)
B02 (login), fonte da rodada 1 vs 2.7. Antes: ícone num `@canvas` com retângulo + `@icon` (saía cortado no canto), fundo e centralização por `minh=800`, botão "link" feito de `@button`, senha em texto claro.
```mdx2
@column(bg="#f9fafb", pad=6, minh=800) {
  @card(w=full, maxw=400, place=center, pad=8, rounded=16, shadow=sm, border="#e5e7eb", bg="#ffffff", gap=4) {
    @row(gap=2, items=center) {
      @canvas(36, 36, padding=0) {
        @rect(0, 0, 36, 36, radius=10, fill="#4f46e5")
        @icon(18, 18, "bolt", 20, color="#ffffff")
      }
      @heading("Nimbus", level=3, fs=18, weight=bold)
    }
    @heading("Welcome back", level=1, fs=24, weight=bold, fg="#111827")
    @caption("Sign in to your account to continue", fs=14, fg="#6b7280")
  …
      @checkbox("Remember me", bind=remember)
      @button("Forgot password?", color=indigo)
    }
    @button("Sign in", block=true, bg="#4f46e5", fg="#ffffff", rounded=8)
    @button("Continue with SSO", block=true, disabled=true)
```
Agora:
```mdx2
@theme {
  background: "#f9fafb"
  primary: "#4f46e5"
}
@state email = "ana@nimbus.dev"
@state password = "secret"
@state remember = true
@column(grow=1, justify=center, items=center, pad=6) {
  @card(w=full, maxw=400, pad=8, rounded=16, shadow=sm, border="#e5e7eb", bg="#ffffff", gap=4) {
    @row(gap=2, items=center) {
  …
      @checkbox("Remember me", bind=remember)
      @link("Forgot password?", href="#forgot", fg="#4f46e5")
    }
    @button("Sign in", block=true)
```
Fundo pelo tema (cobre a superfície inteira), `@box`+`@glyph` no lugar do canvas, `grow=1` + `justify=center` para centralizar, `@link` real, `type=password`.

## 7. Melhorias de composição
Tabela com badges (B03, status Paid/Pending/Failed), cartões gerados por `@for` a partir de `@state`, `@component Stat` reutilizado 3× (B10), `@navitem` com ícone, botão com conteúdo, `@link` com conteúdo. Medição de reutilização (B10): declaração 110 tokens + 3 chamadas 109 = 219, contra 361 por extenso; ponto de equilíbrio em 2 instâncias.

## 8. Melhorias de responsividade
`@grid(cols=3, md.cols=1)`, `md.visible=false`, `surface.width`. B04–B06 e B10 verificados em 1440/768/390 px: **sem overflow horizontal** e texto presente. Largura da superfície arredondada a 8 px e com limite de taxa.

## 9. Evidências visuais
Pasta `docs/assets/phase27/` (comparativos 2.6 | 2.7 | referência, da esquerda para a direita):
* `compare-B02-desktop-2.6-2.7-reference.png`, `compare-B02-mobile-…`, `compare-B03-desktop-…`, `compare-B03-mobile-…`
* NextMD 2.7: `B04/B05/B06/B10-nextmd-2.7-{desktop,mobile}.png`
* Temas: `theme-home-saas.png`, `theme-bench-{saas,mono,devtools,editorial,enterprise}.png`
**Ressalva:** as capturas 2.6 de B02/B03 foram feitas com o documento **bloqueado**; parte da diferença visual vem do harness (seção 12), não da versão.

## 10. Resultados dos testes
CI completo executado **depois da última alteração de código**:
| Verificação | Resultado |
|---|---|
| `tsc --noEmit` | limpo |
| Vitest (unitário, integração, parser, round-trip, formatação, propriedades universais, composição, temas, responsividade, acessibilidade, geometria, isolamento, segurança) | **790 / 790** em 75 arquivos |
| Navegador, Chromium | 119 / 120 — **1 falha** (ver 11.1) |
| Navegador, Firefox | 119 passam, 1 pulado (120) |
| Navegador, WebKit | 119 passam, 1 pulado (120) |
| Guarda anti-skip silencioso (Phase 2.6) | mantida: com `NMD_BROWSER` definido, navegador ausente é falha, não skip |
Testes de comportamento visual real: `tests/browser/box-model.test.ts` (computed styles, bounding boxes, interação). Ambiente: Playwright local; **o contêiner oficial do Playwright não foi usado** nesta fase, e o resultado do WebKit é evidência de desenvolvimento, não de condição suportada (ADR-2.6-17).

### 10.1 Distribuição (arquivos principais)
`syntax-blocks` 21 · `parser` 13 · `print` 4 · `stream` 34 · `syntax-identifiers` 4 · `syntax-links` 9 · `syntax-responsive` 7 · `syntax-tables` 4 · `charts-custom` 5 · `dx` 16 · `style/*` (engine 17, adversarial 8, new-props 4, variant-parity 5, demo-themes 13, …) · `security/*` (227) · `isolated/*` 40 · `fuzz/*` 28 · browser 120 por motor.

## 11. Fuzzers, navegadores e segurança
* **Fuzzing:** 28 testes (6 arquivos). Padrão (150 execuções, semente 20261203), **2000 execuções** e **1000 com semente 7**: todos passam. Cobertura nova: `fuzz/blocks.fuzz.test.ts` (chaves desbalanceadas, escape, profundidade).
* **Segurança:** `sandbox="allow-scripts"` apenas e origem opaca (teste I1, 3 motores); broker, orçamentos e suíte `security/*` intactos. Novas superfícies (links, propriedades CSS, opções de gráfico, largura de superfície) e seus controles estão no adendo `docs/security/threat-model-2.6.md`. **Não houve revisão externa de penetração.** Prontidão para conteúdo hostil **não é declarada**.

### 11.1 Falha conhecida no Chromium (não escondida)
`a11y-protocol › modal … Escape closes it`: falhou na rodada final do CI e em **5 de 6** execuções isoladas na 2.7. **Falha 6 de 6 na linha de base 2.6 (`1e0d649`) neste mesmo ambiente, com o mesmo `TimeoutError`**: é anterior à 2.7, não regressão. Medido: com ≥ 30 ms entre o `fill` e o Escape passa 4/4; sem espera passa ~50 %. Ou seja, um Escape enviado quase junto com um evento de input se perde. **Causa não confirmada**; hipótese não verificada: descarte por limite de taxa de escrita herdado da 2.6. Não alterei o teste para escondê-la. Em Firefox e WebKit passa.

## 12. Desempenho (Node, 3 rodadas × 30 execuções por documento, mediana das medianas, ms; mesmo conteúdo em cada gramática)
| Documento | parse 2.6 → 2.7 | compile 2.6 → 2.7 | resolve 2.6 → 2.7 | reativo 2.6 → 2.7 |
|---|---|---|---|---|
| b03 | 0,33 → 0,24 | 0,41 → 0,37 | 0,32 → 0,40 | — |
| dashboard | 0,12 → 0,14 | 0,29 → 0,30 | 0,10 → 0,10 | — |
| diagram | 0,25 → 0,27 | 0,45 → 0,45 | 0,16 → 0,21 | — |
| simulator | 0,25 → 0,27 | 0,43 → 0,45 | 0,14 → 0,15 | 0,004 → 0,004 |
| todo | 0,15 → 0,16 | 0,21 → 0,22 | 0,09 → 0,09 | 0,066 → 0,072 |
Memória (heap retido por 100 runtimes): 1,2–4,4 MB, **igual** nas duas versões (±0,02). Navegador, NextMD isolado: tempo até pronto 90–94 ms (2.6: 93–102 ms). **Leitura honesta:** dentro do ruído; `resolve` em documentos com muitas caixas tende a ser +10–25 % mais lento (b03, diagram), sem consistência entre rodadas. Brutos em `benchmarks/results/phase27-perf-*.json`; script `benchmarks/phase27-perf.ts` (a linha de base 2.6 foi medida num worktree do commit `1e0d649`). Responsividade (`setSurface`) e geometria: o micro-benchmark de resize não é discriminante (≈ 0,001 ms, a medição não exercita documentos dependentes de `surface.width`); geometria segue coberta pelo teste de estresse de 5000 itens (passa nos 3 motores) — **não** há medição nova de geometria 2.6 vs 2.7.

## 13. Bundles (gzip KiB; orçamentos da 2.6 **não alterados**)
| Unidade | Medido | Orçamento |
|---|---:|---:|
| host | 237,1 | 240 |
| entrada isolada | 14,4 | 15 |
| guest (JS+CSS) | 174,1 | 180 |
| **worker** | **91,7** | **92** |
| agregado não confiável | 280,2 | 285 |
| agregado confiável/estático | 246,1 | 248 |
Houve um estouro intermediário do worker (92,9 KiB) por causa de `complete()` como método de classe; resolvido removendo-o da classe (ADR-2.7-07), **sem** subir o orçamento. Folga do worker: 0,3 KiB — qualquer funcionalidade nova no runtime vai exigir decisão sobre o orçamento.

## 14. Comparação de tokens, fidelidade e custo de edição
Ver `docs/relatorio-expressividade-rodada2.md` (tabelas completas). Resumo (o200k): B01 255 · B02 390 · B03 967 (NextMD 2.7) contra HTML+CSS 376/829/2033, Tailwind 278/676/2335, Bootstrap 296/715/2166, React+Tailwind 405/795/1712, React+CSS 513/1010/2014. **B03 cresceu 44 % vs 2.6** (670 → 967): +50 de sintaxe, o resto é conteúdo que a 2.6 não tinha. **Custo de edição subiu** (E1 19→78, E2 28→164, E3 12→65) e o NextMD deixou de ser o menor em edição. Fidelidade (pixelmatch vs HTML+CSS): B02 desktop 4,2 → 1,5 %; B03 tablet 10,4 → 2,5 % (efeito do harness). **B04–B10 não têm baselines concorrentes: sem comparação.**

## 15. Limitações
### 15.1 Corrigidas (com teste; "falhava antes" só onde eu verifiquei — ver `docs/phase-2.7/limitations-regression.md`)
Círculo 40×40 e caixa unificada; fundo da superfície; header/sidebar no shell; componentes em tabelas; links; variantes inline×externas (L8); personalização de gráficos; responsividade; ambiguidade identificador×string; `grow` não preenchia (falhava antes); `@card(pad=0)` ignorado (falhava antes); `@navitem(icon)` ignorado. **L7 e L12 não eram defeitos de estilo**: eram o estado bloqueado do harness (`opacity .75 !important`).
### 15.2 Restantes
`@text` em fluxo normal; texto de gráfico escala com a largura; altura de `@scrollarea` não flexível; nomes de borda por lado crípticos (`bb`); `@for i, x` (ordem índice, item) sem diagnóstico melhor; nome de tema com hífen sem diagnóstico melhor; breakpoints definidos por tema; colapso do `@shell` por largura; slots tipados e conteúdo padrão de slot; inspetor visual de estilo computado; LSP; o teste de Escape do modal no Chromium (11.1).

## 16. Definition of Done (§32), item a item
| Item | Estado |
|---|---|
| Blocos explícitos; indentação não determina hierarquia; Markdown funcional; parser e printer consistentes; formatador; exemplos migrados; ambiguidade de argumentos (regra enum) | **Atendido** |
| Modelo de caixa; primitivas visuais; propriedades universais consistentes | **Atendido com lacunas** (gradientes/transformações/extras de tipografia não feitos; `@text` ausente) |
| Responsividade funcional; tabelas ricas; links com política de segurança; temas inline e externos com a mesma semântica; reatividade local; fronteiras da 2.6 | **Atendido** |
| Gráficos com personalização adequada | **Parcial** (legenda multi-série, títulos de eixo, escalas log/tempo, barras empilhadas, gauge: não feitos) |
| Qualidade visual padrão demonstrada | **NÃO atendido**: o visual padrão embutido não foi redesenhado; só há cinco temas de demonstração (botões, cartões, tokens) |
| Playground atualizado | **Parcial** (formatar, galeria de temas, completar valores; sem redesenho de layout, sem teste automatizado) |
| Dogfooding funcional | **Parcial** (protótipo migrado, 5 temas; defeitos visuais registrados) |
| Limitações do benchmark com testes de regressão | **Atendido com ressalvas** (apenas 2 de 14 comprovadamente falhando antes) |
| Benchmarks reexecutados | **Parcial** (B01–B03 completos; B04–B10 só NextMD; sem baselines concorrentes) |
| Documentação humana e de IA; pacote independente | **Atendido**, com os limites declarados |
| Testes obrigatórios executados; CI completo após a última alteração | **Executado**, com **1 falha** conhecida no Chromium (11.1) |
| Execuções de IA (frio/quente) | **Não executadas**; nenhuma métrica de IA reportada |

## 17. Matriz de rastreabilidade (de `docs/phase-2.7/traceability.md`)
| § | Requirement | Status | Evidence / what is missing |
|---|---|---|---|
| 3 | Audit, branch, baseline, matrix | Done | this file; branch created; historical benchmark results untouched |
| 4 | Explicit `{ }` blocks, no indentation structure, one parser | **Done** | `packages/parser/src/parser.ts`; legacy parser removed from the product; `tests/syntax-blocks.test.ts` |
| 4.1 | Leaf components without blocks; formal rule when a block is required | Done (syntax) / Partial (schema) | `docs/language/grammar.md` §2; the schema-level `body` kind already drives the `unexpected-body` warning; no new per-component "block required" flag |
| 4.2 | Structural directives share the syntax (`@if/@else/@for/@component/@slot/@theme/@style…`) | Done | all use the same block rule |
| 4.3 | Markdown compatibility, fences, braces in strings/URLs, escapes, incomplete blocks, formal grammar | Done | grammar §3–§5, hand-written scanner, tests + fuzz |
| 4.4 | Compact one-line blocks | Done | `@row { @glyph("x") @caption("y") }`; components only |
| 5 | Identifier/string ambiguity | Partial | ADR-2.7-02 + `tests/syntax-identifiers.test.tsx` (enum props). `string`/`color`/`url` shadowing diagnostic **not** implemented |
| 6 | Parser/AST/printer/formatter/diagnostics/highlighting/limits/round-trip/fuzz | Done (syntax scope) | `formatSource`, `nextmd fmt`, `tests/fuzz/blocks.fuzz.test.ts`; playground highlighter patched for `{ }` (not visually re-verified in the browser). **Editor error recovery beyond the existing diagnostics: not started** |
| 7 | Unified box model (size + appearance on one box; 40×40 circle) | **Done** for @box/@row/@column/@card (real-browser tests, 3 engines) | `tests/browser/box-model.test.ts`; sized wrapper makes the visible element fill it. Not yet covered: every other component type (controls, charts) — they keep wrapper+inner behaviour |
| 8 | Design primitives (`@box @text @link @image @stack…`, consolidation audit) | Partial | `@box` added (generic container). No consolidation audit; `@link` not started |
| 9 | Universal visual properties (dimensions, spacing sides, gradients, per-corner radius, typography, positioning, transforms, filters…) | **Partial** — rounded per-corner, tt, clamp, fblur, backdrop, gapx/gapy, mx/my, pos+insets implemented and tested (`tests/style/new-props.test.tsx`, browser box-model); gradients/transforms/typography extras not done | existing universal props unchanged |
| 10 | Surface background; `@shell` regions (header not a 3rd column) | **Done** (scope below) | `background` token paints the document root, and an `application` surface is filled completely; `@shell` has top/middle/bottom regions with independent scroll. Not done: shell collapse still follows the viewport media query, not the surface width (needs §11) |
| 11 | Container-based responsiveness (breakpoints, `md.cols`) | **Partial** | `@grid(cols=4, md.cols=2, sm.cols=1)` on any property, driven by the surface width, re-resolved on resize without remount, rate-limited; real-browser resize test on 3 engines. **Not done:** breakpoints are fixed (sm 640 / md 1024 / lg 1280), theme-defined custom breakpoints pending; no responsive `@shell` collapse by surface width yet; precedence with variants/states not formalised |
| 12 | Rich composition (buttons/links/badges/nav items with children) | **Partial** | `@button` and `@link` take content blocks (same implementation as the compact form); nested interactive controls are an error. **Not done:** badge, navitem, tabs, cards headers, dialogs, composed inputs; no `@text` primitive (name clashes with canvas `@text`, decision pending) |
| 13 | Rich semantic tables | **Partial** | `@table { @thead/@tbody/@tfoot/@tr/@th/@td }` renders a real `<table>`; cells hold any component; align, colspan, striping, hover, overflow scroll; `@for` generates rows. **Not done:** resizable columns, row selection, sticky headers, per-row states; the compact `a | b` text form is the data-oriented shortcut that already existed |
| 14 | `@link` with policy | **Done** for anchors, external, mailto/tel | `#id` stays inside the document; external goes to the host as `link.open` (deny-by-default under a security profile); relative/`javascript:`/`data:`/`file:`/protocol-relative are blocked with a diagnostic. **Not done:** navigation between NextMD pages (`@page/@outlet` integration) |
| 15 | Chart customization | **Partial** — aspect, color(s), stroke, grid, axes, legend (donut), labels, markers, tooltip, ymin/ymax, ticks, curve, gradient, radius on bar/line/area/scatter/donut/pie/radar; options bounded and colors sanitized. **Not done:** multi-series legend for line/bar, per-axis titles, log/time scales, stacked bars, gauge options | `tests/charts-custom.test.tsx`, browser `chart customization` |
| 16 | Theme consistency (L7, L8, L12) | **Done as far as reproducible** — L8 fixed (root cause: built-in variant names). L7 and L12 do **not reproduce** on the current build (exact colour `#4f46e5` rendered; disabled navitem has opacity .5 + not-allowed); cause of the original reports not identified — plausibly fixed by the unified box model, unconfirmed. Locked with regression tests | `tests/style/variant-parity.test.tsx`, browser `theme consistency regressions L7/L12` |
| 17 | Default design system + five demonstration themes | **Partial** — five themes (`themes/saas, mono, devtools, editorial, enterprise .nmdtheme`) use only `@theme/@style/@variant`; no renderer code mentions them; AA contrast checked on declared tokens; applied in 3 real engines. **Not done:** redesign of the built-in default look; themes cover buttons/cards/tokens only (no per-theme table/nav styling); theme names cannot contain `-` (parsed as an expression, confusing diagnostic — DX finding) | `tests/style/demo-themes.test.tsx`, browser `demonstration themes` |
| 18 | Advanced component authoring | **Partial** — new diagnostics: parameter typo suggestion, `duplicate-param`, `unused-children` (content passed to a component with no `@slot`; handles `@slot` inside `@if`). **Not done:** typed slots, default slot content, static recursion detection (runtime limit only), per-component style API | `tests/dx.test.tsx` (§18 block) |
| 19 | Preserve reactivity | Done | all 697 pre-existing unit tests + 89 Chromium browser tests pass after migration; reactive behaviour unchanged |
| 20 | Security invariants | Preserved for what changed | isolation/CSP/broker/limits untouched; parser limits kept and tested. New visual properties: n/a (none added) |
| 21 | Developer experience (formatter, diagnostics, autocomplete, "did you mean") | **Mostly done** — formatter (`nextmd fmt`), precise block diagnostics, "did you mean" for components, props, enum values, breakpoints, variants, named styles and component parameters; `complete(registry, source, offset)` (pure, bounded, works on non-parsing documents: components, directives, declared `@component`, property names, enum/boolean/variant/style values, state names in `{{ }}`); `host.schemas()` introspection and `inspectStyle` already existed. **Not done:** computed-style inspector UI, completion of token/theme names and of `@for` loop variables, LSP/editor integration (`complete` is a library function only) | `tests/dx.test.tsx` |
| 22 | Token impact measured | Done | `docs/phase-2.7/token-impact.md` (+4.5 % o200k on 34 documents) |
| 23 | Playground redesign | **Partial** — added: `Formatar` button (same formatter as `nextmd fmt`, idempotent), demo-theme gallery in the Tema tab (inserts a `.nmdtheme` from /themes + `@useTheme`), value completion (enum/boolean/variant/style) from the shared `complete()`. Checked by hand in the browser pane (theme applies, format idempotent); **no automated playground test**. **Not done:** layout redesign, responsive/mobile playground, computed-style inspector, token-cost panel | manual |
| 24 | Dogfooding site rebuilt | **Partial** — the existing site now runs on the five `/themes` files (selector, page background painted by the theme), docs text and example moved to `{ }` syntax; interactive counter, theme switch and source modal verified in real Chromium (`benchmarks/expressiveness/dogfood/shoot.ts`, screenshots in `screenshots/dogfood/`). **Known visual defects:** theme selector wraps over several lines in the sidebar; charts scale up too large on wide screens (fixed 480 viewBox); one favicon 404. **Not rebuilt from scratch**: it is the prototype, migrated | `screenshots/dogfood/result.json` |
| 25 | Second benchmark round | **Partial** — B01–B03 re-run on 2.7 with the corrected harness (2.6 results preserved in `results/round1-nextmd-2.6/` and `screenshots/*/nextmd-2.6-*`), B04–B10 written and rendered for NextMD 2.7 (0 diagnostics, no horizontal overflow at 1440/768/390). **Not done:** baselines for B04–B10 in the five other technologies (so NO token/fidelity comparison exists for them); B07–B09 baselines; Mode C (reusable system) except one NextMD reuse measurement; AI generation runs (none executed, no AI metric reported). See `docs/relatorio-expressividade-rodada2.md` | `results/*round2*.json`, `tokens.csv`, `edits.csv`, `perf.json` |
| 26 | Benchmark limitations as regression tests | **Done with caveats** — see `docs/phase-2.7/limitations-regression.md` (which tests were shown to fail before the fix, which only have controls) | see that file |
| 27 | Updated AI authoring package | **Done** — `docs/ai/llms.txt` (4,895 o200k tokens; was 4,470) documents only the new syntax; 11 validated examples (real parser/compiler/renderer); modules: syntax, styles-themes, layouts-responsive, tables-links-charts + the four earlier ones; independent ZIP with briefs B01–B10, no NextMD solutions (line-overlap check), validator included. **Not done:** modules for states/events/primitives beyond the existing ones; no AI model was run against the package | `reports/nextmd-ai-validation-package.zip`, `results/ai-docs.json` |
| 28 | Testing (Firefox/WebKit, etc.) | Partial | 727 unit tests pass; Firefox 88 pass/1 skipped and WebKit 88 pass/1 skipped (suite guard satisfied); Chromium 88/89: the test `a11y-protocol › modal: opens… Escape closes it` is **intermittent on this machine** — it fails identically on the untouched baseline `fd261cc` (2 failures in the full file, 6/6 when run alone), so it is not caused by the syntax change; root cause not investigated, recorded as an open environmental issue |
| 29 | Performance / budgets | Partial | no budget changed; incremental parser re-parses only the open top-level item (no nested memo): a single very large top-level block costs O(size) per chunk — **to be measured** against Phase 2.6 numbers |
| 30 | Documentation | Partial | spec §1–§2, grammar, philosophy, ADR-2.7-01/02, token impact; `docs/styling.md` and security docs still describe unchanged behaviour |
| 33 | Final report | Not started | |
| id | Limitation | Status |
|---|---|---|
| L-box | size on wrapper, appearance on inner element | **Fixed** (box tests) |
| L-bg | `background` token does not paint the surface | **Fixed** (test + negative control) |
| L-shell | `@shell` header becomes a third column | **Fixed** (test; legacy header-in-main shape still tested) |
| L-table | table cells text only | **Fixed** (rich table tests) |
| L-link | no link component | **Fixed** (link tests, 3 engines) |
| L7 | B02 primary button paler than reference | **Does not reproduce** on the current build; regression test added; cause unconfirmed |
| L8 | `@variant(button.ghost)` works in `.nmdtheme` but not inline `@theme` | **Fixed**. Real root cause: built-in variant names (not inline vs external). Regression: `tests/style/variant-parity.test.tsx`. L7 and L12 remain open. |
| L12 | disabled navitem not visually disabled | **Does not reproduce** on the current build; regression test added; cause unconfirmed |
| responsive | breakpoints only via `surface.width` ternaries | **Fixed** (prefixed args + resize test) |
| ambiguity | `type=email` with `@state email` (independent experiment) | **Fixed** with regression test and a negative/positive control |

## 18. Estado do Git
* Branch `phase-2.7-design-language`, rastreando `origin` (`github.com/dsnsilvf/NextMD`, público), branch padrão do repositório.
* 15 commits desde `1e0d649`; este relatório entra no commit final.
* Sem merge; sem publicação de pacotes; nenhum orçamento alterado.
* Worktree temporário da 2.6 usado nas medições (`/tmp/nm26`) removido ao final.

## 19. Diretriz final (§34)
Simples como Markdown: **sim** para interfaces simples (cartão, formulário). Expressiva por composição: **sim**, demonstrado em B03/B04/B05/B06/B10 com 0 diagnósticos. "Otimizada para IA": **não medido** (nenhuma execução de IA); o que se mediu é custo em tokens, e ele **subiu** com a sintaxe. Liberdade de design: **parcial** — os temas e as propriedades cobrem muito, mas ainda há workarounds (seção 15.2).
