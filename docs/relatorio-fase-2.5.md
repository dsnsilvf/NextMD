# Relatório final — NextMD Fase 2.5 (estilo avançado, superfícies e geometria)

O sistema **não** é declarado completamente seguro. Esta fase foi entregue **parcialmente**; a seção 3 lista o que não foi feito. Nada foi publicado.

## 1. Implementado (branch `phase-2.5-styling`)
* **Motor de estilo** (`@nextmd/core` `style.ts`): propriedades visuais tipadas (nunca CSS bruto), cascata em camadas com rastreio de origem, allowlist final `safeDecl`, regras geradas por instância com deduplicação, contagem de referências e teto (1200 regras).
* **Tokens** (13 famílias, referências com detecção de ciclos, validação após resolução, tokens protegidos do host), **temas** (`@theme(nome)`, `@useTheme` reativo preservando estado/DOM, `@scope`, arquivos de tema estáticos, biblioteca do host), **`@style` nomeados, `@variant`**, **estados visuais universais** (hover…locked; disabled/locked vencem).
* **Modos do design system**: extend / replace / unstyled (ver limitações), troca em tempo de execução.
* **Política do host** host→superfície→instância que só estreita (`mergeStyling`).
* **Superfícies** inline/panel/application/canvas com capacidades (interseção) e limites (mínimo); variável `surface` somente leitura (arredondada a 8 px, ≤ 12 atualizações/s).
* **Layouts e navegação interna**: shell, header, sidebar, main, footer, navigation, navitem, toolbar, breadcrumb, splitpane (teclado), scrollarea, layer, `@page`/`@outlet`; features `layouts`, `navigation`, `sidebar` sujeitas a capacidade.
* **Geometria**: star, ngon, triangle, diamond, arc, sector, ring, arrow (entradas finitas e limitadas), gramática estrita de `path` (`sanitizePath`).
* **Introspecção**: `host.schemas()` (props, tipos, defaults, estados, slots, eventos, props reativas/animáveis) e `instance.inspect()`.
* 6 exemplos de arquivo único em `examples/style/` (compilam e renderizam em teste); `docs/styling.md`.

## 2. Evidências
* `tsc -b` limpo; **578 testes em 49 arquivos passam** (novos: `tests/style/{engine,layout,introspect,examples,adversarial}`, `tests/canvas-geometry`). 9 testes legados foram atualizados por mudança intencional de semântica (aparência agora no elemento do componente via regras geradas; `<style data-nmd-styles>` permitido no invariante de render).
* Adversarial: 6 cargas de injeção (`url()`, `expression()`, `</style><script>`, `@import`, escapes `\00`, fechamento de bloco) em tokens, `@style`, estado e props — nenhuma chega ao CSS gerado nem cria `<script>`; token protegido não é sobrescrito; bomba de geometria acima do limite não desenha (diagnosticada). A injeção acima é cobertura **dos geradores usados**, não prova.
* Benchmark de runtime (mesma máquina, 1 execução 2.5 vs. execução 3 da 2.4, sem intercalar): parse/compile/first resolve/update/patch dentro do ruído (ex.: 500 cards compile 19,6→20,1 ms; first resolve 20,1→20,4 ms; patch 11,4→11,9 ms). **Não** há estatística suficiente para afirmar ausência de regressão de ~5 %.
* Bundle (gzip, playground): JS 361,4→380,4 KB (**+5,3 %**), CSS 7,77→8,01 KB. Orçamento elevado deliberadamente (`benchmarks/bundle-budget.json`). Parcela só da biblioteca não medida.

## 3. NÃO feito / limitações
* Geometria: sem dash/caps/joins tipados (só `dash` booleano legado), sem clip/máscara/sombras, sem hit-testing/bbox/distância/interseção como API, sem coordenadas locais normalizadas novas, sem limites geométricos adicionais além do limite de itens (5000) e de animações; Bézier só via string de `path`.
* Integração de animação com propriedades de estilo/geometria não foi aprofundada (keyframes `bg/border/w/h` ainda animam o wrapper — legado).
* Composição/slots tipados (`@slot`), diagnósticos de acessibilidade (contraste) e alto contraste forçado pelo host: **não implementados**.
* Replace/Unstyled são reset de decoração via CSS; os padrões continuam em classes do renderer, não em dados substituíveis.
* Estilos avaliam em escopo global (sem variáveis de laço); `@style` deve estar no topo ou dentro de `@theme`; sem histórico back/forward; colapso do shell usa media query de viewport.
* Introspecção parcial: sem `inspectStyle` por nó (origens do cascade existem no motor, mas não expostas por id), sem grafo de dependências reativas nem ids estáveis expostos.
* Playground: **Theme/Surface/Geometry Lab não criados**; 6 dos 14 exemplos obrigatórios; sem exemplos de arquivos de tema externos; sem comparação de tokens com tokenizers reais nem catálogo sob demanda para IA desta fase; sem testes fuzz/property novos nem testes em navegador real; benchmarks 2.5 específicos (troca de tema, invalidação seletiva, layouts, geometria, memória por instância, vários documentos com temas distintos) não escritos.
* ADRs e seção de spec/terminologia não atualizados; docs de componentes não regenerados.

## 4. Riscos e responsabilidades do host
Sem isolamento de processo; Shadow DOM não é sandbox; o host deve aplicar CSP (há `<style data-nmd-styles>` gerado), configurar política de estilo/superfície, tratar temas externos como não confiáveis e validar o que injeta como token. Engano visual dentro da caixa do documento continua possível.

## 5. Próximos passos sugeridos
Completar geometria (dash/caps/clip/hit-testing com orçamentos), `@slot`, diagnósticos de contraste, `inspectStyle`, labs do playground, fuzz de estilo e benchmarks específicos da 2.5.
