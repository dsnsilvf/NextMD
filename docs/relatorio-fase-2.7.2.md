# NextMD — Fase 2.7.2: Identidade Visual e Excelência de Design (relatório PARCIAL)

Branch `phase-2.7.2-visual-excellence` (a partir da 2.7.1). Nada foi mesclado, publicado ou implantado. A Fase 3.0 continua suspensa. Este relatório separa **feito e verificado**, **parcial** e **não feito**; nenhum item pendente é apresentado como concluído.

## 1. Resumo executivo
O tema padrão foi redesenhado (claro e escuro), o host passou a poder definir o esquema de cor também no modo isolado, os textos internos foram localizados (inglês padrão, pt-BR incluído), há uma galeria de componentes no playground, 11 interfaces de referência no modo Default, um protótipo de site em NextMD, um tema Custom (`aurora`) e regressão visual por engine (Chromium, Firefox, WebKit).
Depois de uma primeira versão que o dono do projeto considerou "interessante, mas longe de Tailwind/shadcn", foi feita uma **comparação real lado a lado** (Tailwind × shadcn/ui × NextMD, mesma folha de componentes) e o design foi corrigido a partir dela.
**Não** está concluído: auditoria visual de todos os componentes (ver matriz), interfaces Custom (só 1 tema + o site), `@list` com itens compostos, títulos de eixo/escala log em gráficos, mensagens de validação localizadas, comparação com referências externas (Linear/Vercel/Geist) e o estudo humano.

## 2. Estado inicial e final
* **Inicial (2.7.1):** CI verde, 969 testes Vitest, orçamentos iguais aos da 2.7.1. Capturas "antes" em `docs/phase-2.7.2/before/` (+ `audit-baseline.md`).
* **Final:** 1016 testes Vitest passam (CI verde); browsers 154/153/153; regressão visual 16 casos por engine; ver seção 9.

## 3. Decisões de design
1. **Neutro primeiro.** Primário quase-preto no claro e quase-branco no escuro (como shadcn). O azul ficou só nos gráficos (`--nmd-c1`). Primeira versão com acento azul foi **rejeitada pelo dono**; mudança feita e justificada pela comparação.
2. **Tokens públicos**, não estilos privilegiados: tudo é `--nmd-*` (bg, surface, surface2, border, input, fg, muted, accent, accent-fg, ring, info/ok/warn/err, c1–c6, shadow-xs). Um `.nmdtheme` ou o host sobrescreve qualquer um; os 5 temas existentes e `aurora` transformam os mesmos documentos sem contaminação do tema novo (`docs/phase-2.7.2/themes/`).
3. **Controles desenhados em CSS** (checkbox, rádio, switch, seta do select), sem imagens (compatível com a CSP). Só no modo `extend`; `replace`/`unstyled` mantêm seu contrato.
4. **Badge** ganhou `variant` (default/secondary/outline/destructive), consistente com `@button`; `color` continua para tons semânticos.
5. **Escopo de CSS sem custo oculto:** descoberto que o Tailwind varria o repositório inteiro (`@import "tailwindcss"` sem `source(none)`), inflando o bundle do guest em ~4,8 KiB com arquivos de benchmark. `source(none)` + fontes explícitas devolveu o guest a 174,7 KiB (abaixo dos 176,2 da 2.7.1).

## 4. Referências visuais
* **shadcn/ui:** fontes reais (`apps/v4/registry/new-york-v4/ui/*.tsx`, commit 28ec0d7) e tema zinc (`registry/themes.ts`) obtidos do GitHub; usados na comparação (`benchmarks/visual-compare/`).
* **Tailwind:** v4 (build de navegador). A coluna "Tailwind" é autoria minha de uma folha típica de utilitários, **não** uma referência oficial.
* **Linear, Vercel, Geist, Tailwind Plus, Radix:** **não consultados** nesta fase (sem comparação). Fonte Geist/Inter não é carregada (cai na fonte do sistema) em nenhuma das três colunas.

