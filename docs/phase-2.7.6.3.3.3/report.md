# Fase 2.7.6.3.3.3 — Investigação da composição dos bundles (somente investigação)

Nenhum código de produção nem configuração de build foi alterado e nenhum limite mudou. `npm run build` regenerou apenas artefatos ignorados pelo git (`apps/playground/dist`, `guest.generated.*`); nenhum arquivo rastreado ou histórico mudou. Scripts de medição (somente leitura, em `docs/phase-2.7.6.3.3.3/`): `compose.mts`, `ablate.mts`, `dropped.mts`, `trace.mts`, `css.mts`, `misc.mts`; dados em `data/`.
**Legenda:** **[M]** = medido (construção "e se" com a mesma configuração do `check-bundle.ts`, diferença de gzip); **[H]** = hipotético (extrapolação, não construído).

## 1. Tamanhos atuais (build novo, configuração idêntica ao `check-bundle.ts`) [M]
| Unidade | raw KiB | gzip KiB | limite |
|---|---:|---:|---:|
| host (in-realm, com React) | 740,6 | **249,2** | 260 |
| isolated (lado pai) | 41,0 | **14,9** | 17 |
| guest (JS+CSS) | 499,5 + 37,1 | **170,7 + 8,2 = 178,9** | 195 |
| worker | 269,7 | **86,9** | 100 |
| agregado não confiável (isolated+guest+worker) | | **280,6** | 312 |
| agregado confiável (host + CSS) | | **257,4** | 270 |
| playground JS / CSS (dev tool; build novo, o `dist` anterior estava defasado) | | 685,0 / 8,9 | 750 / 12 |

A réplica do worker em esbuild reproduz o publicado (86,87 = 86,87). O proxy esbuild do guest dá 172,1 contra 170,7 do Vite.

## 2. Composição (bytes minificados; gzip atribuído proporcionalmente, **[H]** porque gzip não é aditivo)
| Pacote | host | guest | worker |
|---|---:|---:|---:|
| react-dom (+react, scheduler) | 205 KB ≈ 72 KiB gz (29%) | 205 KB ≈ 73 (42%) | — |
| runtime | 143 KB ≈ 48 | 19 KB ≈ 6,5 | 142 KB ≈ 46 |
| renderer-react | 101 KB ≈ 34 | 101 KB ≈ 34,5 | — |
| markdown-it + entities + linkify-it + uc.micro + mdurl | 90 KB ≈ 31 | 95 KB ≈ 32,5 | — |
| core | 54 KB ≈ 18 | 34 KB ≈ 11,5 | 45 KB ≈ 15 |
| components / parser / host / canvas | 46 / 25 / 34 / 22 KB | canvas 22 KB | 29 / 25 / 25 KB |

Maiores arquivos próprios: `resolve.ts` 43,6 KB, `style.ts` 20–26 KB, `controls.tsx` 25,8 KB, `validate.ts` 24,5 KB.
**Duplicação de pacotes npm: nenhuma** (host, guest e worker; medido por metafile). O `legalComments` do host custa 0,29 KiB gz (licença do React: obrigação, não desperdício).

