# NextMD — Fase 2.7.4.2: Dual Authoring Syntax — validação experimental

Branch `phase-2.7.4.2-dual-authoring-syntax` (a partir de `phase-2.7.4.1-root-cause-investigation`). Prova de conceito **isolada** em `experiments/authoring-profiles/`. **Nenhum arquivo de produção foi alterado** (`git diff` de `packages/`, `docs/ai/`, `dist-authoring/`: 0 linhas). **Nenhuma chamada a modelo foi feita nas §0–§13 (offline); a rodada 1 foi autorizada depois e seu resultado está em §14. Tudo abaixo é offline e determinístico; onde a evidência exigiria um modelo, a hipótese consta como **não testada**.

## 0. Resumo executivo

| pergunta | resposta com o nível de evidência |
|---|---|
| A arquitetura dual é viável? | **Sim, para o subconjunto testado.** Uma gramática, um parser (o existente), um registro, um runtime. O adaptador é uma passagem AST → AST de 231 linhas + 49 de vocabulário; **0 regras de gramática, 0 linhas de parser, 0 arquivos de produção**. 1.291 testes passam (a suíte completa), 228 deles novos/estendidos. |
| Os perfis são equivalentes? | **Sim, nos fixtures.** 13 documentos × 4 perfis: forma normal semântica idêntica, saída do runtime idêntica, comportamento idêntico em cliques/binding, round-trips H→C→H e C→H→C exatos, formatador idempotente, comentários/Markdown/strings preservados byte a byte. |
| O vocabulário compacto economiza tokens? | **Não.** Em contexto real, 12 dos 13 candidatos listados na especificação não economizam nada ou **pioram** (`col`, `btn`, `bg`, `fg`, `w`, `h`, `p`, `m` = 0; `minw`, `maxw`, `minh`, `maxh` = +1 token no cl100k). Em 14 documentos × 3 sintaxes: Compact vs Human = **−1,56% (o200k), −0,14% (cl100k), −1,58% (legado)**, contra a meta de ≥10%. A meta **não é alcançável pelo vocabulário**. |
| De onde vêm então ~9–10% de economia? | **Do espaçamento, não dos nomes.** Remover espaços opcionais dos cabeçalhos (convenção de formatação, semanticamente idêntica, testada) reduz ≈ −9% em *qualquer* sintaxe, inclusive a atual (canonical −9,2%; human −8,9%; compact −10,3%). É ortogonal ao perfil. |
| Nomes descritivos/aspas obrigatórias melhoram a precisão da IA? | **Não testado** (sem modelo). Offline: custo de tokens do Human = **+2,3%** (o200k) sobre o atual; aspas+valores sozinhos = +0,7%. |
| Recomendação | **Compact (vocabulário abreviado): NO-GO** — a premissa de benefício foi refutada offline. **Human/aspas: CONDITIONAL GO** — viabilidade provada, benefício não testado; o experimento mínimo é a rodada 1 recomendada (36 chamadas, A × B × 6 desafios × 3 amostras). Arquitetura dual como especificada: **não justificada** pelos dados. |

## 1. Auditoria do repositório e infraestrutura reaproveitada

Verificado no código (não assumido a partir da especificação):