## 5. Paleta (tema padrão)
Claro: bg `#fff`, surface `#fff`, surface2 `#f4f4f5`, border `#e4e4e7`, input `#c4c4ca`, fg `#18181b`, muted `#62626a`, accent `#18181b` (fg `#fafafa`), info `#2563eb`, ok `#15803d`, warn `#b45309`, err `#dc2626`, c1 `#2563eb`.
Escuro: bg `#09090b`, surface `#18181b`, surface2 `#27272a`, border `#27272a`, input `#3f3f46`, fg `#fafafa`, muted `#a1a1aa`, accent `#fafafa` (fg `#18181b`), c1 `#60a5fa`.
OKLCH **não** foi adotado (hex literal); o teste de contraste lê os tokens direto do `theme.css`.
**Contraste (WCAG 2.x, automatizado):** 39 pares verificados nos dois esquemas (texto ≥ 4,5:1). Dois tokens falharam e foram escurecidos (`muted`, `input`). **Limitação:** a borda de input (~1,5:1) fica **abaixo** de 3:1 (WCAG 1.4.11 para limites de componentes); mitigada apenas pelo anel de foco. Também: a auditoria de acessibilidade do host **ignora** cores vindas de variáveis CSS (reporta 0 pares no tema padrão) — por isso o teste dedicado.

## 6. Escalas
* **Tipografia:** corpo 14 px (shadcn usa 14 em componentes e 16 em prosa; aqui a prosa também é 14), line-height 1.6; h1 1,875 rem, h2 1,5 rem, h3 1,125 rem; mono do sistema. Fonte padrão `Geist, Inter, system-ui…` (sem carregar arquivos).
* **Espaçamento:** unidade de 4 px (`gap`/`pad` em unidades de 4 px; documentado como armadilha: `gap=12` = 48 px).
* **Raio:** padrão 8 px (`--nmd-radius`); card herda.
* **Sombra:** `--nmd-shadow-xs` (claro/escuro).
* **Densidade:** tokens existentes `compact`/`comfortable`/`spacious` (0,75/1/1,3); **não** foi criado um quarto nível.

## 7. Variantes
Botão: primary, secondary, outline, ghost, danger, (link via `@link`); tamanhos sm/md/lg/icon. Badge: default/secondary/outline/destructive + tons. Alert: info/success/warning/error (card neutro com glifo colorido). Estados: hover, focus-visible (anel), active (leve escala), disabled (opacidade + `not-allowed`), invalid (borda+anel destrutivo), checked/selected. **Loading e expanded:** existem de antes; não reauditados visualmente.

## 8. Comparação Tailwind × shadcn × NextMD
`benchmarks/visual-compare/` (README, `build.ts`, `capture.ts`, `sheet.mdx2`, `out/comparison-{light,dark}.png`). Diferenças achadas **antes** da correção: controles nativos, rótulo antes do checkbox, switch escuro invisível, badge/alert azuis, tabela com borda e faixa, card apertado, superfície escura quase igual ao fundo. Corrigidas. **Ainda diferentes:** texto base 14 px vs 16 px, badge de status em tons semânticos (não secondary/destructive), slider nativo com `accent-color`, select só com seta custom.

## 9. Verificação
Rodada final, depois da última alteração de código, sem outra carga na máquina:
* `npm run ci`: typecheck, **1016 testes Vitest (92 arquivos) passam**, build e orçamentos OK (`exit 0`).
* `npm run test:browsers`: **Chromium 154/154; Firefox 153 + 1 skip esperado; WebKit 153 + 1 skip esperado** (o skip é o teste I5 da 2.6/2.7.1).
* Fuzz `FUZZ_RUNS=2000` + `tests/security`: 23 arquivos, **272 testes passam** (rodada anterior ao último ajuste de CSS; o último ajuste não toca runtime/segurança).
* Evidência desfavorável preservada: numa rodada anterior o WebKit reprovou 3 casos de acessibilidade (slider sem foco visível por causa do novo estilo de foco). Era regressão real minha; corrigida e coberta pelo teste existente (`a11y-audit`). Também houve falhas intermitentes de browser e timeout de worker sob carga de memória, que sumiram ao rodar isoladas.
* Contraste: 39 testes de tokens passam; ressalva da borda de input na seção 5.

## 10. Matriz de auditoria
`docs/phase-2.7.2/component-audit-matrix.md` (gerada por `benchmarks/visual/matrix.ts`). **Critério honesto:** "revisado" = aparece em interface/galeria renderizada e inspecionada. Só uma fração dos 153 componentes foi revisada; os demais constam como **NÃO**.

## 11. Breaking changes
1. Textos internos padrão passam a **inglês** (antes pt-BR hard-coded); 5 testes ajustados. Host escolhe `locale`/`messages`.
2. `maxw=70%` (porcentagem sem aspas) deixa de virar 70 px: agora é porcentagem. (Exceção: `offset=`/`@keyframe(50%` continuam numéricos.)
3. `@item` (menus) passa a aceitar bloco; `text` deixa de ser obrigatório.
4. Aparência padrão mudou (primário neutro, badge/alert/tabela/card): documentos que dependiam do azul padrão mudam de cor.
5. Seletores do tema escuro: tokens de superfície alterados.

