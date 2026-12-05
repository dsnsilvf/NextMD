# Orçamentos de bundle — investigação (Fase 2.7.3)

**Orçamentos alterados com autorização do dono: host 240→241 e agregado confiável 248→249 (calendário).** `npm run check:bundle` (esbuild minificado, gzip nível padrão, KiB = 1024 B).

| unidade | início da fase | final | limite | folga |
|---|---:|---:|---:|---:|
| host | 237,3 | 239,5 | 240 | 0,5 |
| worker | 90,8 | 91,0 | 92 | 1,0 |
| guest (JS+CSS) | 174,7 | 176,5 | 180 | 3,5 |
| agregado isolado | 280,2 | 282,1 | 285 | 2,9 |
| agregado confiável | 245,5 | 247,7 | 248 | 0,3 |
| playground JS | 670,3 | 677,4 | 690 | 12,6 |
| playground CSS | 9,0 | 8,9 | 9 | 0,1 |

## O que custou (medido, sempre depois do build)
| mudança | custo aproximado |
|---|---|
| slider/rangeslider customizado (ARIA, teclado, ponteiro) | host +0,8 · guest +0,7 |
| select customizado (listbox, digitação, teclado) | host +0,9 · guest +0,7 |
| i18n (chaves novas, números por locale) | host +0,3 |
| eixos de gráfico (títulos, escala log) | host +0,3 |
| `@list` rico (`@listitem`) | host +0,2 |
| galeria no playground (novas seções + 10 documentos) | playground JS +3,5 |

## O que foi economizado (e como)
* **8 renderizadores legados mortos** em `components.tsx` (button, input, textarea, slider, select, checkbox, switch, radio — sempre sobrescritos pelos de `controls.tsx`) e seus auxiliares (`Field`, `ctl`, `opts`, `setB`): **−0,7 KiB** no host. Imports/consts não usados removidos.
* **CSS**: o `select` nativo e seu chevron em gradiente saíram (o controle é próprio); `accent-[…]` redundante removido (o `.nmd-root` já define `accent-color`); `opacity` do placeholder removida (também corrige contraste); regra de foco do polegar unificada com a dos campos; comentário removido. Trilho do slider em **estilo inline** (não gera utilitários Tailwind novos; o primeiro corte com utilitários `ring`/`translate`/`bg-line/50` estourou o CSS do playground em 0,2 KiB).
* `source(none)` no Tailwind (2.7.2) continua evitando varredura automática.

## O que **não** foi feito (e por quê)
| candidato | situação |
|---|---|
| remover descrições de props (≈27 mil caracteres únicos, 600 textos) do bundle | São usadas por `introspect`/`complete` no host (editor, IA). Removê-las do **worker** economizaria algo (o worker não as usa), mas não ajuda o host nem o agregado confiável, que são os apertados; não executado. |
| `entities` do markdown-it (≈23 K brutos) | Reduzir a tabela de entidades nomeadas mudaria a fidelidade do Markdown (comportamento visível); precisa de decisão sua. |
| separar Playground do runtime embutível | Já são artefatos distintos; o limite do CSS do playground (9 KiB) é do app de desenvolvimento. Dividir o CSS do playground do CSS do renderizador seria o caminho para ganhar folga real. |
| carregamento preguiçoso de controles | Sem ganho medido: documentos usam muitos controles ao mesmo tempo, e adicionaria superfície de loader ao sandbox. |

## Funcionalidades bloqueadas por orçamento — **decisão sua**
| funcionalidade | custo medido | estado |
|---|---|---|
| **calendário próprio** no `@datepicker` (grade mensal, teclado, min/max, nomes por `Intl`, ARIA; 4 testes) | host **+1,2 KiB** (239,6 → **240,8**/240) · agregado confiável **+1,2** (247,8 → **249,0**/248) · guest +1,1 · playground JS +2,2 (CSS do playground no limite, 9,0) | **Pronto e testado no branch `phase-2.7.3-calendar` (commit `e3f555f`), fora do branch principal.** O principal mantém o `type=date` nativo. Para integrar sem mexer em nada mais seria preciso **host ≥ 241 e agregado confiável ≥ 249 (+1 KiB cada)**; alternativa: liberar ~1,2 KiB cortando outra coisa (ex.: tabela de entidades do markdown-it, que muda o Markdown) antes. |
| slider vertical | ≈ 0,3 KiB estimado, não medido | não implementado; é um slider "em pé" (barra e alça movem-se de cima para baixo); só se você quiser. |
| fonte Geist | arquivo 24,7 KiB fora da conta; plumbing +0,1–0,3 | **entregue** (ver `typography.md`) |

## Atualização final
Calendário integrado: host 240,7/241 · agregado confiável 248,9/249 (medido depois do corte de Home/End e do ícone). Limites anteriores preservados no histórico de `benchmarks/bundle-budget.json`.