| achado | local | uso |
|---|---|---|
| O parser não depende do registro; AST com `Element{name,nameSpan,args[{name,value,span}]}`; `printDocument(doc, ctx)` imprime a AST e preserva comentários/linhas em branco por **identidade de nó** (WeakMap de extents) | `packages/parser/src/{parser,print,format}.ts` | o adaptador modifica nós **in loco**: spans, comentários e formatador sobrevivem; sem 2º parser |
| `validate(doc, registry)` e `createRuntime(document, registry)` aceitam AST | `runtime/src/{validate,runtime}.ts` | diagnósticos de produção rodam sobre a AST canonicalizada e apontam para a **fonte do perfil** |
| Registro com `scope:'canvas'` (resolução contextual de `@text`), `aliases` e `allowChildren` | `core/src/registry.ts` | resolução por contexto reaproveitada; sem nova camada de IR |
| `STYLE_PROP_LIST` já define **aliases** (`m→margin`, `bg→background`, `fg→textColor`, `pad→padding`, `fs→textSize`, `ta→textAlign`, `rounded→radius`…) — porém o **validador os recusa** (`unknown-prop` para `background`, `textColor`, `radius`; sondas) | `core/src/style.ts` | os nomes Human derivam desses aliases; achado: **aliases mortos** em produção |
| `validate.ts` já tem tabela `FOREIGN` (dicas `w→width`, `bg→fill`…) | `runtime/src/validate.ts:17` | reaproveitar numa fase futura |
| Harness 2.7.4.1 (`lab/{grade,runner,cli}`, persistência atômica, retomada, autorização obrigatória) | `benchmarks/ai-harness/lab/` | estendido (intercalação, gerador de nota customizável, parada por falhas), nada duplicado |
| Contagem de tokens `@nextmd/tokens` (o200k/cl100k exatos para famílias OpenAI; legado Claude-2) | `packages/tokens` | usado; **nenhuma contagem é do tokenizador de um modelo Claude atual** |

**Sintaxe da especificação verificada contra a implementação** — divergências encontradas:
* `@column(gap="4", padding="6")` **não é válido hoje**: a produção rejeita `gap="4"` (`type-mismatch: "gap" expects a number`), `visible="false"`, `opacity="0.5"`; mas aceita `pad="6"` e `w="300"` como strings (o motor de estilos converte). **A produção já é inconsistente quanto a números entre aspas** (A, `data/probes`): a regra uniforme é, em si, uma correção.
* `padding`/`pad` são **escala de espaçamento (×4 px)**, não px: `padding="6"` = 24 px (preservado; `"24px"` = px). Um nome familiar com unidade inesperada: risco de transferência negativa registrado, não escondido.
* `color` conflita: no `@button/@badge` é o **acento** (prop própria), no fluxo o texto é `fg`. Resolução por contexto (§3).
* `justify="space-between"` hoje é erro (o valor é `between`).
* Dentro de **expressões**, palavras soltas de enum são variáveis indefinidas (`justify=wide ? between : center` falha): a produção hoje usa **duas convenções** (solta em argumento direto, entre aspas em expressão).

## 2. Hipóteses

| hipótese | estado | evidência |
|---|---|---|
| **H1** nomes familiares melhoram a 1ª tentativa | **Não testada** | sem modelo. Risco offline documentado: `padding`(escala) e `color`(acento) têm sentido inesperado |
| **H2** literais escalares entre aspas reduzem erros | **Não testada / inconclusiva** | Offline: elimina por construção a classe "hífen lido como subtração" (`space-between`) e o sombreamento palavra-solta × variável; **introduz** `MISSING_QUOTES`; custo +0,73% tokens. Efeito em modelo desconhecido |
| **H3** abreviar reduz tokens sem perder acurácia | **Contradita (tokens)**; acurácia não testada | −1,6/−0,1/−1,6% vs meta ≥10%; 12/13 candidatos sem ganho ou piores |
| **H4** valores compartilhados reduzem complexidade | **Inconclusiva** | mecanicamente viável (3 valores `space-*`, idênticos em todos os perfis, 0 divergências); benefício de aprendizado não medido |
| **H5** conversão bidirecional sem perda e sem custo substancial | **Suportada (subconjunto)** | §5: round-trips exatos; +231 LOC; +0,06–0,09 ms por documento de ~13 fixtures (≈ +30% do tempo de compilação, mas < 0,1 ms em absoluto). Ressalvas: 15 pares não expressíveis no Compact; folhas de `@theme/@style` e argumentos posicionais fora do escopo |
| **H6** diagnósticos estruturados reduzem o custo total | **Inconclusiva** | sugestões determinísticas e **verificadas** (aplicar e revalidar remove o diagnóstico); tokens: forma legível 266 vs máquina 237 (o200k, 6 casos, −11%), mas varia de −59% a +73% por caso; ciclos de reparo não medidos |
| **H7** referência por perfil gerada de um esquema comum é mais eficaz | **Não testada** (eficácia) | Offline: as 3 referências têm mesmas capacidades e exemplos validados (A 1.949 · B 2.033 · C 2.000 · Q 2.031 tokens o200k); a geração + teste elimina deriva e exemplos inválidos |