## 12. Funcionalidades
* Canal de esquema host→guest (`config.colorScheme`, `lockTheme`, `view.setColorScheme()`), teste em browser.
* i18n (en, pt-BR; chaves: open, close, previous, next, back, continue, remove, loading, noResults, navigation).
* Menus com itens compostos (`nested-interactive` impede controles dentro).
* Gráficos: texto dos eixos com tamanho constante em px (dívida da 2.7.1).
* Galeria no playground (aba "Galeria"): esquema, densidade, tema (5 + padrão), idioma, largura; código ao lado; runtime real.
* 11 interfaces Default (`benchmarks/visual/interfaces/default/`): autenticação, dashboard, tabela administrativa, mensageria, configurações, documentação, landing, e-commerce, app shell, formulário, Markdown com componentes.
* Site protótipo (`benchmarks/visual/site/home.mdx2`) + `aurora.nmdtheme` (gradientes, sombras coloridas, pílulas). Sem deploy.
* Regressão visual por engine (`tests/browser/visual.test.ts`, baselines em `tests/browser/__visual__/<engine>/`; 4 interfaces × claro/escuro × desktop/mobile).

## 13. Pendências (explícitas)
* Auditoria visual dos componentes restantes (matriz).
* Interfaces **Custom** além do site/`aurora`; versão Custom de cada uma das 12.
* A 12ª interface ("galeria de componentes personalizados") não existe como documento; a galeria é do playground.
* `@list` com itens compostos (menus e células de tabela já aceitam; lista não).
* Títulos de eixo e escala logarítmica nos gráficos; mensagens de validação e "de N" da paginação localizados.
* Refino por componente de tabs/accordion/combobox no escuro; slider e select totalmente customizados (cortados por orçamento).
* Comparação com Linear/Vercel/Geist/Tailwind Plus; fonte Geist/Inter real.
* Estudo humano; avaliação subjetiva fica **separada** das automáticas (não há nota numérica).
* Tablet e superfícies embutidas pequenas: capturadas pelo `shoot.ts`, mas só desktop/mobile têm baseline automatizado.

## 14. Orçamentos de bundle (KiB gz; limites inalterados)
host 237,3/240; isolated 14,6/15; guest 174,7/180; worker 90,7/92; agregado não confiável 280,2/285; agregado confiável 245,5/248; playground JS 670,5/690; **playground CSS 9,0/9 (rente ao limite; foi preciso cortar CSS secundário do playground e do tema para caber)**. Nenhum limite foi aumentado. Novo CSS no tema só cabe se algo equivalente sair, ou com decisão explícita sobre o limite.

## 15. Segurança
Nenhuma mudança em CSP, brokers, backpressure ou limites. O esquema de cor é **só do host** (mensagem `scheme`; o documento não a define); `messages` do host filtram chaves conhecidas, strings ≤120 caracteres. Controles customizados usam CSS puro (sem imagens/data URIs). Fuzz (`FUZZ_RUNS=2000`) e testes de segurança: ver seção 9.

## 16. Estado do Git
Branch `phase-2.7.2-visual-excellence`, commits à frente da 2.7.1 listados por `git log phase-2.7.1-design-completeness..HEAD`. Nada empurrado, nada mesclado. ZIPs são arquivos de repasse (`*.zip` ignorado), fora do histórico.

## 17. Reprodução
```bash
npm run ci
npm run test:browsers
NMD_UPDATE_VISUAL=1 NMD_BROWSER=chromium npx vitest run tests/browser/visual.test.ts   # refazer baselines
npx tsx benchmarks/visual/shoot.ts <saida> benchmarks/visual/interfaces/default          # capturas claro/escuro
npx tsx benchmarks/visual-compare/build.ts && npx tsx benchmarks/visual-compare/capture.ts # Tailwind x shadcn x NextMD
npx tsx benchmarks/visual/matrix.ts                                                       # matriz de auditoria
```

## 18. Limites
Nada aqui prova qualidade visual universal; as capturas são inspeção visual minha, não métrica. Uma primeira versão do design foi rejeitada pelo dono e refeita. Ambiente: máquina com pressão de memória (kswapd alto) tornou lentos testes pesados (a auditoria de props universais leva ~35 s isolada e chegou a 125–245 s sob carga, causando timeout de worker no Vitest); isso é carga do ambiente, não regressão (medi o mesmo teste em 8 commits da fase: 34–39 s isolado).
