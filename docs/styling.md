# NextMD — estilo, temas, superfícies e geometria (Fase 2.5)

## Camadas da cascata (da mais fraca para a mais forte)
design system do host → tema da superfície → tema do documento → `@variant` → `@style` nomeado → propriedades do componente. Estados (`@hover`, `@focus`, `@disabled`…) compilam apenas declarações do próprio elemento; `disabled`/`locked` vencem `hover`/`pressed`.
`cascade(layers, ctx, { trace })` devolve a origem de cada declaração (inspeção).

## Tokens
Famílias: color, spacing, radius, shadow, font, size, duration, ease, opacity, elevation, breakpoint, weight, dimension. Referências (`color.primary`) são resolvidas com detecção de ciclos e **validadas depois da resolução**; só valores tipados chegam ao CSS. Tokens protegidos do host não podem ser sobrescritos pelo documento.

## Temas
`@theme(nome)` + `@useTheme(expr)` (reativo, preserva estado e DOM), `@scope(tema)`, arquivos de tema (`parseThemeFile`: só `@theme/@style/@variant`, valores estáticos). Modos do design system: `extend` | `replace` | `unstyled` (hoje: reset de decoração via CSS; os padrões continuam em classes do renderer).

## Segurança
Sem CSS/HTML/JS/SVG bruto. Allowlist tipada (`safeDecl`) como última barreira. Uma folha por instância, deduplicada, com limite (1200 regras). Shadow DOM não é sandbox. Política host→superfície→instância só **estreita** (`mergeStyling`).

## Superfícies
`host.createSurface({ type: 'inline'|'panel'|'application'|'canvas' })`. Capacidades e limites do documento nunca ampliam os da superfície (interseção; limites = mínimo). Variável somente-leitura `surface` (`surface.width` …), atualizações arredondadas a 8 px e limitadas a 12/s.

## Layouts e páginas
`@shell @header @sidebar @main @footer @navigation @navitem @toolbar @breadcrumb @splitpane @scrollarea @layer @page @outlet`. Navegação interna é estado do documento (`@outlet(expr)`); sem histórico do navegador.

## Geometria
`rect circle ellipse line polygon path` + `star ngon triangle diamond arc sector ring arrow`. Entradas numéricas são limitadas a valores finitos; `path` passa por gramática estrita (`sanitizePath`: comandos MLHVCSQTAZ, números finitos, ≤ 2000 comandos; inválido → ignorado com diagnóstico). Limite de itens por canvas (padrão 5000).

## Introspecção (Studio SDK)
`host.schemas(categoria?)` devolve esquemas de componentes (props, tipos, defaults, estados, slots, eventos, props reativas/animáveis). `instance.inspect()` devolve superfície, política de estilo efetiva e temas do documento.

## Migração
Propriedades de aparência (`bg`, `border`, `radius`, `padding`, `w`, `h`) agora atuam no elemento do próprio componente via regras geradas; `Deco` do renderer foi reduzido. `@theme dark|light` mantém o significado legado de esquema.


## Fase 2.7 — caixa unificada, propriedades, responsividade e temas de demonstração
* **Caixa unificada.** Tamanho (`w h minw maxw minh maxh`), margem, `grow` e posicionamento descrevem a caixa; aparência (`bg border rounded pad shadow overflow items justify`) descreve **o mesmo elemento visível**. Um círculo 40×40 com ícone é `@box(w=40, h=40, bg="#6366f1", rounded=full, items=center, justify=center) { @glyph("user", size=20) }`. `grow=1` num contêiner o faz preencher a superfície (com `justify=center` centraliza na vertical). Veja ADR-2.7-03.
* **Propriedades universais adicionadas:** `rounded=[tl,tr,br,bl]`, `tt`, `clamp`, `fblur`, `backdrop`, `gapx`, `gapy`, `mx`, `my` (`mx=auto`), `pos` (`relative|absolute|sticky`) com `top right bottom left`. Larguras de borda por lado: `bt br bb bl` (ex.: `border="#ccc", bw=0, bb=1`). Valores com custo (`fblur`, `backdrop`, `clamp`, deslocamentos) são limitados; valores inválidos geram diagnóstico; nenhum chega ao CSS sem passar pela lista de permissões.
* **Responsividade:** argumentos com prefixo de breakpoint (`md.cols=2`, `sm.visible=false`) sobre a largura da **superfície**; `sm ≤ 640`, `md ≤ 1024`, `lg ≤ 1280`. Veja ADR-2.7-04.
* **Gráficos:** `aspect color colors stroke grid axes legend labels markers tooltip ymin ymax ticks curve gradient radius`, todas limitadas; cores passam pelo mesmo filtro de segurança.
* **Temas de demonstração:** `/themes/{saas,mono,devtools,editorial,enterprise}.nmdtheme`, usando apenas `@theme/@style/@variant`. Contraste AA verificado sobre os tokens declarados. Nomes de tema são de uma palavra.
* **Fundo da superfície:** o token `background` pinta toda a superfície, não só a altura do conteúdo.
* **Estado bloqueado:** antes de o host liberar o documento, todo controle aparece com opacidade .75 (decisão do host, não defeito de estilo).
