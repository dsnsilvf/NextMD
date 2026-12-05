# NextMD — Fase 2.7.4.1: investigação de causa raiz da baixa acurácia de autoria por IA

Branch `phase-2.7.4.1-root-cause-investigation` (a partir de `phase-2.7.4-authoring-efficiency`). Fase de **pesquisa e diagnóstico**: nenhuma mudança de linguagem, gramática, validador, runtime ou segurança. **Nenhuma chamada a modelo foi feita nesta fase** (nem paga, nem via CLI). Tudo abaixo vem de dados já existentes, análise estática e execução local determinística. Nada foi publicado, enviado ou mesclado.

## 0. Resumo executivo

**Pergunta:** por que só 56–63% das gerações saem limpas na primeira tentativa, e o que fazer para que a linguagem seja previsível sem depender de reparo?

**Resposta curta, com o nível de evidência de cada afirmação:**

1. **A baixa taxa inicial não é, em sua maior parte, falha do modelo.** Das 28 gerações reprovadas na primeira tentativa na única rodada com documentos brutos preservados (2.7.3, n=50), **24 envolvem uma inconsistência/regra pouco intuitiva da linguagem, 21 envolvem documentação incorreta ou insuficiente, 5 envolvem o próprio benchmark, e 5 tocam a classe “modelo” (4 delas por regras documentadas mas contraintuitivas, ignoradas); só 1 (B06#1, erro funcional) é exclusivamente do modelo** (classes sobrepostas; ver §5). Evidência: sondas executáveis + leitura do código do gerador de documentação. *Limite:* um modelo (Sonnet via CLI), um prompt, n=50; a atribuição é uma avaliação, não um experimento controlado.
2. **A documentação de IA de 2.7.3 estava objetivamente errada em pontos que explicam diretamente as falhas mais frequentes.** `host.catalog()` (a superfície entregue a integradores “para o system prompt”) diz “*Any component also takes: … bg= border= … w= h=*” e **omite `fill/stroke/strokeWidth/opacity/rotate` das assinaturas** (`packages/host/src/catalog.ts:6` lista de exclusão em `sig()`, `:30` frase “Any component also takes…”). Resultado: B08 (geometria) **0/5** limpas com essa referência, contra 4/5 quando uma única linha do Core dizia “formas usam fill/stroke”. O exemplo `@badge { @glyph("check") Ok }`, mostrado como válido em `llms.txt` e `complete.txt`, **é rejeitado pelo parser atual**. *Ainda presente no código: `catalog.ts` não foi corrigido (fora de escopo).*
3. **O benchmark mede mal em ambos os sentidos.** (a) *Falsos negativos:* 5/28 reprovações são texto exigido que só aparece após interação (mensagem de erro de B02, modal fechado de B10) — impossível num render estático; (b) *falsos positivos:* o validador **aceita sem aviso** `@badge("Cart: {{ n }}")` e o resultado renderiza `{{ n }}` literal; **4 dos 42 documentos “limpos no final” (≈10%) e 1 dos 22 “limpos na primeira” contêm isso** (regex heurística, B06 5/5 amostras usam o padrão). (c) A temperatura registrada (`0`) é falsa para o provedor CLI, que não a configura. (d) Os resultados eram gravados só no fim, daí a perda dos documentos da rodada 2.7.4.
4. **Não há evidência de que “mais/menos tokens” resolva.** As diferenças entre as 5 configurações (56–63%) estão dentro do ruído (IC95% de Wilson ≈ ±14 pp, todos com limite superior ≤ 75%: a meta de 85% é de fato não atingida, mas **nenhuma comparação entre configurações é significativa**). Pior: o agregado **esconde uma troca de perfil** — o Core melhorou B05/B06/B08 (4–5/5) e **piorou B02/B03/B04** (2/5, 2/5, 1/5 contra 5/5, 5/5, 2/5 da referência antiga). A causa dessa regressão **não pôde ser determinada** (os documentos brutos da rodada 2.7.4 foram perdidos).
5. **Dois terços do problema são tratáveis sem alterar a gramática** (corrigir catálogo/documentação, diagnosticar a interpolação literal, melhorar o benchmark): 22 das 28 células reprovadas teriam o *problema declarado* resolvido por correções de vocabulário/regra *se* os modelos as seguissem — o que **não está medido** (é a hipótese principal a testar na próxima rodada paga; §13).
6. **A linguagem tem ≥ 18 regras especiais que contrariam HTML/CSS/SVG/JSX/Tailwind** (§6). As mais caras em acertos de primeira tentativa: formas de desenho usam outro vocabulário que o resto (9 células), `polygon.points` não aceita a string SVG que `path.d` aceita (6), `@text` existe com dois vocabulários opostos, `{ texto }` em linha única (6), `bind=` em parâmetro (4).

Resposta ao lema: **“Predictability is a language design requirement”** — a evidência apoia que a principal fonte de imprevisibilidade é *interna* (dois dialetos no mesmo idioma: caixa × forma, `@text` × `@text`, `variant` × `variant`) e *documental*, não a falta de capacidade do modelo.

## 1. Metodologia

* **Dados usados:** `benchmarks/ai-harness/results/run-1796474812829.json` (50 gerações NextMD 2.7.3 com **todos os documentos** e a rodada de reparo), `274-partial-from-logs.json` (5 configurações, só métricas, sem documentos), código-fonte do harness/validador/catálogo, `dist-authoring/schema/registry.json`, referências `docs/ai/**`.
* **Revalidação offline:** os 50 documentos foram revalidados com o validador atual (22/50 limpos na 1ª tentativa — coincide com o registro original, o que valida a reprodutibilidade).
* **Instrumentos criados (todos locais):** `benchmarks/ai-harness/lab/{grade,runner,challenges,cli}.ts` (avaliação multimétrica; execução persistente e retomável; 13 micro-desafios com solução de referência e “armadilha” de falha observada; CLI que **recusa** chamar modelo sem autorização textual), `benchmarks/ai-harness/investigate/*.mts` (revalidação, sondas), `docs/phase-2.7.4.1/data/*` (resultados e scripts de análise), `tests/ai-lab.test.ts` (21 testes).
* **Disciplina de evidência:** cada afirmação é marcada **A** (reprodutível por script/sonda/código), **B** (leitura/grep de texto), **C** (inferência). Hipóteses não verificadas estão listadas em §11. Sondas “hipotéticas” (escritas por mim) estão marcadas como tais e **não** são comportamento observado de modelo.
* **Não foi feito:** nenhuma chamada a modelo; nenhuma auditoria componente a componente dos 154; nenhuma medição de qualidade visual/equivalência funcional; nenhuma pesquisa web sobre linguagens concorrentes (a §9 usa conhecimento prévio, **não reverificado**).

## 2. Auditoria do benchmark

| # | achado | evidência | efeito |
|---|---|---|---|
| A1 | `temperature: 0` é gravado mesmo para o provedor CLI, que **não** a configura (`providers.ts` `claudeCli`; `run.ts` grava `provider === undefined ? null : 0`) | A (código) | configuração registrada é falsa; reprodutibilidade sobrestimada. Corrigido no `lab/runner.ts` (campo `temperature: null` + aviso no manifesto) |
| A2 | Resultados gravados apenas ao fim da execução | A (código `run.ts`; pasta `results/274` vazia) | interrupção apaga tudo: foi o que ocorreu em 2.7.4. Corrigido: persistência atômica por chamada + retomada (`lab/runner.ts`, testado com interrupção simulada) |
| A3 | “limpo” = erros 0 **e** avisos 0 **e** texto presente: uma métrica única | A | mistura sintaxe, semântica, avisos e requisitos. Reclassificação abaixo |
| A4 | Texto exigido que só existe após interação (erro de B02; “Save/Cancel” em modal fechado de B10; “Page” em B06 com rótulo padrão em português) | A (dry-run `KNOWN`; revalidação) | **5/28 reprovações são exclusivamente do benchmark**; B10 não pode ficar limpo por construção sem reparo |
| A5 | Render estático (`renderToStaticMarkup`) não contém CSS: estilos são aplicados por classes injetadas | A (HTML de `justify=between` não contém `space-between`; está na árvore resolvida `sx`) | o harness antigo só enxerga **diagnósticos + texto**; qualquer erro de estilo que o validador não diagnostique passa. Os desafios novos leem `sx` da árvore resolvida |
| A6 | `@badge("Cart: {{ n }}")` e `@heading("${{ p.price }}")` são aceitos sem diagnóstico e renderizam literal | A (sondas `interp-in-string-arg`, `interp-dollar-brace-in-string`) | **falso positivo**: 1/22 limpas-na-1ª e 4/42 limpas-no-final contêm o padrão (regex) |
| A7 | O Core de 2.7.4 foi escrito depois de ler as falhas **dos mesmos 10 cenários** (`docs/phase-2.7.4/failure-analysis.md` → linhas “Drawing shapes use fill/stroke”, “never @use”, “justify=between”) | B | sem conjunto de validação separado: a melhora de B05/B06/B08 não generaliza |
| A8 | Tamanho amostral | A | n=46–50 por configuração: IC95% de Wilson: antiga 42–70%, core 46–74%, core+módulos 44–72%, completa 47–74%, core+DS 49–75%. Rodada original 2.7.3: 22/50 = 31–58%. **A mesma configuração deu 44% e 56% em duas rodadas** |
| A9 | Cascata de diagnósticos: uma linha com texto em `{ }` gera 4–6 erros (inclusive `unclosed-block` em ancestrais) | A (B04#1, B05#3, B09#4) | contagem por diagnóstico infla; este relatório conta **por célula** |
| A10 | B09 tem `requiredText: []` e briefing mínimo | A (manifest) | “limpo” em B09 = “sem diagnóstico”; conteúdo não é verificado |
| A11 | O CLI (`claude -p`) injeta o prompt de sistema do Claude Code (≈12 mil tokens de entrada fixa medidos em 2.7.4) | B | variável não controlada; não foi possível medir seu efeito |
| A12 | A extração de código funcionou nos 50 casos (nenhum documento contém ``` após extração) | A | **hipótese de falha de extração rejeitada** |
| A13 | Qualidade visual e equivalência funcional não são medidas | A | “limpo” ≠ “correto” (A6) |

**Lacunas conhecidas B06/B10:** B10 — `Save/Cancel` só existe com o modal aberto (falha do benchmark, não da IA). B06 — a referência fixa do harness não passa por “Page” (rótulo do componente de paginação em português; limitação do produto, não do modelo); **além disso, B06#1 é um erro funcional genuíno do modelo** (sintaxe válida, `list.where(products,"cat",cat)` com `cat="All"` esvazia a lista): é exatamente o caso que um benchmark de requisitos deve pegar, e pegou.

### 2.1 Métricas separadas (revalidação dos 50 documentos 2.7.3, 1ª tentativa; `data/multi-metric.json`)

| métrica | resultado | observação |
|---|---:|---|
| 1. válido sintaticamente | 44/50 | 6 reprovadas por sintaxe (texto em `{ }`, declaração em linha) |
| 2. válido semanticamente (sem erros) | 37/50 | 13 com erro de algum tipo |
| 3. sem avisos | 31/50 | |
| só avisos (sem erro) | 12/50 | `bg` em formas, `points` string, etc. — **não cosméticos**: sondas mostram preenchimento padrão no lugar da cor e polígono vazio |
| sem erro/aviso, falta só texto | 3/50 | texto dependente de estado |
| 5. requisitos atendidos (texto presente no render) | 41/50 | todos os 9 ausentes **existem no código** e ficam ocultos por estado/filtro — nenhum “falta no código” |
| **limpo (critério antigo)** | **22/50** | |
| sem erro **após reparo** | 49/50 | limpo após reparo: 42/50 |
| 6. equivalência funcional · 7. qualidade visual | **não medidas** (`null`) | não há medição offline confiável; não foram estimadas |

Ou seja: **74% (37/50) já saem sem erro na primeira tentativa**; o critério único “limpo” (44%) subestima a corretude sintática e **superestima** a corretude funcional (A6). Nenhuma das duas é “a taxa verdadeira”.

### 2.2 Perfil por cenário (primeira tentativa limpa; dados de 2.7.3 e das 4 configurações 2.7.4)

| config | B01 | B02 | B03 | B04 | B05 | B06 | B07 | B08 | B09 | B10 |
|---|---|---|---|---|---|---|---|---|---|---|
| 2.7.3 (llms.txt) | 5/5 | 5/5 | 5/5 | 2/5 | 2/5 | 1/5 | 5/5 | **0/5** | 1/5 | 0/1 |
| 2.7.4 core | 5/5 | 2/5 | 2/5 | 1/5 | 4/5 | 4/5 | 5/5 | **4/5** | 1/5 | 0/1 |
| core+módulos | 5/5 | 4/5 | 2/5 | 1/5 | 2/5 | 3/5 | 5/5 | 5/5 | 0/5 | 0/1 |
| completa | 5/5 | 4/5 | 1/5 | 2/5 | 5/5 | 3/5 | 5/5 | 4/5 | 0/5 | 0/2 |
| core+design system | 5/5 | 2/5 | 2/5 | 0/5 | 5/5 | 3/5 | 5/5 | 5/5 | 2/5 | 0/1 |

Cenários “fáceis” (B01–B04, B07): antiga 22/25; core 15/25; core+módulos 17/25; completa 17/25; core+DS 14/25. Cenários “difíceis” (B05, B06, B08–B10): antiga 4/21; core 13/21; core+módulos 10/21; completa 12/22; core+DS 15/21. **A documentação nova trocou acerto em B02/B03/B04 por acerto em B05/B06/B08.** (C: provável que o Core, escrito a partir de falhas observadas, tenha removido contexto de fluxo básico — não verificado; sem documentos brutos não há como saber.)

## 3. Taxonomia de falhas (28 gerações reprovadas na 1ª tentativa, 2.7.3)

Regras de classificação em `data/taxonomy.py` (impressas, determinísticas), com 1 sobreposição manual documentada (B06#1 → T16). Uma célula pode ter várias causas. Dados: `data/taxonomy.json`, `data/raw-diagnostics.json` (código original, diagnóstico, linha).

| id | causa raiz | células | cenários | evidência | confiança |
|---|---|---:|---|---|---|
| T01 | forma de desenho estilizada com vocabulário de caixa (`bg/border/bw/color/fg`) | 9 | B08 ×4, B10 ×5 | A: registro (formas: `fill/stroke/strokeWidth`), `catalog.ts`, sonda `bg-on-circle` (cor cai para o accent padrão) | alta |
| T03 | `@polygon("x,y x,y")` (string SVG) | 6 | B08 ×4, B10 ×2 | A: sonda `polygon-string-points` (polígono vazio); `path` aceita string SVG, `polygon` não | alta |
| T13 | texto exigido só após interação (benchmark) | 5 | B02 ×2, B10 ×3 | A | alta |
| T08 | filho não permitido (`@row` em `@shell`, `@style` em `@style`) | 5 | B03, B05 ×3, B09 | A: aviso, mas o conteúdo renderiza | alta |
| T04 | texto dentro de `{ }` de uma linha / após componente | 4 | B04, B06 ×3 | A: sonda; **o exemplo equivalente é dado como válido na referência 2.7.3** | alta |
| T09 | `bind=` em parâmetro de componente (`email: binding` ausente) | 4 | B09 ×3, B05 | A; B: `v: binding` está documentado e foi ignorado | média (pode ser modelo) |
| T02 | `@canvas(w=,h=)` / `w="full"` | 4 | B08 | A: sonda; o canvas já é `width:100%` ⇒ `w="full"` seria inócuo | alta |
| T11 | pilha de fontes CSS (`"Georgia, serif"`) | 3 | B09 | A: sonda; fonte ignorada | alta (efeito cosmético) |
| T06 | `justify=space-between`, `shadow=none` em forma | 2 | B04, B08 | A; B: `llms.txt` nunca lista os valores de `justify` | alta |
| T12 | `@text` de fluxo com `bold/color` (props do `@text` de canvas) | 2 | B05, B09 | A: sondas | alta |
| T05 | `@style(x) { bg: "#fff" }` em linha | 2 | B05, B09 | A | alta |
| T10 | `@use Nome(...)` para componente local | 2 | B10 | A; B: ausente em `llms.txt` | alta |
| T07 / T14 / T15 / T16 / T17 | `flex=1`; `stroke=2` (largura como cor); `@node shape=rounded`; erro funcional de filtro; `rotation` em elipse | 1 cada | B05; B10; B08; B06; B08 | A | alta (T16: é erro do modelo) |

### 3.1 Pareto (por célula)

Cobertura cumulativa se cada causa fosse eliminada **isoladamente do restante** não é aditiva (células multi-causa). Medida mais honesta, “células cujos *únicos* problemas pertencem ao conjunto”:

| conjunto de causas corrigidas | células resolvidas de 28 |
|---|---:|
| T01+T02+T03 (vocabulário de formas/canvas/pontos) | 2 |
| T01–T06 (+texto em chaves, declaração em linha, CSS keyword) | 8 |
| todas as de linguagem/documentação (T01–T12, T14, T15, T17; exclui T13 benchmark e T16 modelo) | **22** |
| T13 (apenas benchmark) | 2 |

Leitura: **nenhuma causa isolada domina**; a falha é de “cauda longa de pequenas inconsistências” (17 causas distintas em 28 células). Só um conjunto amplo de correções move a taxa — e isso é compatível com “linguagem com complexidade acidental”, não com “um bug de documentação”. Por cenário: B08 5, B09 5, B10 5, B05 4, B06 4, B02 2, B04 2, B03 1 — **os cenários de Drawing e design-system concentram 15/28**.

### 3.2 Exemplos reais (código original → diagnóstico → forma correta)
* T01 — `@circle(470, 150, 50, bg="#fde68a", opacity=0.25)` → `unknown-prop: @circle has no property "bg"` → `fill="#fde68a"`. *(B08#1; a mesma geração repetia o erro em dezenas de linhas — uma escolha de vocabulário, não dezenas de erros independentes.)*
* T03 — `@polygon("250,140 232,165 …")` → `bad-prop: "points" expects a list` → `@polygon([[250,140],[232,165],…])`.
* T04 — `@accordion("Can I cancel anytime?") { Yes, cancel at any time… }` → `unexpected-text` + 3 `unclosed-block` nos ancestrais → texto em linha própria dentro do bloco.
* T06 — `@row(…, justify=space-between, …)` → `undefined-variable "space"`, `"between"` → `justify=between`.
* T09 — `@component Panel(…, email: binding)` ok, mas `@Panel(…, email=emailL)` com `bind=email` no corpo onde `email` não foi declarado `binding` → `bind-not-state`.
* T10 — `@use StatCard("Revenue", …)` → `unknown-component "@use"` + `undefined-variable` + `unknown-function` (3 erros por 1 engano).

## 4. A documentação como sistema de aprendizagem

Verificação textual (`data/doc-coverage.py`; heurística por regex, **não** teste de compreensão):

| exigência para acertar | llms.txt (2.7.3) | core | módulo canvas | completa |
|---|:-:|:-:|:-:|:-:|
| formas usam fill/stroke (não bg/border) | – | sim | – | sim |
| assinatura de `@circle` lista `fill=` | **–** | – | sim | sim |
| `@polygon` mostra lista de pares | – | – | sim | sim |
| texto em `{ }` de uma linha é erro | – | sim | – | sim |
| **exemplo inválido apresentado como válido** | **sim** | – | – | **sim** |
| declarações uma por linha | – | sim | – | sim |
| valores de `justify` (inclui `between`) | – | sim | – | sim |
| `@use` é para módulos | – | sim | – | sim |
| `flex` aceita só row/column/true | – | – | – | – |
| `font` = nome de família | – | – | – | – |
| `@text` de fluxo: `fg/weight`, não `color/bold` | – | – | – | – |
| ressalva de texto dependente de estado | – | – | – | – |

Achados (A/B): (i) **a referência de 2.7.3 mentia sobre Drawing** (catálogo gerado afirma `bg= border= w= h=` universais e retira `fill/stroke/strokeWidth/opacity/rotate` das assinaturas por uma lista de exclusão em `sig()`); a única geração que ensinou a “forma correta” foi a leitura do módulo `canvas`/linha do Core. (ii) **Prosa não validada contradiz o parser**: o teste de 2.7.4 compila *blocos de código*; o exemplo `@badge { … Ok }` está em prosa/inline e passou despercebido (já registrado como limite em 2.7.4). (iii) Cinco exigências (flex, font, `@text`, estado oculto, e a regra de interpolação em argumento) **não estão em nenhuma referência** — a documentação *enumera* componentes e props, mas **não ensina as exceções**, e o modelo não tem como descobri-las. (iv) A regra “texto em argumento não interpola” está num bullet do Core (“String ARGS are not interpolated”), **mas `llms.txt` diz “{{expr}} interpolates”** sem restrição — leitura natural para qualquer modelo com Vue/Handlebars. (v) Não há evidência de que aumentar tokens ajude: a completa (41,9 mil tokens de entrada) igualou o Core (16,8 mil).

**O que um autor precisa saber para acertar de primeira (derivado das 17 causas):** o vocabulário de Drawing; a forma de `points`; a regra de texto/`{ }`; os valores de `justify`; `@Nome` vs `@use`; `: binding`; as duas faces de `@text`; e que `{{ }}` só funciona em linhas Markdown. É um conjunto **pequeno e enumerável** (≈ 10 linhas) — o Core atual cobre ~6; faltam 4–5 itens (tabela acima). *Isto é hipótese de documentação, não comprovada em geração.*

## 5. Quanto do problema pertence a quê (28 células reprovadas, 2.7.3; classes sobrepostas)

| classe | células tocadas | exclusivamente nesta classe | evidência |
|---|---:|---:|---|
| **linguagem** (inconsistência / regra contraintuitiva) | 24 | 3 | A (sondas, registro) |
| **documentação** (incorreta ou insuficiente) | 21 | 0 | A/B (código do catálogo, grep) |
| **benchmark** | 5 | 2 | A |
| **modelo** (erro sem causa externa identificada) | 5 (inclui regras documentadas e ignoradas) | 1 (B06#1) | A/B |

Combinações exatas: documentação+linguagem 15; só linguagem 3; benchmark+doc+linguagem 3; só benchmark 2; só modelo 1; doc+linguagem+modelo(+regra) 3; modelo+regra 1. **A maior fatia (15/28) é conjunta linguagem+documentação**: a linguagem diverge de uma convenção forte *e* a documentação não corrige ou até reforça a expectativa errada.

**Sobre o modelo:** só um modelo foi testado. Não há evidência para afirmar “outro modelo faria melhor/pior”. O que se pode dizer: os 22 acertos de primeira em B01/B07 (10/10) e em B02/B03 com a referência antiga mostram competência alta quando a linguagem se alinha às convenções; e o único erro puramente funcional foi 1/28 (3,6%).

## 6. Consistência interna e transferência de conhecimento

Matriz completa: `docs/phase-2.7.4.1/consistency-matrix.md` (154 componentes, 82 props universais, 197 nomes próprios, 92 de uso único, 6 formas de corpo, 31 componentes com filhos restritos, **≥18 regras especiais**, todas com sonda). Resumo das divergências mais custosas, classificadas conforme as 5 categorias pedidas:

| comportamento do modelo | classe | justificativa |
|---|---|---|
| `bg=` / `border=` / `bw=` em formas (9 células) | **3 inferência razoável + 4 inconsistência interna** (e 2 induzido por documentação) | 99% do resto da linguagem usa `bg/border`; o catálogo afirma que “qualquer componente” os aceita |
| `@polygon("x,y x,y")` (6) | **5 divergência desnecessária** de SVG | `path` já aceita a string SVG; aceitar também no `polygon` é determinístico e seguro |
| `@text(bold=, color=)` (2) | **4 inconsistência** + 3 | dois `@text` com vocabulários opostos |
| `justify=space-between` (2) | **5 divergência** (CSS) + 2 documentação | Tailwind/NextMD dizem `between`; o modelo trouxe o CSS |
| `{{ n }}` em argumento string (B06 ×5; aceito silenciosamente) | **3 inferência razoável** (Vue/Handlebars/Mustache) + 1 documentação ambígua (“{{expr}} interpolates”) + falha de diagnóstico | o validador não diz nada |
| `@accordion("Q") { texto }` (4) | **3 inferência** (JSX/HTML) + 2 documentação (exemplo inválido) | |
| `@canvas(w=, h=)` (4) | **4 inconsistência**: `w/h` valem em todo lugar menos canvas/formas | `h` **e** `height` já coexistem em charts/shell |
| `stroke=2` (1) | 4 inconsistência | SVG: `stroke-width`; NextMD: `strokeWidth` camelCase |
| `font: "Georgia, serif"` (3) | **5 divergência** (CSS) | |
| propriedades ausentes do registro (`bold` em `@text`, `rotation` em elipse…) | **nenhuma é invenção arbitrária (cat. 1)**: cada propriedade “inventada” observada existe em outro componente da própria linguagem ou em CSS/SVG | inspeção dos 28 casos (A) |

Conclusão: **nenhum dos 28 casos é “invenção arbitrária” do modelo** (A, por inspeção); todos são transferência de (i) outro lugar da própria linguagem (bg/border → formas; `@text`), (ii) CSS/SVG/JSX, ou (iii) documentação. Isso não autoriza aceitar qualquer propriedade: a proposta é **fechar as lacunas entre domínios do NextMD** e **converter** ou **diagnosticar com a forma correta** convenções externas.

Positivo: a transferência de Tailwind funciona (B01/B07 10/10).

## 7. Experimentos mínimos e controlados (todos locais)

### 7.1 Bateria de sondas de conhecimento prévio — `benchmarks/ai-harness/investigate/probes.mts`, `probes-consistency.mts`
106 casos (71 em `probes.json`: 44 extraídos de gerações reais, 27 hipotéticos e marcados como tais; mais 35 em `probes-consistency.txt`, escritos para testar divergências do registro) → aceitos / aviso / erro / efeito de renderização. Principais: `fill-on-circle` OK vs `bg-on-circle` WARN; `justify=between` OK, `space-between` ERRO; `canvas-width-height-named` OK, `canvas-w-h` WARN; `polygon-list` OK, `polygon-string` WARN (vazio); `flow-text-fg-weight` OK, `flow-text-color-bold` WARN, `canvas-text-color-bold` OK; `interp-concat` OK e correto, `interp-in-string-arg` **aceito sem aviso e literal**. *A sonda `node-shape-ellipse` foi escrita com a ordem de argumentos errada; seu resultado não é usado.*

### 7.2 Micro-desafios — `benchmarks/ai-harness/lab/challenges.ts` (13)
Cada um testa **um** conceito (círculo preenchido, tamanho do canvas, distribuição, componente reutilizável, binding, valor em string, lista dirigida a dados, estilo nomeado, tabela composta, grid responsivo, polígono, acordeão, texto em negrito/vermelho), com predicado determinístico sobre a **árvore resolvida/HTML** (não só diagnósticos), solução de referência (passa) e armadilha de falha observada (**tem de falhar**) — `tests/ai-lab.test.ts` verifica os 13 pares. **Nenhum modelo foi executado neles.** Os desafios existem como instrumento para a rodada autorizada (§13).

### 7.3 Experimentos de modelo
**Não executados** (sem autorização). Condições previstas (documentação atual / alternativa / exemplos extras / assinaturas do schema / instruções explícitas / informação irrelevante) estão no plano pré-registrado de §13.

## 8. Comparação com linguagens familiares (conhecimento prévio; **não reverificado nesta sessão**)

| convenção | HTML/CSS/Tailwind/SVG/JSX | NextMD | avaliação |
|---|---|---|---|
| distribuição | CSS `space-between`; Tailwind `justify-between` | `justify=between` | segue Tailwind; *aceitar `space-*` como alias normalizado é uma opção de baixo risco* |
| cor de fundo/linha | CSS `background`; SVG `fill/stroke/stroke-width` | `bg`; `fill/stroke/strokeWidth` | Drawing segue SVG (bem, exceto `camelCase`); o *par* de domínios não conversa |
| lista de pontos | SVG `points="x,y x,y"` e `d="M…"` ambos string | `path` string, `polygon` lista | **inconsistente com SVG e consigo** |
| conteúdo | JSX `<B>texto</B>` na mesma linha | texto nunca na linha de `{ }` | JSX/MDX permitem; é uma escolha de gramática a reavaliar |
| props-objeto | JSX `style={{…}}` | props planas | ok |
| interpolação | JSX `{x}`, templates `${x}` | `{{ x }}` só em Markdown; `+` em argumentos | **a regra mais afastada de todas as convenções** (e silenciosa) |
| componentes locais | JSX `<Nome/>` | `@Nome(...)` | alinhado; `@use` para módulo colide com expectativa de “usar” |
OpenUI Lang, A2UI Express e MDX **não foram consultados**; nada é afirmado sobre eles. Decisões a aproveitar: nomes e valores de Tailwind (já há transferência positiva); `fill/stroke` de SVG. Decisões incompatíveis com o objetivo: aceitar CSS arbitrário (segurança e previsibilidade).

## 9. Questionamento das decisões fundamentais

* **Dois dialetos no mesmo idioma** (caixa × forma, `@text` × `@text`, `variant` × `variant`) é a decisão que mais custa; não é “muitos componentes”, é **vocabulário não uniforme**. Medido: 17 causas distintas em 28 reprovações, 9 delas ligadas a este eixo.
* **154 componentes / 197 nomes de propriedade próprios (92 de uso único):** não há evidência nesta fase de que o *número* de componentes cause falha; o número de **convenções divergentes** causa. Reduzir componentes sem unificar vocabulário não ajudaria (B01/B07 com muitos componentes acertam 100%).
* **Sistema de tipos/valores:** a mesma palavra (`none`) é válida num lugar e erro em outro; enums hifenizados exigem aspas — contradiz a regra “palavras soltas são enums”.
* **Validação por aviso vs erro:** `unknown-prop` é aviso, mas **perde a intenção do autor** (render com valor padrão). Sem alterar a gramática, a semântica “aviso” é discutível para propriedades com efeito visível — decisão da próxima fase.
* **Não** se propõe remover capacidades; todas as propostas abaixo preservam o conjunto de capacidades (aliases/normalização/diagnóstico/documentação).

## 10. Propostas de correção (nenhuma implementada)

Impacto qualitativo e confiança = força da evidência; **sem percentuais prometidos**. “Sem gramática” = não altera o parser.

| # | proposta | problema / células (2.7.3) | evidência | tipo | quebra? | impacto na previsibilidade | tokens | segurança | complexidade | validação |
|---|---|---|---|---|---|---|---|---|---|---|
| P1 | **Corrigir `host.catalog()`**: listar `fill/stroke/strokeWidth/opacity/rotate` nas assinaturas de Drawing; remover “Any component also takes bg= border= w= h=” (restringir às não-Drawing); incluir valores de enum (`justify`, `items`, `align`) | T01, T02, T06, T07 (≈14 células) | A (código `catalog.ts:5,44`; coverage) | tooling | não | alta | + ~100–200 tokens | nenhuma | baixa | rerun dos 13 desafios M01/M02/M03 (§13) |
| P2 | **Corrigir exemplos inválidos** (`@badge { @glyph("check") Ok }` em `llms.txt`/`guide.txt`/`complete`) e **validar também snippets em prosa/backticks** no teste `ai-reference` | T04 (≈4–6) | A | tooling/doc | não | alta | ~0 | nenhuma | baixa | teste que compile todo `` `@…` `` do texto |
| P3 | **Diagnosticar `{{ }}` dentro de argumento string** (`literal-interpolation`, com dica `"x " + v`) — **ou** suportar interpolação em strings | A6 (B06 5/5; falso positivo) | A | validador (sem gramática) / semântica | só se suportar | alta | ~0 | nenhuma (interp. já existe em Markdown) | baixa (diag) / média (suporte) | desafio M06 |
| P4 | **Aceitar `points` como string SVG** em `@polygon` (paridade com `@path d`) | T03 (6) | A | tolerância tipada, determinística | não | alta | ~0 | parse limitado já existente em `path` | baixa | M11 |
| P5 | **Drawing × caixa**: (a) manter e melhorar dica **ou** (b) aliases **fechados e documentados** `bg→fill`, `border→stroke`, `bw→strokeWidth` (+ `color` em texto) **ou** (c) unificar nomes nos dois lados | T01, T02, T12, T14 (≈14) | A | (a) tooling (b) semântica (c) breaking | só (c) | (b),(c) altas; (a) média | ~0 | nenhuma | baixa/média/alta | rodada comparativa a vs b (§13) |
| P6 | **`@canvas`: aceitar `w/h`** (e `w="full"` como no-op documentado) | T02 (4) | A | alias | não | média | ~0 | nenhuma | baixa | M02 |
| P7 | **Unificar `@text`**: o `@text` de canvas aceita `fg/weight`; o de fluxo aceita `color/bold` como alias, ou renomear o de canvas (`@label`/`@caption`) | T12 (2) + risco latente | A | alias/breaking | opcional | alta | ~0 | nenhuma | média | M13 |
| P8 | **Texto em `{ … }` de linha única**: (a) manter e reduzir a cascata para 1 erro com dica **ou** (b) permitir conteúdo Markdown inline em blocos de **uma linha com um só texto** | T04, T05 (6) | A | (a) validador (b) gramática | (b) risco de ambiguidade com blocos compactos | alta | ~0 | nenhuma | (a) baixa (b) alta | M12; testes de fuzz/gramática |
| P9 | **Enums**: normalizar `space-between/space-around/space-evenly` → `between/around/evenly` e aceitar hifenizados sem aspas em posição de enum; ou aceitar sempre aspas e documentar | T06 (2) + sonda | A | normalização | não | média | ~0 | nenhuma | média (lexer) | M03 |
| P10 | **Inferir `binding`** quando um parâmetro é usado em `bind=` no corpo (remove a regra `: binding`) | T09 (4) | A/B | semântica | não | alta | −~20 | revisar | média | M05 |
| P11 | **`@shell`**: aceitar filhos livres (envolver em `main`) ou transformar o aviso em erro útil com a forma correta | T08 (5) | A (renderiza hoje) | validador/semântica | possível | média | ~0 | nenhuma | média | |
| P12 | **Unificar `variant`** de button/badge; **`rotation`/`rotate`**; **`align`/`items`** na `@row` | variantes, T17 | A | breaking leve (deprecar) | sim | média | ~0 | nenhuma | média | |
| P13 | **Benchmark**: métricas separadas; leitura de estilo pela árvore (`sx`); passada em navegador para estado oculto; conjunto **separado** de validação (não visto ao escrever documentação); ≥ 2 modelos; registrar temperatura real; persistência por chamada | A1–A13 | A | tooling | não | — | — | — | **já implementado em parte** (`lab/*`) | testes `ai-lab` |
| P14 | **Manter o Core** como base (3,2 mil tokens) mas **diagnosticar a regressão** B02/B03/B04 (preservar documentos brutos) antes de decidir o formato final | §2.2 | A | pesquisa | não | — | — | — | baixa | rodada §13-E1 |

**Ordem recomendada** (impacto × confiança × custo): **P1 + P2 + P3 + P13** (tooling, sem gramática, evidência A, 100% reversível) → **P4 + P6** (tolerâncias determinísticas) → **P5 (comparar a vs b com experimento)** → **P10** → **P7 / P8 / P9 / P12** (decisão de design, exigem aprovação e podem ser *breaking*) → **P11**.

### 10.1 Problemas resolvíveis sem alterar a gramática
P1, P2, P3 (diagnóstico), P4, P5(a)(b), P6, P7 (alias), P9 (normalização), P10, P13, P14 — **11 de 14**. Justificam *breaking change* apenas: P5(c), P7 (renomear), P8(b) (se aprovado), P12. Nenhuma foi decidida: dependem de §13.

## 11. Estado das hipóteses

| hipótese | estado | evidência |
|---|---|---|
| H1 O catálogo/guia de 2.7.3 induzia `bg/border/w/h` em Drawing | **confirmada (A)** | `catalog.ts`; B08 0/5 |
| H2 Há exemplo inválido na referência | **confirmada (A)** | sonda `badge-glyph-text-block-doc` |
| H3 O benchmark classifica errado documentos válidos (estado oculto) | **confirmada** (5 células) | A |
| H4 O benchmark aprova documentos errados (interpolação literal) | **confirmada** (≥1+4 casos) | A (heurística de regex) |
| H5 Falha de extração da resposta | **rejeitada (A)** | 0 resíduos |
| H6 “Mais documentação resolve” | **não sustentada** (ruído), possivelmente **rejeitada** para a completa | dados parciais |
| H7 O modelo inventa propriedades arbitrárias | **rejeitada para estes 28 casos** | cada propriedade existe noutro ponto da linguagem/CSS/SVG |
| H8 Corrigir documentação+diagnóstico levará a ≥85% na 1ª tentativa | **não verificada** | exige modelo |
| H9 O Core regrediu B02/B03/B04 por perda de contexto básico | **não verificada** | documentos brutos perdidos |
| H10 Aliases fechados (P5b) melhoram sem reduzir previsibilidade | **não verificada** | exige experimento |
| H11 A taxa de acerto para outros modelos é similar | **não verificada** | 1 modelo |
| H12 `unknown-prop` com efeito visível deve ser erro | **não verificada** (decisão de design) | |

## 12. Recomendações para a próxima fase (priorizadas)

1. **Corrigir a fonte de verdade da documentação** (P1, P2) e **preservar a verificação de prosa**; tornar o catálogo gerado impossível de dizer algo que o registro nega.
2. **Fechar os falsos positivos** (P3) antes de qualquer nova medição.
3. **Adotar o `lab/runner` + `lab/grade`** como harness oficial; incluir passada em navegador para estado oculto/estilo; separar conjunto de validação.
4. **Resolver as inconsistências cruzadas** (P4, P6, P7, P5) por *experimento comparativo*, não por decisão de gosto.
5. **Só então** decidir breaking changes (P8b, P12, P5c).
6. **Meta de medição:** mudar de “taxa agregada limpa” para a **taxa por conceito** (13 desafios) + 10 cenários completos com ≥ 2 modelos e n suficiente para IC útil (n≥100/célula agregada, ou comparar por desafio com Fisher).

## 13. Plano experimental pré-registrado (precisa de autorização; **nada foi executado**)

**E0 — Linha de base conceitual (menor custo).** Hipótese: a taxa de 1ª tentativa por conceito está abaixo de 85% justamente nos conceitos T01–T06/T10. 13 desafios × 3 amostras × 1 configuração (Core atual) = **39 chamadas**, sem reparo. Modelo: o mesmo `sonnet` via CLI para comparabilidade (limitação: temperatura não controlável). Entrada ≈ 3,2 mil (Core) + ≈ 12 mil (fixo do CLI) ≈ 16 mil tokens/chamada; saída ≈ 100–600 → ≈ 0,6 M tokens de entrada, ≈ 15 mil de saída *(estimativa por mediana medida em 2.7.4, não por contagem oficial)*. Para referência de escala: a campanha anterior (≈ 325 chamadas, saída por chamada maior) chegou a 99% do uso disponível, logo E0 ≈ 12% do número de chamadas — **proporção aproximada, não consumo medido**. *Critério de sucesso:* obter um número por desafio com a distribuição das causas. *Interrupção:* parar em 30 chamadas se o uso disponível passar de 60% do que o usuário indicar, ou ao primeiro erro de provedor repetido 3×. *Benefício:* ordena P1–P10 por frequência real sem rodar 10 cenários.

**E1 — Efeito da documentação corrigida (uma variável por vez).** Hipótese H8 restrita: corrigir só o texto do catálogo/Core (P1+P2, **sem** mudar linguagem) aumenta a 1ª tentativa limpa em M01, M02, M03, M12. Condições: A=Core atual, B=Core + 4 linhas corrigidas (Drawing vocabulary, `justify` values, `{ }` rule, interpolation rule), C=B + exemplo extra por conceito, D=assinaturas do schema para os componentes envolvidos. 4 desafios × 4 condições × 5 amostras = **80 chamadas**. *Sucesso (pré-registrado):* B melhora ≥ 25 pp absolutos sobre A em ≥ 3 dos 4 desafios **e** nenhum desafio piora > 10 pp; senão a documentação não é a alavanca. *Interrupção:* 40 chamadas sem diferença entre A e B ⇒ parar. *Benefício:* decide se P1/P2 bastam sem mexer na linguagem.

**E2 — Aliases fechados (P5b) vs documentação (P5a).** Só após E1; protótipo em ramo isolado; 6 desafios (M01, M02, M11, M13 + 2) × 2 condições × 5 = 60 chamadas.

**E3 — Regressão B02/B03/B04 do Core.** 3 cenários × 2 configurações (antiga vs Core) × 5 = **30 chamadas, com `lab/runner` (documentos brutos preservados)**, para explicar H9.

**E4 — Segundo modelo** (se autorizado e disponível): E0 repetido.

Total sugerido para a decisão: **E0 (39) → E1 (80) → E3 (30) = 149 chamadas**, em etapas com ponto de parada. Reexecução e retomada são seguras (persistência por chamada). Comando previsto, só após autorização escrita: `npx tsx benchmarks/ai-harness/lab/cli.ts --run --authorized="<frase do responsável>" …` (sem `--authorized` o CLI **recusa**).

## 14. O que não foi feito / limites
* Nenhuma chamada de modelo; nenhuma conclusão sobre outros modelos.
* Documentos brutos das rodadas 2.7.4 **perdidos** (resultados só de logs); portanto **a taxonomia cobre apenas 2.7.3 (n=50)**; o comportamento das configurações Core/módulos/design system **não** foi analisado por causa.
* Equivalência funcional e qualidade visual: **não medidas** (`null`).
* Auditoria componente a componente dos 154: **não feita**; a matriz é construída do registro + falhas + sondas (limite inferior).
* A regex de interpolação literal é heurística (4/42, 1/22).
* A atribuição por classe é uma avaliação com evidência A/B; não é decomposição causal.
* Concorrentes: conhecimento prévio, não reverificado.
* B06 (“Page”) e o modal de B10: ainda são lacunas do harness; não foram alterados para não mexer na linguagem nem “ajudar” artificialmente a aprovação.

## 15. Estado do Git e artefatos
Branch `phase-2.7.4.1-root-cause-investigation`. Alterações: **somente** `benchmarks/ai-harness/{lab,investigate}/**`, `tests/ai-lab.test.ts`, `docs/phase-2.7.4.1/**`, este relatório. **Nenhum** arquivo de linguagem, parser, validador, runtime, componentes, registro ou documentação de IA foi alterado. Testes novos: `tests/ai-lab.test.ts` (21). ZIP de evidências: `nextmd-fase-2.7.4.1.zip` (ignorado pelo git, só para repasse). Sem push/merge/deploy.

**Aguardando autorização** para: (a) rodadas pagas E0–E3; (b) iniciar a fase de correções (P1–P14).