## 3. Vocabulário controlado (congelado antes de qualquer chamada)

Tabela em `experiments/authoring-profiles/vocabulary.ts`: **2 símbolos de componente, 24 de propriedade, 1 mapa de valores (3 entradas)**. Regra de congelamento fixada antes dos resultados e aplicada mecanicamente (`tokenizer-study.mts` → `data/vocabulary-verdicts.json`; um teste garante que `COMPACT_FROZEN` é exatamente o conjunto aprovado): um nome curto é mantido só se economiza ≥1 token em um tokenizador **exato** e não é pior em nenhum.

| candidato da especificação | custo marginal em contexto (o200k / cl100k, longo → curto) | veredito |
|---|---|---|
| `column`→`col`, `button`→`btn` | 0 / 0 | **sem ganho** → mantém o descritivo |
| `background`→`bg`, `color`→`fg`, `width`→`w`, `height`→`h`, `padding`→`p`, `margin`→`m` | 0 / 0 | **sem ganho** |
| `minWidth`→`minw`, `maxWidth`→`maxw`, `minHeight`→`minh`, `maxHeight`→`maxh` | 0/−1, 0/−1, +1/−1, 0/−1 | **piora** em cl100k |
| `borderWidth`→`bw` | +1 / 0 | **mantido** (único dos 13 candidatos) |
Além disso, 12 símbolos compostos (`marginTop/Right/Bottom/Left`, `paddingTop/…`, `borderColor`, `fontSize`, `fontWeight`, `textAlign`) economizam 1 token só no o200k e no legado (0 no cl100k) e formam o perfil `lean` congelado. **Dos 13 candidatos listados, 1 sobrevive.** O perfil `compact` ("como proposto") foi mantido como dado de teste para provar que a arquitetura aceita qualquer vocabulário e para medir o pacote proposto.

Decisões de design registradas (verificadas por testes): `bg`/`background` ≠ `fill` (não unificados — forma de desenho e superfície são conceitos distintos); `padding` de `@canvas` (px) **não** é o `padding` de escala; `width/height` resolvem por contexto (próprio em `@canvas/@rect`, universal `w/h` em caixas) — isso **resolve em ambos os perfis** o problema T02 de 2.7.4.1; `text.color` resolve para `fg` no fluxo e `color` no `@text` de canvas; onde o componente já tem `color` próprio (acento), o `fg` universal chama-se `textColor` no Human.

## 4. Literais escalares uniformes

Regra (spec em `docs/phase-2.7.4.2/syntax-spec.md`): escalar **nomeado** = string entre aspas, interpretada pelo tipo da propriedade; expressões, bindings, ações, listas/objetos, identificadores declarados e argumentos **posicionais** não são citados. Testado (todos passam): números, decimais, negativos (`"-2"`), percentuais (`"50%"` fica string), `"24px"` preservado, `""`, `" 5"`, `"+5"`, `"0x10"`, `"1e3"`, `"Infinity"`, `"NaN"`, `"1,5"` rejeitados em props numéricas (`INVALID_LITERAL`), `"yes"`/`"TRUE"` rejeitados em booleanas, `placeholder="300"`/`"true"`/`""` continuam strings, aspas escapadas/barras/Unicode sobrevivem aos round-trips, prefixos responsivos (`md.cols="2"`), parâmetros de componentes do usuário (só `number`/`boolean` tipados seguem a regra; nomes nunca renomeados), valores de enum dentro de `?:`/`??` seguem o vocabulário compartilhado. Palavra solta não declarada → `MISSING_QUOTES`; declarada → é expressão (mesma regra do runtime). Sem `eval`/execução dinâmica (teste varre os fontes).

## 5. Testes offline

