# Auditoria do registro — Fase 2.7.5, Milestone A
> **Atualizado na Fase 2.7.5.1.** Os 77 achados pendentes (§3.4, §3.6) foram classificados um a um e as correções estão em `docs/relatorio-fase-2.7.5.1.md`. Os números atuais (sondas, achados por classe) estão em `data/audit-findings.json` e na matriz de consistência (gerada). As 264 propriedades "sem efeito" que sobraram foram fechadas na Fase 2.7.5.1.1 (`docs/relatorio-fase-2.7.5.1.1.md`; dados em `docs/phase-2.7.5.1.1/data/`). O trecho abaixo descreve a Fase 2.7.5 como entregue.


**Método.** `scripts/audit-registry.ts` percorre o **registro vivo** (não o JSON publicado) e confronta quatro camadas: registro → validador (`compile`) → runtime (`createHost().render()`) → renderer (`renderToStaticMarkup`), mais as referências de IA (`docs/ai/*`). Foram executadas **2.332 sondas** (cada propriedade própria com tipo amostrável, cada valor de enum, e as 82 universais em 12 componentes representativos). Determinístico; nenhuma chamada a modelo. Reproduzir: `npx tsx scripts/audit-registry.ts` (≈10 min).

## 1. Números verificados (batem com a 2.7.4.1)
| medida | valor |
|---|---:|
| componentes (entradas do registro) | **154** (153 nomes; `text` existe no fluxo e no `@canvas`) |
| categorias | 18 |
| propriedades universais | 82 |
| declarações de propriedade própria | 1.246 |
| nomes distintos de propriedade própria | 197 |
| componentes que **não** aceitam as universais | 53 (Drawing 21, Style 18, Motion 4, Security 2, Navigation 2, 6 outros) |
| pares (componente, prop) em que a prop própria **sombreia** uma universal | 173, em 27 nomes (`gap` 24, `opacity`/`rotate`/`transition`/`z` 19, `shadow` 16, `animate` 15, `variant` 7, `tooltip` 7, `scale` 3, `w` 3, `bg` 2, `h` 1 …) |
| componentes sem `example` | 123 · sem nota de a11y: 138 · com `aliases` próprios: 3 |
| aridade posicional | 0:41 · 1:65 · 2:30 · 3:4 · 4:7 · 5:5 · 6:2 |
| corpo | none 62 · nodes 61 · sheet 17 · pairs 8 · lines 4 · rows 2 |

## 2. Achados por classe (391 no total; ver `data/audit-findings.json`)
| classe | n | leitura |
|---|---:|---|
| **Dead property or alias** | 9 → 0 | Corrigido no Milestone B (§3.1); os 9 passam a ser *Compatibility concern* (apelidos válidos) |
| Semantic inconsistency | 175 | 173 sombreamentos universal×própria (§3.2) + 2 sondas a revisar |
| Ambiguous behavior | 77 | “sem efeito observável” na sonda: maioria é artefato de contexto (§3.4) |
| Documentation defect | 130 | 123 componentes sem `example` (baixa), 3 docs de IA citando `@patch`/`@name(` (§3.5), 4 para revisão |
| Confirmed defect | **0** | **nenhum valor de enum documentado é rejeitado e nenhum default está fora do seu enum** em 154 componentes |

## 3. Achados detalhados
### 3.1 Apelidos de estilo mortos — *Confirmed defect → CORRIGIDO no Milestone B*
> **Estado atual:** `findProp` resolve os 9 apelidos para a propriedade universal canônica (uma propriedade própria de mesmo nome continua vencendo). Validador e renderer concordam; `tests/registry-audit.test.ts` verifica HTML idêntico ao da forma canônica e `duplicate-prop` para `bg`+`background`. A tabela abaixo descreve o estado **antes** da correção (auditoria do Milestone A).

`STYLE_PROP_LIST` declara 9 apelidos longos. O **runtime/`isStyleProp()` os aceita**, o **validador os rejeita** (`unknown-prop`) e o **renderer os ignora em silêncio** na maioria dos casos (HTML idêntico ao documento sem a propriedade; verificado: `@box(padding=2)` não gera `margin/padding`, `@box(pad=2)` gera):

