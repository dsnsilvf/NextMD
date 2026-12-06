# Fase 2.7.6.3.2.1 — Consistência de enums no esquema

## Auditoria
Listei todas as propriedades `string`/`any` do registro (excluindo textos, ids e nomes óbvios) e confrontei cada candidata com o renderer. Confirmadas como **conjunto fechado declarado como string livre** (valor fora do conjunto era tratado como o padrão, sem diagnóstico):

| Propriedade | Conjunto implementado | Evidência no código |
|---|---|---|
| `@navigation.direction` | `column` (padrão) \| `row` | `renderer-react/src/layout.tsx:16` (`=== 'row'`, senão coluna) |
| `@sidebar.side` | `left` (padrão) \| `right` | `layout.tsx:58` (`=== 'right'`) |
| `@splitpane.direction` | `row` (padrão) \| `column` | `layout.tsx:23` (`=== 'column'`) |
| `format` de `chart.bar/line/area/donut/pie/scatter/radar/gauge` (8) | `number` (padrão) \| `currency` \| `percent` | `renderer-react/src/format.ts:5-10` (qualquer outro → número) |

(`@scrollarea.direction` já fora tratado na 2.7.6.3.2.)

**Mantidas como string, por serem extensíveis ou livres:** rótulos e textos (inclui `submitText/resetText`), `icon` (nomes do catálogo, extensível), `image.ratio` (`16/9`, `4/3`…), `animation.repeat` (número ou `infinite`), `datepicker.min/max` (datas ISO), `theme.font`, `outlet.page/fallback/home`, `style.extends`, ids/alvos de geometria (`clip`, `mask`, `rightOf`, `from`, `to`…), `anchor.*`/`dash`/`error`/`payload` (`any`, expressão).

## Correção
Conversão para `enum` com o helper `e()` existente, mesmos valores e padrões (`components/src/layout.ts`, `index.ts`, `extra.ts`). Sem mudança de renderer, parser ou validador: o enum herda a validação existente. Efeito:
- literal inválido (`"diagonal"`, `"LEFT"`, `""`, `5`) → erro `invalid-value` “must be one of: …”;
- valor de estado/expressão inválido → `bad-prop` em execução;
- valores válidos (entre aspas, bare, estado, ternário) e omissão → limpos e com o mesmo comportamento.
Compatibilidade: documentos válidos inalterados; os que traziam valor inválido continuam renderizando com o padrão, agora com diagnóstico.

## Documentação regenerada
`v2/core.txt`, `v2/complete.txt`, `v2/modules/{charts,layout}.txt`, `components.md`, `docs/phase-2.7.5/generated/*` (fixado por teste de deriva). Reexecutar os três geradores não produz novo diff.

## Testes (`tests/enum-consistency.test.tsx`, 25)
- Esquema: 12 propriedades com valores e padrão corretos; **guarda genérica** — nenhuma propriedade `string` pode se documentar como lista fechada “a | b | c” (falha 17 testes no código anterior: verificado ao reverter o esquema); strings livres continuam strings.
- Validação por componente: válidos citados/bare, inválidos (5 variantes), estado válido, estado inválido, omissão (padrão).
- Renderização real (happy-dom): `side=right` → `order-last`; `direction=row` → `flex-row`; splitpane `column` → `aria-orientation=horizontal`; `format=currency`/`percent` imprimem `R$`/`%`, `number` é o padrão.
- Documentação gerada lista os valores.

## Resultados
- `vitest run`: 119 arquivos, **1662 testes verdes**; `tsc --noEmit`: 0 erros.
- Navegadores reais: chromium 219/219; firefox 218 + 1 skip por desenho; webkit 218 + 1 skip por desenho.
- Orçamentos (KiB gz): host 248,9/260 · isolated 14,9/17 · guest 178,9/195 · worker 86,5/100 · playground JS 684,4/750 · CSS 8,9/12; Core dentro de 4000 tokens (guarda passa).

## Pendências
Nenhum bloqueio. Limite inerente: ramo não executado de uma expressão dinâmica com valor inválido só é diagnosticado quando executa. A fase 2.7.6.3.3 não foi iniciada.