`tests/authoring-profiles.test.ts` (196) e `tests/ai-lab.test.ts` (32) + suíte completa: **1.291 passam**. Cobertura: todos os componentes do subconjunto em 4 perfis; forma normal e saída do runtime idênticas (13 fixtures); comportamento interativo equivalente (cliques/binding em 5 fixtures); round-trips e idempotência; preservação de comentários/Markdown/strings; rejeição de colisões e propriedades duplicadas (`bg` + `background`, `width` + `w`); **injetividade em todos os 154 componentes** e identidade de ida e volta em todas as props; segurança (8 entradas hostis produzem os **mesmos** diagnósticos de produção que o equivalente canônico, em Human e Compact; nada em `packages/` importa o experimento); diagnósticos; referências; formato "tight".

**O que os testes encontraram (bugs/limitações reais, corrigidos ou registrados):** `@container` tem props próprias `maxWidth` e `padding` (colidiriam com nomes Human → prop própria vence); `@slot/@fill` são formas da linguagem fora do registro (passam intactas); **15 pares (componente, prop)** com prop própria + universal duplicados (`chart.* height/h`, `image width/w`, `shell/overlay/carousel/splitpane/scrollarea/layer h`) são **não expressíveis no Compact** (`h`/`w` colidem) e são reportados (`NON_ROUNDTRIPPABLE`), nunca mapeados em silêncio; no Human/lean/quoted: 0.

## 6. Diagnósticos experimentais

Códigos: `UNKNOWN_COMPONENT`, `UNKNOWN_PROPERTY`, `INVALID_ENUM`, `INVALID_LITERAL`, `DUPLICATE_PROPERTY`, `PROFILE_NAME`, `MISSING_QUOTES`, `LEGACY_VALUE`, `COMPONENT_NAME_COLLISION`, `NON_ROUNDTRIPPABLE`. Exemplo (testado): `@box(backgroud="red")` → Human sugere `background`, Compact sugere `bg` (o nome **registrado** do perfil, via tabela de apelidos); `@col(...)` em Human → `PROFILE_NAME: use column`; `justify="between"` → `LEGACY_VALUE: "space-between"`; empates (`maxx` ↔ `maxw`/`maxh`) viram `candidates`, **nunca** correção aplicada; `replacement` é um `{start,end,text}` na fonte **original** e o teste aplica-o e revalida. Posições de diagnósticos de produção também são as da fonte do perfil. CLI experimental: `format|check --syntax … [--json]`.

## 7. Medições de tokens (offline; `data/measurements.json`)
22 documentos (13 fixtures + 9 cenários de referência) × 5 sintaxes, mais variantes "tight". **o200k/cl100k são exatos para famílias OpenAI e proxies para Claude; "legado" é Claude-2.**

| sintaxe | o200k | cl100k | legado | caracteres | vs atual (o200k) |
|---|---:|---:|---:|---:|---:|
| canonical (atual) | 2.190 | 2.187 | 2.229 | 5.714 | — |
| quoted (ablação) | 2.206 | 2.203 | 2.243 | 5.970 | +0,73% |
| human | 2.241 | 2.206 | 2.279 | 6.373 | +2,33% |
| compact | 2.206 | 2.203 | 2.243 | 5.892 | +0,73% |
| lean | 2.209 | 2.200 | 2.245 | 6.179 | +0,87% |
| canonical **tight** | 1.989 | 1.986 | 2.173 | 5.173 | **−9,2%** |
| human tight | 2.041 | 2.026 | 2.233 | 5.818 | −6,8% |
| compact tight | 2.011 | 2.008 | 2.209 | 5.351 | −8,2% |

*(22 entradas = 13 fixtures + 9 cenários S1–S6/H1–H3.)* Compact vs Human: **−1,56% / −0,14% / −1,58%** tokens e **−7,55% caracteres** (a redução de caracteres é 5× maior que a de tokens: "uma string mais curta não é uma sequência de tokens mais curta"). Referências: A 1.949 · B 2.033 (+4,3%) · C 2.000 (+2,6%) · Q 2.031 tokens (o200k). Diagnósticos: 266 → 237 tokens (6 casos), muito variável.

**Resultado estrutural:** o único ganho de tokens mensurável (~9%) vem da convenção de espaçamento, que vale igualmente para o atual. Se for útil, deve ser avaliada como **opção de formatação independente dos perfis** — e ela só afeta documentos *gerados* se o modelo seguir o estilo (hipótese não testada).

## 8. Custo de engenharia (medido × estimado)

