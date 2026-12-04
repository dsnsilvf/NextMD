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