## 3. Oportunidades
| # | Oportunidade | Economia | Complexidade | Risco de compat. | Segurança | Custo arquitetural |
|---|---|---|---|---|---|---|
| 1 | **`sideEffects:false` em `@nextmd/*`, entrada isolated**: o lado pai importa o barrel do core e arrasta `style.ts` (17 KB), events, theme, registry… que não usa | **−8,71 KiB [M]** (14,9 → 6,2; −58%) | baixa (campo no `package.json`) | baixo/médio: exige auditar registros em tempo de import | neutro/positivo (menos código no pai) | nenhum |
| 2 | **Mesma medida no guest**: `remote.ts` importa só `ResourceManager`, mas o barrel do runtime mantém `functions.ts` (11 KB), `registry`, `methods`, `types`, `chart-options` | **−5,28 KiB [M]** no proxy esbuild (o Vite/Rollup respeita o mesmo campo; **[H]** que dê igual) | baixa | baixo/médio (idem) | neutro | nenhum |
| 3 | **`linkify-it` é importado estaticamente pelo markdown-it, embora `linkify:false`** (alias/stub no build) | **−3,05 KiB guest, −3,09 host [M]** | baixa/média (alias nos três builds: esbuild, Vite, playground) | baixo (recurso desligado) | neutro | baixo |
| 4 | **Tabela de entidades HTML5 nomeadas** (`entities/decode-data-html`, 18 KB raw) | **−14,1 guest, −14,3 host [M]** com a tabela totalmente removida (teto); uma tabela reduzida renderia menos **[H]** | média | **médio**: CommonMark exige as entidades nomeadas; entidades raras deixariam de decodificar | neutro | médio (decisão de produto) |
| 5 | **Documentação/metadados dos registries + `catalog/a11y/introspect` no host** (o worker já usa a versão enxuta) | até **−12,6 KiB [M]** (docs ≈ 8,7 + módulos só-host ≈ 3,9) | alta (carregamento tardio) | médio | neutro | **alto**: o host expõe `catalog()` e introspecção |
| 6 | CSS do guest (46 `@property`, tema/preflight) | < 1 KiB **[H]** | média | baixo | — | — |
| 7 | `example` dos specs no host | **−0,07 KiB [M]** (nenhum consumidor; sem ganho) | — | — | — | — |
| 2+3 | combinado no guest | **−8,32 KiB [M]** (aditivo) | | | | |

Efeito somado dos itens 1, 2 e 3 no cenário não confiável: **≈ −17 KiB** (280,6 → ≈ 263,6; guest ≈ 170,6; isolated ≈ 6,2), somando medições que se mostraram aditivas **[M nas partes]**. No cenário confiável só o item 3 se aplica (−3,1: 257,4 → ≈ 254,3).

## 4. Essencial × desnecessário
- **Essencial:** react-dom (≈ 70 KiB gz por bundle); markdown-it (Markdown é conteúdo de primeira classe); renderer, runtime, parser e core usados; `canvas`; as duplicatas inerentes entre worker e guest (`style.ts`, `resources.ts`, `events`, `security`, `theme`, `permissions` ≈ 36 KB raw ≈ 11–12 KiB gz **[H]**), porque duas realms precisam das mesmas tabelas; só mudaria com alteração de protocolo (fora do escopo).
- **Genuinamente desnecessário hoje:** o código que o tree-shaking não remove por falta de `sideEffects` (itens 1–2: `functions.ts`, `registry`, `style.ts` no pai…) e o `linkify-it` (item 3).
- **Depende de decisão:** tabela de entidades (item 4); docs do host (item 5).
- **Ressalva do "host":** a entrada do orçamento só referencia `createHost` e `NextMDView`. Com `sideEffects:false` o `react-dom` inteiro (−65 KiB) some do host por não haver `createRoot` alcançável. Isso **não** é economia real: o orçamento mede o host com React por definição (hospedeiros sem React usam o `mount`), e um app React já traz seu próprio react-dom.

## 5. Recomendações (nada implementado)
1. Fase própria para os **itens 1 e 2** (`sideEffects` por pacote): maior ganho (−14 KiB) e menor custo. Pré-requisito: auditar efeitos de import (registros) e provar equivalência com a suíte e com os navegadores nos 3 motores.
2. **Item 3** junto, se o alias for aceitável nos três builds.
3. **Itens 4 e 5** só com decisão explícita (conformidade CommonMark; carregamento tardio do catálogo). Itens 6 e 7 descartados.
4. Não baixar limites automaticamente: reavaliar os orçamentos só depois de medir o resultado real (o orçamento "2.7.3 ref" segue "over" no host e no trusted).

## 6. Limitações
- A composição por módulo vem do esbuild; o guest publicado usa Vite/Rollup (proxy 0,8% maior).
- O gzip atribuído é proporcional.
- As ablações são builds "e se" sem teste funcional do artefato resultante: só medem tamanho.
- Não foi medido quais exports os consumidores externos realmente importam.