| item | valor | tipo |
|---|---|---|
| arquivos de produção a modificar nesta POC | **0** | medido (`git diff`) |
| arquivos de produção que uma implantação exigiria | registro (camada de nomes/aliases + validação de literais tipados) e validador; parser/runtime **não** | estimativa |
| experimento: `vocabulary.ts` 49 · `adapter.ts` 231 · `index.ts` 74 · `cli.ts` 20 · geradores/medidas 151 linhas | medido |
| regras de gramática adicionadas · linhas de parser alteradas | **0 · 0** | medido |
| símbolos mapeados · mapas de valores | 26 · 1 (3 entradas) | medido |
| casos especiais no adaptador | 9 (lista em `measurements.json`) | medido |
| sobrecarga (média de 400 execuções, `f13-dashboard`) | parse 0,085 ms → parse+adaptação Human 0,177 ms; compilar+renderizar 0,244 → 0,329 ms via Human | medido, esta máquina; absoluto < 0,1 ms |
| segurança | validação de produção roda sobre a AST canônica; 8 entradas hostis idênticas; sem eval | medido (testes) |
| manutenção | cada símbolo novo exige decisão de contexto (colisões detectadas pelo teste de injetividade); a tabela de símbolos **dobra** em referências, diagnósticos e testes por perfil | estimativa |

## 9. Benchmark: instrumentos prontos, **nenhuma chamada feita**

* 6 desafios de triagem (S1 preenchimento de forma; S2 tamanho do canvas; S3 distribuição; S4 cor do texto/acento; S5 binding + input numérico + `disabled`; S6 escalares tipados + responsivo) e 3 de validação (H1 alternância/clique; H2 gráfico de barras dirigido por dados; H3 formulário validado). **Briefings são neutros quanto à sintaxe** (idênticos em todas as configurações). Verificação por saída resolvida do runtime e por **interações roteirizadas** (digitar, alternar, clicar, redimensionar). A referência passa e as armadilhas observadas falham em **3 sintaxes** (teste).
* Notas por configuração com métricas separadas: sintaxe, semântica, conformidade ao perfil, sem avisos, tarefa satisfeita (estrita/leniente), **falha silenciosa**, categorias de erro, caracteres de diagnóstico; funcional medido só onde há predicado; **visual: não medido**. Documentos originais são guardados; **violações de perfil contam como falha** (nenhum reparo oculto).
* Execução: intercalada (configurações rotacionam por tarefa/amostra), sessões independentes, persistência atômica por chamada, retomada sem repetir, parada por teto de chamadas ou 3 falhas do provedor, estatística descritiva (Wilson 95%, Newcombe, pareado por célula). `--dry-run` valida **todo** o pipeline com um provedor falso que responde as referências (36 chamadas simuladas, 12/12 limpas por configuração; **não é resultado de modelo**).
* Critérios pré-registrados em `docs/phase-2.7.4.2/pre-registration.md`.

### Plano e consumo (estimativa, rotulada)
| estágio | chamadas | entrada ≈ | saída ≈ |
|---|---:|---:|---:|
| 1 como especificado: S1–S6 × {A,B,C} × 2 | 36 | 509 mil tokens | 14 mil |
| **1 recomendado: S1–S6 × {A,B} × 3** | 36 | 509 mil | 14 mil |
| 2 (condicional): H1–H3 × {A,B,C} × 2 | 18 | 255 mil | 7 mil |
| 3 (condicional): ablação `Q` S1–S6 × 2 | 12 | 170 mil | 5 mil |
Base: referência (tokens exatos) + ≈12 mil de sobrecarga fixa do cliente CLI (medida em 2.7.4) + ~150 do enunciado; saída ≈ 400/chamada — **estimativa**, não contagem. O consumo de cota da conta **não é legível** pela ferramenta; o limite é um teto de chamadas.

**Por que recomendo trocar C por mais amostras em B:** a premissa de C (≥10% menos tokens) já foi refutada offline; uma rodada ao vivo de C só poderia detectar queda de acerto, o que não alteraria a decisão. A·B × 3 amostras dá mais poder à pergunta que resta (B − A). O plano "como especificado" permanece disponível (`data/plan-stage1-as-specified.json`).

