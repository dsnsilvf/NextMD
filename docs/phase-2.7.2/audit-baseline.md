# Fase 2.7.2 — auditoria visual do estado inicial (2.7.1)

Baseline reproduzido na branch `phase-2.7.2-visual-excellence`: `npm run ci` verde, **969** testes Vitest (o relatório da 2.7.1 dizia 960; 9 testes foram adicionados depois), orçamentos de bundle iguais aos da 2.7.1.

Capturas "antes": `docs/phase-2.7.2/before/` (runtime isolado real, Chromium, 3 tamanhos). Documento de prova sem tema próprio: `benchmarks/visual/docs/probe-default.mdx2`. Gerador: `benchmarks/visual/shoot.ts`.

## Observações objetivas (a partir das capturas)
1. **Modo escuro inalcançável no modo isolado.** O mesmo documento, renderizado com `prefers-color-scheme: dark` e também com `mode: dark` no tema, sai claro. O guest só lê `html.dark`/media query dentro do iframe, e o host não tem canal para informar o esquema. Isto contradiz o requisito "o host define o tema" para o modo mais seguro. **Captura "2.7.1 Dark" do tema padrão ainda não existe**; será feita pelo renderer confiável (playground) ou, se possível, depois do canal host→guest.
2. Tipografia padrão cai em fonte do sistema (Noto Sans na máquina de teste); sem escala definida; h1 sem letter-spacing/ritmo.
3. Botões em `@row(gap=12, wrap=false)` aparecem com ~48 px entre si, não 12: espaçamento não bate com o `gap` declarado (a investigar: margem/largura dos botões).
4. ~~`@card` ultrapassa a borda direita~~ — **retratado**: era artefato do meu harness (margem de 8 px do body da página). Com margem 0 o card cabe.
5. Controles nativos: `select`, `checkbox` sem estilo próprio; rótulo do checkbox/switch antes do controle e sem alinhamento padrão.
6. `@badge` (pílula) e `@chip` (retângulo) têm formas e densidades inconsistentes lado a lado.
7. Gráficos: rótulos de eixo grandes demais e dependentes da largura (dívida já conhecida).
8. `@progress` não apareceu no documento de prova dentro de `@row` (a investigar; pode ser largura 0).
9. Documentos A–G (temas próprios) mostram boa composição mas herdam essas mesmas arestas dos componentes.

Estas são observações de leitura visual de uma pessoa/agente, **não métricas**.

## Plano desta fase (ordem de prioridade do spec)
tokens do tema (neutros, OKLCH com fallback, light/dark) → canal de esquema host→guest → escala tipográfica/espaçamento/radius/sombra → componentes por matriz de auditoria → Markdown → composição (menu/lista/célula) → gráficos → i18n → galeria → 12 interfaces → site → regressão visual (3 engines) → relatório + ZIP.

## Atualização: canal de esquema host→guest (feito)
`GuestConfig.colorScheme/lockTheme` + `view.setColorScheme()` (mensagem `scheme`, só do host; o documento não consegue definir). Teste `tests/browser/scheme.test.ts` (troca ao vivo; `mode` do documento só vale sem `lockTheme`). Capturas "2.7.1 Dark" do tema padrão agora existem em `before/`. Nota: o root do runtime é transparente por desenho; o **host** pinta o fundo da página (o harness usa #0f1420, o `--nmd-bg` escuro da 2.7.1). Observado também: o documento usa `@theme { mode: … }` (anônimo); `@theme(nome)` só define um tema nomeado.
