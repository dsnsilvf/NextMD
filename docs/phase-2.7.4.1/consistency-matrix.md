# Matriz de consistência da linguagem (Fase 2.7.4.1)

Fonte: `dist-authoring/schema/registry.json` (gerado do registro) + sondas executáveis (`benchmarks/ai-harness/investigate/probes*.mts` → `docs/phase-2.7.4.1/data/probes*.{json,txt}`) + `data/consistency.py`. Tudo estático/local; nenhum modelo foi chamado. “Prova” = comportamento reproduzível pelas sondas; “Registro” = lido do registro.

## 1. Tamanho da superfície
| medida | valor | origem |
|---|---:|---|
| componentes | 154 (153 nomes — `text` aparece duas vezes) | registro |
| categorias | 18 | registro |
| propriedades universais | 82 | registro |
| nomes distintos de propriedade própria | 197 (92 usados por **um único** componente) | registro |
| declarações de propriedade própria | 1.246 | registro |
| aridade posicional | 0:41 · 1:65 · 2:30 · 3:4 · 4:7 · 5:5 · 6:2 | registro |
| formas de corpo (`body`) | 6: nós 61 · nenhum 62 · pares 8 · linhas 4 · tabela-texto 2 · folha de declarações 17 | registro |
| componentes com filhos restritos (`allowChildren`) | 31 | registro |
| propriedades próprias que sombreiam uma universal | 27 nomes | registro |

Leitura: **não se mede “complexidade” só por contagem**; o que importa é o número de regras que *contradizem uma expectativa já formada* (seção 3).