Comandos (nada executa sem `--authorized`):
```bash
npx tsx benchmarks/ai-harness/lab/dual-cli.ts --dry-run --configs=A,B,C,Q
npx tsx benchmarks/ai-harness/lab/dual-cli.ts --plan --stage=1 --configs=A,B --samples=3
npx tsx benchmarks/ai-harness/lab/dual-cli.ts --run --authorized="<frase do responsável>" --run-id=dual-s1 --stage=1 --configs=A,B --samples=3 --max-calls=36
npx tsx benchmarks/ai-harness/lab/dual-cli.ts --summary --run-id=dual-s1
```

## 10. Respostas às perguntas do §23
* **Nomes descritivos melhoraram a acurácia?** Não testado.
* **Aspas obrigatórias reduziram erros ou criaram ambiguidade?** Não testado com modelo. Offline: removem duas classes de erro por construção e criam `MISSING_QUOTES`; custam +0,73% tokens; e expuseram que a produção hoje aceita `pad="6"` mas rejeita `gap="4"`.
* **O nome compacto reduziu tokens?** **Não**: −1,6% (o200k), −0,1% (cl100k).
* **Quais abreviações foram úteis?** Só as compostas (`mt/mr/mb/ml/pt/pr/pb/pl`, `bw`, `border`, `fs`, `weight`, `ta`), 1 token no o200k/legado, 0 no cl100k.
* **Inúteis ou prejudiciais?** Inúteis: `col`, `btn`, `bg`, `fg`, `w`, `h`, `p`, `m`. Prejudiciais: `minw/maxw/minh/maxh` (+1 token no cl100k); `w/h` ainda geram 15 pares não expressíveis no Compact.
* **Categorias de erro reduzidas / novas?** Não medido com modelo. Previstas: reduzidas T01/T02/T06 (por construção ou resolução contextual); novas: `MISSING_QUOTES`, `PROFILE_NAME`.
* **A conversão preservou a semântica?** Sim no subconjunto (13 fixtures × 4 perfis, comportamento incluso).
* **Aumento material de complexidade?** Parser e registro: 0. Adaptador: 231 linhas e 9 casos especiais. Manutenção por perfil: dobra símbolos/referências/diagnósticos.
* **Mantenível?** Sim se houver **um** vocabulário humano e testes de injetividade; a dualidade acrescenta custo sem benefício demonstrado.
* **Dual justificado?** **Não** com os dados atuais. **Human sozinho melhor que dual?** Plausível; **melhor que o atual: não testado**.
* **Evidência faltante:** toda a de modelo (H1, H2, H4 aprendizado, H6 reparo, H7 eficácia), outros modelos, visual/funcional além dos predicados, componentes fora do subconjunto, folhas de tema, argumentos posicionais.
* **O que a 2.7.5 deve implementar, se algo:** (1) correções de catálogo/documentação já isoladas em A (independem de qualquer modelo); (2) **se** a rodada 1 mostrar B − A ≥ ~15 pp: camada de nomes Human no registro e validação de literais tipados, sem mexer em parser; (3) rejeitar o vocabulário compacto; (4) avaliar o espaçamento "tight" como opção do formatador.

## 11. Decisão

| opção | veredito |
|---|---|
| GO — Dual | **Não** (Compact falhou sua premissa) |
| GO — Human only | **Ainda não**: falta evidência de modelo |
| GO — Selective | Parcial: correções de catálogo/referência e a resolução contextual de `width/height`/`color` são independentes do perfil e já provadas mecanicamente — **mas** seu efeito na IA também não foi medido |
| **CONDITIONAL GO (Human/aspas)** | **Recomendado.** Experimento mínimo: estágio 1 recomendado (36 chamadas) |
| NO-GO | **Compact (vocabulário abreviado)** |

Esta recomendação não depende de o código já existir: o experimental pode ser arquivado sem perda de dados se a rodada 1 for negativa.