| apelido | canônico | renderiza igual ao canônico? |
|---|---|---|
| `background` | `bg` | sim |
| `family` | `font` | sim |
| `margin` | `m` | **não (ignorado)** |
| `padding` | `pad` | **não (ignorado)** |
| `radius` | `rounded` | **não (ignorado)** |
| `textColor` | `fg` | **não (ignorado)** |
| `textSize` | `fs` | **não (ignorado)** |
| `textAlign` | `ta` | **não (ignorado)** |
| `alignSelf` | `place` | **não (ignorado)** |

Efeito prático: o nome “familiar” (`padding`, `radius`, `textAlign`) é rejeitado com erro estático; o erro é correto, mas o registro **declara** o apelido como válido. Candidatos à canonização (Milestone B) precisam primeiro decidir se esses nomes viram válidos de verdade em todas as camadas — **não** há semântica nova a inventar, só alinhar as camadas.

### 3.2 Sombreamento universal × própria — *Semantic inconsistency / Intentional domain-specific*
173 pares. Os que **mudam o significado**: `w`/`h` própria vs universal (3+1), `bg` (2), `border` (2), `variant` (7: vocabulário próprio de botão/badge/…), `gap` (24, mas tipo escala nos dois lados: benigno), `items` (`@list`), `shadow` (16 componentes de desenho: `none` aceito/recusado conforme o tipo). A maioria (`opacity`, `rotate`, `transition`, `z`, `animate`, `shadow`, `gap`) é **a mesma noção redeclarada em formas de desenho** — consistência por contexto, a tratar por resolução contextual, não por renomear.

### 3.3 O que NÃO é defeito (preservado)
`fill` ≠ `bg` (superfície de desenho vs caixa), `padding`(px do canvas) ≠ `pad`(escala), dois `@text` (fluxo/canvas) com vocabulários distintos por razão de domínio — estes sobem como **melhoria de design** (Milestone B), não como bug.

### 3.4 “Sem efeito observável” (77)
Para cada propriedade amostrada, se nem o HTML nem os nós mudam, marca-se *review*. Distribuição: `style`/`variant` (22, precisam de `@style`/`@variant` declarados: **artefato da sonda**), opções de gráficos (`grid, axes, markers, tooltip`: 28, só atuam com dados e série que a sonda mínima não monta), `animation`/`theme` (folhas de declarações, sem renderização direta), e ≈20 propriedades isoladas (`href, lazy, open, fallback, play, duration…`). **Nenhuma foi promovida a defeito sem confirmação**; ficam como lista de revisão para o Milestone B (que adicionará sondas por contexto).

### 3.5 Documentação vs registro
`docs/ai/llms.txt` e `catalog.generated.txt` mostram `@patch(` e (llms) `@name(`: não são componentes registrados (`@patch` é um recurso de streaming/edição, `@name(` um exemplo genérico) — classificado **Documentation defect, a verificar contexto**. 123 componentes sem `example` e 138 sem nota de a11y: lacunas de metadados que a geração de referência (Milestone E) deve preencher ou declarar.

### 3.6 Sondas a revisar (2)
`canvas:text` e `icon`, `x=7` → `type-mismatch: "x" expects a number`. Provável artefato (a prop `x` é também posicional e a sonda a repete por nome); confirmar na etapa B antes de classificar.

## 4. Camadas e confiabilidade
* **Registro ↔ validador**: coerente para enum/default (0 divergências em 2.332 sondas), **incoerente** em apelidos (§3.1).
* **Validador ↔ runtime**: o mesmo nome pode passar no runtime e falhar no validador (§3.1).
* **Runtime ↔ renderer**: propriedades aceitas e sem efeito existem (§3.4), mas exigem sondas contextuais.
* **Registro ↔ docs**: as docs de IA não contêm propriedades inexistentes além dos casos de §3.5 (checagem por texto, grosseira).

## 5. Limites desta auditoria
Sondas mínimas por propriedade, em um contexto por componente; não cobrem combinações, responsividade, tema/estilo, eventos nem bindings (testados por suítes próprias). “Sem efeito observável” ≠ “morta”. Os 53 componentes sem universais e 123 sem exemplo estão listados em `consistency-matrix.md` e nos dados. A leitura de código das camadas (parser/validador/runtime) é parcial: foi feita para expressões e para validação de propriedades; **Parser, tema, responsividade e formatação ainda não foram auditados** (próximos milestones).