## 2. Conceito → grafias (onde o mesmo conceito tem nomes/valores diferentes)
| conceito | grafias existentes | onde | consequência observada |
|---|---|---|---|
| cor de preenchimento | `bg` (caixa, universal) · `fill` (16 formas) · `color` (21 comps: badge, button, charts, **@text de canvas**, node…) · `fg` (cor do texto de fluxo) | registro | T01 (9 células), T12 |
| contorno | `border`+`bw`+`bstyle` (caixa) · `stroke`+`strokeWidth`+`dash` (formas, charts) | registro | T01, T14 (`stroke=2` lido como cor) |
| tamanho | `w`/`h` (universal) · `width`/`height` (canvas, rect, image, arrow, node; **só `height`** em 17 comps como charts/shell) · `size` (14 comps) · `r`/`radius`/`rx`,`ry` | registro; prova: `canvas-w-h` WARN, `chart-h` OK, `shell-h` OK | T02 (4 células). `h` e `height` ambos aceitos em charts/shell: **já existe precedente de duas grafias**, mas não em canvas/formas |
| alinhamento cruzado | `items` (universal flex) · `align` (24 comps, **4 vocabulários**: left/right · left/center/right · start/center/end/stretch · start/center/end) · `place` (auto-alinhamento) · `anchor` (texto: start/middle/end) | registro; prova: `row-items+align` OK | `@row` aceita **as duas** grafias com a mesma função |
| distribuição | `justify` = start/center/end/**between**/around/evenly (CSS: `space-between`) | prova: `justify-space-between` ERRO (lido como `space - between`) | T06 |
| rotação | `rotate` (universal/formas) · `rotation` (propriedade própria de `star/ngon/triangle/diamond`, **posicional** em `@star`) | prova: `star-rotation` OK, `ellipse-rotation` WARN | T17 |
| variante | `variant` botão = primary/secondary/ghost/danger/outline · `variant` badge = default/secondary/outline/**destructive** | prova: `variant-button-danger` OK, `variant-badge-danger` WARN, `variant-button-destructive` WARN | dois vocabulários, mesmo nome (herança shadcn num lado) |
| texto/rótulo | `text` (23) · `label` (28) · `title` (19) · `name` (11) · `caption` · `value` | registro | sem regra única; assinatura obrigatória |
| “nenhum” | `none` aceito em `box shadow/border/bg`, **ERRO** em `shadow=none` de forma | prova: `none-on-box-shadow` OK, `none-on-shape-shadow` ERRO | mesma palavra, tipo diferente |
| enum hifenizado | `ease-in-out`, `alternate-reverse`, `top left`: **só entre aspas**; sem aspas = subtração/erro de sintaxe | prova: `hyphen-enum-bare` ERRO, `…-quoted` OK | o próprio vocabulário herdado do CSS não é escrevível como “palavra solta”, regra que o Core enuncia |
| texto de formas | `@text` de canvas: `color`, `bold`, `anchor`; `@text` de fluxo: `fg`, `weight`, universais; **mesmo nome, vocabulários opostos** | prova: `canvas-text-color-bold` OK / `flow-text-color-bold` WARN / `canvas-text-fg` WARN | T12 (2 células); maior armadilha de transferência |
| pontos de polígono | `@path("M0 0 L…")` aceita string SVG; `@polygon` exige lista `[[x,y],…]`; SVG usa string nos dois | prova: `polygon-string-points` WARN (polígono vazio), `path-d` OK | T03 (6 células) |
| interpolação | `{{ x }}` só em linhas Markdown; em argumentos string é **aceito sem diagnóstico e renderiza literal**; `+` concatena | prova: `interp-in-string-arg` aceita, HTML contém `{{ n }}` | ver §4 (falso positivo do benchmark) |
| conteúdo em bloco | `{ … }` na mesma linha só aceita componentes; texto ao lado é erro **e gera cascata de 4–6 erros** (`unclosed-block` em ancestrais) | prova: `inline-text-in-brace`; `badge-glyph-text-block-doc` ERRO | T04/T05 (6 células) |

## 3. Regras especiais que um autor precisa conhecer (limite inferior, todas com prova executável)
1. Formas de desenho **não** recebem props universais: usar `fill/stroke/strokeWidth` (não `bg/border/bw/fg/color`).
2. `@canvas` usa `width/height` (não `w/h`); `w="full"` é inútil (já é `width:100%`).
3. `polygon.points` é lista de pares; `path.d` é string SVG.
4. `rotation` existe só em 4 formas; as demais usam `rotate`.
5. Dois `@text` com vocabulários disjuntos.
6. `variant` tem dois vocabulários.
7. `none` vale numa posição e não em outra.
8. Enums hifenizados/duas palavras exigem aspas; `justify` usa `between`, não `space-between`.
9. Argumentos string não interpolam (silenciosamente); `{{ }}` só em Markdown.
10. Texto nunca divide a linha com `{ }` ou com outro componente.
11. Declarações de `@style/@theme` uma por linha (`@style(a) { bg: … }` é erro).
12. `@shell` só aceita `sidebar/header/main/footer`; 30 outros comps têm filhos restritos.
13. `bind=` em parâmetro de componente exige `p: binding`.
14. Componente local chama-se direto (`@Nome`), `@use` importa módulos.
15. `font` aceita um nome de família, não pilha CSS.
16. `flex` aceita `row|column|true` (não número).
17. `align` e `items` são sinônimos na `@row`, mas o vocabulário de `align` varia por componente.
18. `@node(shape=…)` aceita `rect|pill|circle|diamond`.

**≥ 18 regras que contrariam o conhecimento prévio de HTML/CSS/SVG/JSX/Tailwind, cada uma com pelo menos um caso observado ou uma sonda.** Isto é um limite inferior; auditar os 154 componentes um a um não foi feito (ver relatório, não verificado).

## 4. Onde a linguagem JÁ segue o conhecimento prévio (transferência positiva observada)
`@row/@column/@grid/@card/@button/@input` com props `gap`, `pad`, `items=center`, `justify=between`, `grow=1`, `w/h`, `rounded`, `shadow` seguem Tailwind quase literalmente; B01 (5/5), B07 (5/5), e B02/B03 na referência antiga (5/5) mostram que o modelo escreve NextMD correto de primeira nesses domínios. As falhas concentram-se onde o NextMD **diverge** de um padrão forte (CSS: `space-between`, SVG: `points="…"`, JSX: `{{ }}`/texto entre chaves) ou onde **dois domínios do próprio NextMD** divergem entre si (caixas × formas; `@text` × `@text`).