## 12. Limitações
Sem modelo (nenhuma H de comportamento testada); tokens: OpenAI são proxies de Claude; escala de tempo medida em uma máquina; subconjunto (21 componentes); folhas de tema, posicionais, `@use`/módulos fora; "tight" descarta comentários (variante de medição); um provedor/modelo previsto; qualidade visual não medida; os fixtures foram escritos por mim (sem validação cega); os cenários de validação H1–H3 foram escritos depois do congelamento mas não foram executados.

## 14. Resultado da rodada 1 (36 chamadas reais, autorizadas)
Execução: `claude -p` pela assinatura (claude.ai), modelo `claude-sonnet-5-5`, esforço **médio** (`NEXTMD_EFFORT=medium`), A × B × 6 desafios × 3 amostras, sessões independentes, ordem intercalada, run-id `dual-s1` (dados brutos por chamada em `benchmarks/ai-harness/results/dual/dual-s1/`). Desvio do plano: a execução caiu na 31ª chamada por um bug do runner (montava um prompt de reparo desnecessário com `repairs=0`); corrigi com uma guarda e retomei — nenhuma chamada repetida, todas persistidas.

| config | sintaxe | semântica | sem avisos | conforme ao perfil | tarefa | falha silenciosa | limpo |
|---|---:|---:|---:|---:|---:|---:|---:|
| A atual | 18/18 | 18/18 | 18/18 | 18/18 | 17/18 (94%, IC95 74–99) | 1/18 | 17/18 |
| B Human | 18/18 | 18/18 | 18/18 | 18/18 | 17/18 (94%, IC95 74–99) | 1/18 | 17/18 |

* **B − A = 0 pp** (critério pré-registrado: ≈ +15 pp). Os desafios S1–S5 foram 3/3 nas duas configurações; a única falha de cada lado é **a mesma**, em S6 (`lg.cols=4` em vez de `cols=4` + `sm`/padrão: colunas 4/2/2 em vez de 4/2/1) — erro de semântica de breakpoints, **independente da sintaxe**.
* **Efeito teto:** com este modelo e esta referência, A já acerta ~94–100% na primeira tentativa; o conjunto de triagem **não discrimina** (diferença detectável com n=18 por braço é de dezenas de pontos). O resultado é "sem diferença observável", **não** "Human não ajuda".
* **Tokens (medidos pelo CLI, inclui overhead fixo):** entrada média 14.886 (A) vs 15.033 (B), **+1,0%**; saída total 1.669 (A) vs 1.129 (B) sobre 18 chamadas (diferença de variação do modelo; amostras pequenas).
* Violações de perfil/aspas: **0/18** em B — o modelo seguiu a regra de aspas sem erro `MISSING_QUOTES`.
* Não rodados: C (premissa já refutada offline), estágios 2 e 3. Limites: um modelo, um esforço, n=3 por célula, sem teste visual.

**Aplicação dos critérios:** Human não atingiu +15 pp, mas também não regrediu e a regra de aspas foi seguida sem erros → **não há evidência para implantar Human agora, nem contra**; Compact segue NO-GO. Decisão revisada: **NO-GO para implantação por ora; Human permanece CONDITIONAL**, só reabrir com desafios mais difíceis (os holdouts H1–H3, ou o modelo menor Haiku, onde o efeito teto é menor) ou se houver outro motivo (custo de tokens, diagnósticos).

## 14b. Estágios 2 e 3 (30 chamadas reais; total 66 = o teto do plano)
Mesmo modelo/esforço/provedor. Run-ids `dual-s2`, `dual-s3` em `benchmarks/ai-harness/results/dual/`. Desvio: o estágio 3 começou só com S1 (a lista de tarefas padrão da CLI); reexecutei com `--tasks=S1..S6` e retomei (2 chamadas puladas, 10 novas, total 12). C **não** foi rodado em S1–S6 (passaria do teto de 66); C só aparece nos holdouts.

**Estágio 2 — holdouts H1–H3 × {A, B, C} × 2 amostras (18):**
| config | tarefa satisfeita | sintaxe | semântica | conforme ao perfil | falha silenciosa |
|---|---:|---:|---:|---:|---:|
| A atual | 4/6 | 6/6 | 4/6 | 6/6 | 0/6 |
| B Human | 4/6 | 6/6 | 4/6 | 6/6 | 0/6 |
| C Compact | 4/6 | 6/6 | 4/6 | 6/6 | 0/6 |

H1 (alternância/clique) e H2 (gráfico de dados): 2/2 em todas. **H3 (formulário validado): 0/2 nas três sintaxes**, com o **mesmo** erro em 6/6: `unknown-function` — o modelo escreveu `email.split("@")` (método de string que a linguagem não tem); a referência não ensina a função de string correta (`str.includes(...)`). É uma **lacuna de cobertura da referência/biblioteca**, comum a todos os perfis, não efeito de sintaxe. Candidato claro para 2.7.5 (independe de perfil). Atenção: o diagnóstico existe (`unknown-function`), mas o gerador de 1 tentativa não o vê; um ciclo de reparo (não medido aqui) provavelmente o corrigiria.

**Estágio 3 — ablação Q (canonical + aspas/valores, nomes atuais) × S1–S6 × 2 (12):** 11/12 limpo (92%, IC95 65–99). A única falha é S6 (breakpoints, a mesma da rodada 1). Aspas sozinhas **não** introduzem erros com este modelo.

**Consolidado (66 chamadas, sintaxe → tarefa satisfeita):** triagem S1–S6: A 17/18, B 17/18, Q 11/12; holdouts H1–H3: A 4/6, B 4/6, C 4/6. Diferença B−A: **0 pp** nos dois conjuntos (todas as comparações pareadas empatam; nenhuma célula discordante entre perfis). Tokens de entrada por chamada (inclui ~12 mil de overhead do CLI): A ≈ 14,9 mil, B ≈ 15,0 mil (+1%), C ≈ 15,0 mil.

### Decisão final (critérios pré-registrados)
* **Human**: critério (+15 pp) **não atingido** (0 pp em 36 + 12 pares); sem regressão; aspas seguidas sem erro. **Não implantar** com base em acurácia — a premissa "nomes descritivos/aspas melhoram a 1ª tentativa" **não foi confirmada** para Sonnet 5.5 médio; o teto de acerto (~94–100%) deixa pouco espaço. Reabrir apenas para modelos menores ou outro motivo.
* **Compact**: critério (≥10% menos tokens) **refutado** (−1,6%/−0,1%); sem ganho de acerto. **NO-GO**.
* **Dual**: **NO-GO**. Não há benefício medido que justifique dois perfis.
* **O que os dados realmente apontam** (independe de perfil, para 2.7.5): (1) cobrir funções de string na referência (`str.includes`), causa da única falha dos holdouts; (2) clarificar breakpoints responsivos (`md.`/`sm.`; `lg.` não é o padrão), causa da única falha da triagem; (3) opção de formatação "tight" (~−9% de tokens, sem efeito semântico) se tokens importarem; (4) corrigir as inconsistências de produção expostas (aliases mortos, números entre aspas aceitos em uns props e não em outros). Cada item é melhoria barata e isolada, com efeito verificável pelos mesmos harness e desafios.
* **Limites**: um modelo e um esforço; n pequeno (poder para detectar só diferenças grandes); H1–H3 saturaram em 2 de 3; C ausente na triagem; sem teste visual; Haiku/modelos menores não testados.

## 13. Estado do Git e inventário
Branch `phase-2.7.4.2-dual-authoring-syntax`. Produção: **0 linhas alteradas**. Modificados: `benchmarks/ai-harness/lab/runner.ts` (intercalação, nota customizável, parada por falhas; compatível com os testes 2.7.4.1), `tests/ai-lab.test.ts`. Novos: `experiments/authoring-profiles/**` (vocabulário, adaptador, API, CLI, geradores, medidas, 13 fixtures), `benchmarks/ai-harness/lab/{scenarios,profile-grade,stats,dual-cli}.ts`, `tests/authoring-profiles.test.ts`, `docs/phase-2.7.4.2/**`, este relatório. ZIP de evidências: `nextmd-fase-2.7.4.2.zip` (ignorado pelo git). Sem push/merge/deploy.

**Aguardando decisão** sobre: (a) estágio 2 (18 chamadas, H1–H3) e/ou um modelo menor para reduzir o efeito teto; (b) qualquer implementação de produção.
