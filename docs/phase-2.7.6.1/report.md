# Fase 2.7.6.1 — Investigação das falhas de primeira tentativa na geração por IA

Branch `phase-2.7.6.1-investigation`. **Fase de investigação:** nenhum código de produção, documentação existente, sintaxe, catálogo, fixture ou resultado histórico foi alterado; **nenhuma chamada a modelo** (nem paga, nem via CLI); nenhum benchmark novo. Só foram criados arquivos em `docs/phase-2.7.6.1/` (scripts de análise e dados gerados). Nada foi implementado.

**Convenção de evidência** (a mesma da 2.7.4.1): **[A]** reproduzido por script desta fase, determinístico, sobre dados armazenados ou sobre o runtime atual · **[B]** leitura de código/texto (grep) · **[C]** inferência ou **hipótese — não comprovada**. Fatos e hipóteses estão separados em cada seção e resumidos no §9.

## 0. Resumo executivo

1. **Não existe hoje uma medida atual da taxa de acerto em documentos realistas.** [A] Os únicos dados com documentos completos (B01–B10, mediana de **44** chamadas de componente por documento) são de 2.7.3 (22/50 = 44%, IC95% 31–58) e de 2.7.4 (57–63%, só métricas). Todas as rodadas posteriores (2.7.4.2 e 2.7.5) usam tarefas pequenas (mediana **4** chamadas, máximo 12) e dão 86% (88/102) gravado e 93% (95/102) reprocessado hoje — **os dois números não são comparáveis**, e nenhuma melhoria de 2.7.5/2.7.5.1/2.7.5.1.1 foi medida nos cenários que mais falhavam.
2. **O reprocessamento determinístico dos 50 documentos de 2.7.3 com a toolchain atual dá 21/50 limpos (42%), não mais.** [A] Nenhum dos 28 documentos que falhavam passou a ser aceito: as fases 2.7.5–2.7.5.1.1 mudaram o que o *validador/diagnóstico* diz, não o que a IA escreve; só reclassificam. O reparo mecânico atual (`fix --safe`) aplicou correção em 2/29 e deixou **0/29** limpos.
3. **Onde há dados pareados, as falhas residuais são ausência de regra no prompt, não incapacidade do modelo.** [A/B] Na rodada 2.7.5 (mesmo modelo, mesmas tarefas) as **4/4** falhas do braço A ocorreram com o prompt **sem** a regra necessária (direção dos breakpoints; funções de busca em texto), e o braço B (com as regras) não falhou em nenhuma. Há confusão com o tamanho da referência (×3,3) — por isso a conclusão é “consistente com”, não “provado”.
4. **A superfície de IA que o produto entrega a integradores ainda ensina o erro mais frequente.** [A/B] `host.catalog('full')` (e `docs/ai/llms.txt`, que o `README.md` raiz ainda indica como “AI reference”) afirma “*Any component also takes bg= border= w= h=*” e **não lista `fill/stroke/strokeWidth/opacity`** nas assinaturas de `@circle/@rect/@polygon…`. A mesma mensagem foi apontada na 2.7.4.1 (P1) e **continua no código** (`packages/host/src/catalog.ts:30`). T01 (vocabulário de caixa em forma) é a categoria nº 1 (9 de 28 células reprovadas em 2.7.3).
5. **A documentação “v2” (a que o kit de autoria empacota) ainda contém exemplos em prosa que o parser rejeita** [A]: `@badge { @glyph("check") Ok }` e `@button(click=save) { @glyph("save") Save }` (`modules/components.txt`, `complete.txt`) — exatamente o padrão T04 (texto após `{` na mesma linha), que a própria `core.txt` declara erro. Os testes só compilam blocos cercados; prosa em crase não é verificada.
6. **Cada fase de correção introduziu pelo menos uma regressão de qualidade do diagnóstico/documentação**, todas pequenas e verificáveis (§6.3): `@canvas(..., w="full")` virou `duplicate-prop` + `type-mismatch "width"` (antes `unknown-prop` com dica); `@text(bold=true)` sugere `Did you mean "bl"?` (borda esquerda); o prompt A-current ensina `{{ }}` em argumento string e, no mesmo texto, diz que isso não funciona.
7. **Erros atribuíveis ao modelo, depois de descontar linguagem/documentação/benchmark: muito poucos.** [A/B] 1 em 28 (B06#1, filtro `"All"` esvazia a lista) é erro funcional sem causa externa identificada; sete células (T09 `: binding` ×4, T08 filhos restritos ×5, com sobreposição) falharam **com a regra presente no prompt** — nesses casos não é possível separar “regra pouco saliente” de “erro do modelo” (hipótese, §4 RC6).

## 1. Fontes, método e limites

| fonte | n | tem documento? | usada para |
|---|---:|---|---|
| `results/run-1796474812829.json` (2.7.3, `llms.txt`) | 50 | sim (1ª e reparo) | taxonomia, reprocessamento, estatística |
| `results/274-partial-from-logs.json` (2.7.4, 5 configurações) | 46–47 cada | **não** (só métricas) | taxa de 1ª tentativa por cenário; não reprocessável |
| `results/dual/dual-s1,s2,s3` (2.7.4.2) | 36+18+12 | sim (prompt completo + doc + nota) | reprocessamento (`gradeProfile` atual) |
| `results/suite275/s275-1` (2.7.5 Estágio 1) | 36 | sim | reprocessamento |
| `results/suite275/s275-3` (2.7.5 Estágio 3) | 36 | sim — mas é **reparo** de documentos plantados | **excluído** (não é geração de 1ª tentativa) |
| `docs/phase-2.7.4.1/data/{taxonomy,raw-diagnostics,probes}.json` | — | — | baseline anterior (não regerado) |
| lab: `CHALLENGES` M01–M13, `SCENARIOS`, `SUITE` (traps) | 32 armadilhas | — | “ainda reproduz?” |

Método: scripts novos e **somente leitura** em `docs/phase-2.7.6.1/` (§10) rodam os documentos armazenados no runtime/validador/grader **atuais** (`replay.mts`, `analysis.mts`, `traps.mts`, `probes-now.mts`, `doc-vs-runtime.mts`, `inline-snippets.mts`, `doc-coverage-now.py`). “Reproduzir” significa: *o mesmo texto de entrada, avaliado hoje*. Isso **não** estima o que um modelo geraria hoje com os mesmos prompts.

Limites: (i) um único modelo (Sonnet via CLI) em todas as rodadas; (ii) 2.7.4 sem documentos; (iii) nenhuma rodada com o runtime atual nos cenários B01–B10; (iv) o benchmark conta aviso como falha e renderiza estaticamente (A3/A4/A5 da 2.7.4.1); (v) os cenários foram redesenhados entre 2.7.4 e 2.7.4.2 (briefs que não nomeiam propriedades).

## 2. Taxas de primeira tentativa em todas as rodadas (e por que não se comparam)

| rodada / configuração | 1ª tentativa limpa | IC95% (Wilson) | documentos |
|---|---:|---|---|
| 2.7.3 `llms.txt` — gravado | 22/50 (44%) | 31–58 | B01–B10, mediana 44 chamadas |
| 2.7.3 — **reprocessado hoje** | **21/50 (42%)** | 29–56 | idem; 1 a menos (B06#0 passou a ter `interpolation-in-string`) |
| 2.7.4 `llms.txt` / core / core+módulos / completa / core+DS | 26/46 · 28/46 · 27/46 · 29/47 · 29/46 (57–63%) | 42–75 | só métricas |
| 2.7.4.2 s1 (A atual, B humana) | 17/18 · 17/18 (94%) | 74–99 | S1–S6, mediana 4 chamadas |
| 2.7.4.2 s2 (A/B/C, H1–H3) — gravado → hoje | 4/6 → **6/6** em cada braço | 30–90 → 61–100 | idem |
| 2.7.4.2 s3 (Q-quoted) | 11/12 (92%) | 65–99 | idem |
| 2.7.5 s1: A baseline · B só-docs · C 2.7.5 — gravado | 8/12 · 12/12 · 11/12 | 39–86 · 76–100 · 65–99 | R1–R6 |
| 2.7.5 s1 — **hoje** | 8/12 · 12/12 · **12/12** | — | C passa a 12/12 pela correção de `@list/@for` |

**Fatos [A]:**
* **Tamanho do documento:** mediana de chamadas de componente — 2.7.3: 44; todas as rodadas posteriores somadas: 4 (máx. 12). A queda de “44–63%” para “92–100%” coincide com uma troca de tarefa, não só de linguagem.
* **Complexidade × falha (2.7.3):** documentos que falham têm mediana 49 chamadas / 90 linhas; os limpos, 41 / 62. Por cenário (limpos de 5): B01 5 · B02 3 · B03 4 · B04 3 · B05 1 · **B06 0 · B08 0 · B09 0 · B10 0** · B07 5. Correlação de Spearman (chamadas × falha) ρ = 0,33 — fraca; o que separa os cenários é o **domínio** (Drawing, shell/layout, design system), não só o tamanho.
* **Falha ≠ “não funciona”:** dos 29 documentos reprovados hoje, 15 têm erro, **12 só têm aviso** (`invalid-child`, `unknown-prop`, `bad-prop`, `bad-token`, `interpolation-in-string`) e 2 só falta texto (B02, texto que só aparece após interação — falha do benchmark). Taxa “sem erro” hoje: **35/50 (70%)** contra “limpo” 42%. A taxa “baixa” depende fortemente da definição estrita (aviso = falha).

**Hipótese [C]:** a taxa de 44–63% em B01–B10 provavelmente ainda se aplica hoje a documentos desse tamanho (nada na toolchain mudou o que o modelo escreve, §6). Só uma nova rodada pode confirmar — **não executada** (restrição).

## 3. Categorias de erro, frequência e exemplos reais

Base: as 28 gerações de 2.7.3 reprovadas na 1ª tentativa (única rodada de realismo com documentos), com a taxonomia T01–T17 da 2.7.4.1 (recontada de `taxonomy.json`; uma célula pode ter várias causas) + as 14 reprovações gravadas de 2.7.4.2/2.7.5 (reprocessadas, §3.2). “Hoje” = diagnóstico do documento real no runtime atual [A].

### 3.1 Rodada B01–B10 (2.7.3)

| id | categoria | células | exemplo real (documento gerado) | hoje [A] |
|---|---|---:|---|---|
| T01 | forma de desenho com vocabulário de caixa | 9 | `@circle(470, 150, 50, bg="#fde68a", opacity=0.25)` | `unknown-prop` (aviso) com dica “use fill”; **não aceito** |
| T03 | `@polygon("x,y x,y …")` string SVG | 6 | `@polygon("250,140 232,165 …")` | `bad-prop` (aviso), **sem dica**; `@path` aceita string, `@polygon` não |
| T13 | texto exigido só após interação | 5 | “Incorrect email or password” (B02), “Save/Cancel” (B10) | falha do **benchmark**, não da IA |
| T08 | filho não permitido | 5 | `@shell { @row … }` | `invalid-child` (aviso), **sem dica**; renderiza |
| T04 | texto em `{ }` de uma linha | 4 | `@accordion("Can I cancel?") { Yes, … }` | `unexpected-text` + `unclosed-block` (erro, com dica) |
| T09 | `bind=` em parâmetro não `: binding` | 4 | `@component P(email) … bind=email` | `bind-not-state` (erro), **sem dica** |
| T02 | `@canvas(w=, h=)` / `w="full"` | 4 | `@canvas(width=640, height=400, w="full")` | **mudou**: `duplicate-prop` + `type-mismatch "width"`; antes `unknown-prop` com dica (§6.3) |
| T11 | pilha de fontes CSS | 3 | `font: "Georgia, serif"` | `bad-style-value`, **sem dica** |
| T06 | `justify=space-between` | 2 | `@row(justify=space-between)` | 3× `undefined-variable` (erro); 2 com dica do hífen, 1 sem |
| T05 | `@style(x) { bg: "#fff" }` | 2 | idem | `unexpected-text` + `unclosed-block` (com dica) |
| T10 | `@use Nome(...)` local | 2 | `@use StatCard("Revenue", …)` | `bad-use` (erro) |
| T12 | `@text(bold=, color=)` em fluxo | 2 | `@text("hi", bold=true)` | `unknown-prop` com **dica errada** (“Did you mean "bl"?”); `color=` agora **aceito** (alias de `fg`) |
| T07/T14/T15/T16/T17 | `flex=1`; `stroke=2`; `@node shape=rounded`; filtro `"All"`; `rotation` | 1 cada | — | T16 é erro funcional do modelo; os demais continuam rejeitados |

Cobertura de dicas (diagnósticos dos documentos reprovados, hoje): **199/320 (62%)** com dica; sem nenhuma dica: `invalid-child` 22, `bad-prop` 40, `bad-style-value` 14, `bind-not-state` 6, `bad-token` 6, `decl-not-top-level` 4, `render-error` 12 [A].

Reparabilidade (rodada 2.7.3, 1 reparo): T01 3/9 reparadas até limpas, T02 1/4, T03 4/6, T06 0/2, T10 0/2 [taxonomy.json]. As categorias que **mais** falham na 1ª tentativa também **menos** se corrigem sozinhas.

Causas por célula reprovada (exceto benchmark): 12 células têm **1** causa, 7 têm 2, 6 têm 3, 1 tem 4 [A] — cauda longa de 17 causas, sem causa dominante (§4 RC3).

### 3.2 Rodadas 2.7.4.2 e 2.7.5 (102 documentos reprocessados)

| falha | células (gravado) | hoje | causa |
|---|---:|---|---|
| escada mobile-first `cols=1, md.cols=2, lg.cols=4` (S6, R1) | S6 ×3 (A, B, Q) + R1 ×1 (A) = **4** | ainda falha; agora com aviso `breakpoint-mobile-first` | nenhum dos 4 prompts tem a regra (§4 RC2) |
| `contains()/lower()` inexistentes (R2 A ×2, R4 A ×1) | **3** | ainda falha; erro `unknown-function` / `unknown-method` com sugestão | o prompt A só lista `len() sum() format.currency()` |
| `email.includes`/`toLowerCase` (H3, 6 células) | 6 | **resolvido** (2.7.5: allowlist de métodos) | recurso ausente da linguagem |
| `@list { @for … { @listitem } }` vazio (R2 C#1) | 1 | **resolvido** (2.7.5, bug de runtime) | defeito de produto |

Total: gravado 88/102 → hoje 95/102 limpos (14 reprovadas → 7); as 7 restantes são as de cima (sem regra no prompt).

## 4. Causas-raiz e evidências

Cada causa traz a origem na tipologia pedida. “Fato” ≠ “hipótese”.

**RC1 — Catálogo entregue a integradores ensina vocabulário errado [catálogo + documentação]**
* Fato [A]: `host.catalog('full')` imprime `@circle(cx?, cy?, r?, cap=, join=, miterLimit=, shadow=, clip=, mask=, maskOpacity=, click=)` — **sem `fill`, `stroke`, `strokeWidth`, `opacity`** — e a linha “Any component also takes … bg= border= w= h= …”. Verificação direta: `@circle(…, bg=…)` → `unknown-prop` (C1), `@rect(…, border=…)` → `unknown-prop` (C2). O texto é idêntico em `docs/ai/llms.txt:8` e `catalog.generated.txt:6` (gerados na 2.7.1).
* Fato [B]: `README.md:294` ainda aponta `docs/ai/llms.txt` como “AI reference”; o kit de autoria (`scripts/build-authoring-kit.ts`) empacota `v2/core.txt` — **três superfícies de IA coexistem** com conteúdo diferente (catálogo vivo, `llms.txt` 2.7.1, `v2/*`).
* Fato [A]: a heurística de cobertura (`doc-coverage-now.py`) mostra “shapes usam fill/stroke (não bg/border)” presente em `core.txt` e `complete.txt` e **ausente** no catálogo e em `llms.txt`.
* Efeito: T01 + T02 + T12 envolvem **12 das 28** células distintas (vocabulário de caixa/forma). Origem: **catálogo**. A causa foi diagnosticada na 2.7.4.1 (P1) e não foi corrigida.

**RC2 — Regras necessárias ausentes do prompt [documentação insuficiente]**
* Fato [A]: nas 4 referências da 2.7.4.2 (A, B, C, Q) a única menção a responsividade é “responsive prefixes `md.` `sm.`” — sem direção (max-width) nem ordem. As 4 falhas mobile-first (§3.2) ocorreram nesses prompts; nos prompts B/C da 2.7.5, que dizem “`lg.` (≤1280) `md.` (≤1024) `sm.` (≤640) override… never `cols=1, md.cols…`”, **0/4** documentos de R1 erraram (2 por braço), contra 1/2 no braço A. Contra-indício: S6 acertou 5/8 *sem* a regra — a falha é frequente, não universal. Amostra minúscula.
* Fato [A]: o prompt A da 2.7.5 não contém `includes`, `startsWith`, `toLowerCase` nem `str.*`; o modelo escreveu `email.contains("@")` e `contains(lower(n), lower(q))`. O prompt B os contém (`R2`, `R4`: 0 falhas).
* Fato [A]: o catálogo vivo não menciona a regra de breakpoints, nem a lista de métodos, nem os valores de `justify`/`flex`, nem “fonte = nome de família” (T07, T11, T12 `-` em todas as colunas de `doc-coverage-now.json`).
* Hipótese [C]: nomear a regra reduz a falha — consistente com 4/4 (braço A) e 0/4 (R1 com a regra), **confundido** pelo tamanho da referência (×3,3) e por 12 amostras/arm; não houve experimento que isole a regra.

**RC3 — Dois dialetos no mesmo idioma + divergência de convenções externas [nomenclatura/sintaxe]**
* Fato [A/B]: 154 componentes, 82 propriedades universais, 1.246 declarações próprias com 197 nomes distintos; 173 pares “própria × universal com o mesmo nome” (`shadowPairs`); `@text` existe com dois vocabulários (fluxo: `fg/weight`; canvas: `color/size/bold`) e aparece **duas vezes** nas assinaturas; formas usam `fill/stroke/strokeWidth` (camelCase) enquanto o resto usa `bg/border/bw`.
* Fato [A]: nenhuma das 28 falhas é “propriedade inventada do nada”; todas vêm de outro ponto da própria linguagem ou de CSS/SVG/Tailwind/JSX (T01, T03, T06, T11) — mesma conclusão da 2.7.4.1, reconfirmada com o reprocessamento.
* Fato [A]: de 71 sondas de “conhecimento prévio”, **23 observadas + 18 hipotéticas** são aceitas hoje, 17 dão erro, 13 aviso; 9 sondas mudaram desde 2.7.4.1 (§6.1).
* Hipótese [C]: a causa “cauda longa” (17 causas distintas, 12 células com 1 causa só) sugere que **nenhuma correção isolada move a taxa**: o ganho esperado vem de reduzir a quantidade de convenções que divergem (ou de documentá-las todas), não de uma regra.

**RC4 — Documentação em prosa contradiz o parser [documentação]**
* Fato [A]: 223 trechos em crase balanceados nas referências; excluindo reticências/negativos intencionais, **permanecem exemplos válidos-na-prosa que o parser rejeita**: `@badge { @glyph("check") Ok }`, `@button(click=save) { @glyph("save") Save }` (em `llms.txt`, `guide.txt`, `v2/modules/components.txt`, `v2/complete.txt`), `@fill(row, as=d) { {{ d.item }} }` (módulo `composition`), `@style(panel) { bg: "#fff" ⏎ rounded: 12 }` (módulo `themes`, notação `⏎` ambígua). Os dois primeiros são exatamente T04, e `core.txt` diz que é erro. `tests/ai-reference.test.ts` só compila blocos cercados.
* Fato [A]: o prompt A-current da 2.7.4.2 contém, na mesma página, a regra “`{{ expr }}` interpola SÓ em linhas Markdown” **e** o exemplo `@badge("{{ label }} x{{ n }}", …)` dentro de `@component Tag` — hoje esse bloco gera `interpolation-in-string`. O prompt também afirma “`w=`/`h=` are NOT accepted there” (`@canvas/@rect`), o que **já não é verdade** desde a 2.7.5.1.1.
* Fato [A]: a referência antiga (`llms.txt`: “`{{expr}}` interpolates”, “bare words are strings”) é a que a 2.7.3 usou; 6/50 documentos escreveram `{{ }}` em argumento string; nas rodadas posteriores, 0/102 (inclusive com o exemplo contraditório no prompt A).

**RC5 — O diagnóstico melhora o reparo, não a primeira tentativa [instruções de geração / ferramenta]**
* Fato [A]: todos os 32 trapes do laboratório ainda **falham** hoje; 22 são ruidosos (diagnóstico) e **10 silenciosos** (omissão de requisito: `responsive columns missing`, `case-sensitive match`, `never enabled`, `no styling`, `accent used as text colour`…); `fix --safe` repara **0/32**.
* Fato [A]: nos 29 documentos reprovados, `fix --safe` fez 2 edições e deixou 0 limpos.
* Fato [B]: a 1ª tentativa não vê diagnóstico algum (o `prompt` é a referência + tarefa; só o reparo recebe “Problems found”). Portanto melhorar mensagens de erro **não pode** mudar a taxa de 1ª tentativa, apenas a de reparo — e a 2.7.5 mediu que esse efeito é inconclusivo (C−B = −1 documento).

**RC6 — Erros que sobram com a regra presente [complexidade da linguagem / modelo — indecidível com os dados]**
* Fato [A/B]: T08 (`@row` em `@shell`, 5 células) e T09 (`: binding`, 4 células) falharam **com a regra no prompt** (catálogo e `llms.txt` marcam `YES` para T08/T09 em `doc-coverage-now.json`). T16 (B06#1, `list.where(.., "All")`) é erro funcional sem causa externa.
* Hipótese [C]: parte é saliência da regra (uma linha em 16 mil caracteres), parte é complexidade (31 componentes com filhos restritos, uma regra por componente), parte é erro do modelo. Os dados **não separam** essas três; qualquer atribuição ao modelo aqui seria especulação.

**RC7 — O instrumento de medida distorce nos dois sentidos [benchmark]**
* Fato [A] (de 2.7.4.1, reconferido): critério único “limpo” = 0 erros **e** 0 avisos **e** texto presente; B02/B10 contêm texto só visível após interação (2 documentos hoje); a reprovação por aviso (`unknown-prop`/`invalid-child`) conta como falha mesmo quando o resto renderiza; **falsos positivos** de “limpo” já existiram (B06#0 estava “limpo” em 2.7.3 e hoje não: o validador passou a avisar `{{ }}` em string). O Core da 2.7.4 foi escrito a partir das falhas dos mesmos 10 cenários (sem holdout), então a melhora B05/B06/B08 não generaliza.

## 5. Origem × categoria (resumo)

| origem | categorias | peso (células de 28 / 102) | confiança |
|---|---|---|---|
| Catálogo/superfícies de IA | T01 (9), T02 (4), T12 (2) | **12/28** células distintas | alta [A] |
| Documentação ausente | S6/R1 mobile-first (4/102), `contains/lower` (3/102), T06, T07, T10, T11, T14, T15, T17 | 10/28 + 7/102 | alta [A] (parcial: T06/T10 têm regra no `core.txt`; não havia em `llms.txt`) |
| Documentação em prosa errada | T04 (4), T05 (2) | 6/28 | alta [A] (exemplos ainda no texto) |
| Nomenclatura/sintaxe divergente | T01, T03, T06, T11, T12 | transversal | alta [A] (sondas) |
| Complexidade da linguagem | T08 (5), T09 (4) | 7/28 distintas | **média/hipótese** |
| Benchmark | T13 (5, 2 hoje) | 5/28 | alta [A] |
| Modelo | T16 (1) | **1/28** | alta [A] como “sem causa externa”; resto indecidível |

## 6. O que as fases 2.7.5 / 2.7.5.1 / 2.7.5.1.1 já resolveram (reprodução determinística)

### 6.1 Resolvido de fato [A]

| item | evidência |
|---|---|
| `email.includes(...)`, `toLowerCase`, etc. (H3 ×6) | 4/6 → 6/6 em cada braço de 2.7.4.2 s2 |
| `@list { @for { @listitem } }` vazio (R2 C#1) | 11/12 → 12/12 (2.7.5 C) |
| aliases de estilo mortos (`padding`, `background`, `color` em `@text`, `w/h` em `@canvas/@rect`) | 5 diagnósticos `unknown-prop` desapareceram nos 50 documentos; 5 das 71 sondas passaram de aviso/erro para aceitas (`padding-long`, `background-on-box`, `color-on-text`, `rect-w-h-named`, `canvas-w-h`) |
| `{{ }}` em string agora avisa (`interpolation-in-string`) | 6 documentos de 2.7.3 e 2 sondas (antes silenciosos) |
| `s.toLowerCase()` aceito | sonda `string-method` erro → aceita |

### 6.2 Efeito líquido sobre a 1ª tentativa dos documentos gravados [A]
Nenhum dos 28 documentos reprovados em 2.7.3 virou limpo (taxa 22 → 21). Tag a tag: T01 0/9, T02 0/4, T03 0/6, T04 0/4, T05 0/2, T06 0/2, T08 0/5, T09 0/4, T10 0/2, T11 0/3, T12 0/2 — todas ainda têm diagnóstico. Esperado: as correções agiram sobre *aceitação* e *mensagem*, e os documentos usavam as formas que continuam rejeitadas.

### 6.3 Novos problemas introduzidos [A]
* `@canvas(width=640, height=400, w="full")` (4 documentos B08): 2.7.4.1 = `unknown-prop` + dica “use width/height”; hoje = `duplicate-prop` (aviso) + **`type-mismatch "width" expects a number` (erro)**, sem dica. A causa é o alias `w→width` (2.7.5.1.1); o texto do erro cita `width` embora o autor tenha escrito `w`.
* `@text("hi", bold=true)`: `unknown-prop` com “Did you mean "bl"?” — `bl` é a borda esquerda; o caminho correto é `weight=bold`.
* Prompt A-current contradiz as regras vigentes (RC4): `w=/h=` “NOT accepted” e exemplo com `{{ }}` em string.
* Falsos “limpos” antigos (B06#0) passam a falhar — correto, mas altera a série histórica (21 vs 22).

## 7. Divergências entre documentação, catálogo e runtime

| # | o que a documentação/catálogo diz | o que o runtime faz | origem | status |
|---|---|---|---|---|
| D1 | “Any component also takes bg= border= w= h=” (`catalog.ts`, `llms.txt`, `catalog.generated.txt`) | em formas: `bg`/`border` → `unknown-prop`; `w/h` aceitos só desde 2.7.5.1.1 | catálogo | **vigente** [A] |
| D2 | assinaturas de Drawing sem `fill/stroke/strokeWidth/opacity` (lista de exclusão em `sig()`) | essas são as propriedades que as formas leem | catálogo | **vigente** [A] |
| D3 | `README.md` aponta `llms.txt` (2.7.1) como referência de IA | referência atual é `v2/core.txt` + módulos | documentação | **vigente** [B] |
| D4 | `core.txt` e módulos listam `@chart.bar(…markers, curve, legend, stroke…)` (**52** opções anunciadas que o tipo não usa: ex. `bar` 4, `pie` 13, `scatter` 10) | runtime diagnostica `info: inapplicable-prop` e ignora | documentação gerada do esquema compartilhado | **vigente** [A] |
| D5 | `core.txt`: “bare words são só nomes/enums”; catálogo/`llms.txt`: “bare words are strings (color=blue)” | `@card(title=Hello)` é aceito **sem diagnóstico** (string) | documentação × runtime | **vigente** [A] |
| D6 | `components.txt`, `complete.txt`, `llms.txt`, `guide.txt`: `@badge { @glyph("check") Ok }` etc. | erro de sintaxe (`unexpected-text`) | documentação em prosa | **vigente** [A] |
| D7 | prompt A-current: `w=/h=` não aceitos em `@canvas/@rect` | aceitos | documentação histórica | defasada [A] |
| D8 | prompt A-current: `{{ }}` só em Markdown **e** exemplo com `{{ }}` em string | aviso `interpolation-in-string` | documentação histórica | contradição interna [A] |
| D9 | `core.txt` mostra `@form(submitText=(="Enviar"), resetText=(="Limpar"))` em referência inglesa | rótulos padrão em português | registro/documentação | **vigente** [A] (impacto na IA: hipótese) |
| D10 | `scrollarea.direction` sem valores no catálogo (`direction=(="y")`) | aceita `y|x|both` (string livre) | registro (tipo `string`) | **vigente** [A/B] |
| D11 | assinaturas do catálogo (live, `llms.txt`, `core`, `canvas`, `charts`) vs registro | **0 propriedades inexistentes** nas assinaturas (só artefatos de duas especificações `@text`) | — | **consistente** [A] |
| D12 | todos os 20 blocos cercados de `core`/`complete`/módulos | compilam sem erro nem aviso | — | **consistente** [A] |

Resposta direta à pergunta 5: **há divergência material**, concentrada em (a) catálogo vivo e `llms.txt` ainda ensinando o vocabulário errado (D1–D3), (b) prosa não verificada (D6, D8) e (c) opções anunciadas que o tipo ignora (D4). As assinaturas e os blocos de código estão corretos (D11, D12) — o defeito é de **afirmações gerais** e de **prosa**, não de nomes.

## 8. Problemas que permanecem reproduzíveis (comandos em §10)

| id | problema | evidência determinística |
|---|---|---|
| P1 | `@circle(…, bg=…)` e demais T01 | `doc-vs-runtime.mts` C1, C2, C10; `probes-now.json` `bg-on-circle`, `color-on-circle`, `border-bw-on-shape` |
| P2 | `@polygon("x,y x,y")` sem dica | C9; `polygon-string-points`: aviso `bad-prop`, 0 dica |
| P3 | `justify=space-between`, `font: "Georgia, serif"`, `flex=…` | C5, C12; `bare-word-enum-hyphen`, `theme-font-stack` |
| P4 | texto em `{ }`, declaração inline, `@use` local | C6, C8, C13; sondas `inline-text-in-brace`, `style-inline-decl`, `use-for-local-component` |
| P5 | mobile-first, `contains/lower` | 7 células em `replay.json` (S6 ×3, R1, R2 ×2, R4) |
| P6 | 10 armadilhas **silenciosas** (omissão de requisito) | `traps.json`: `loud=false` em M07, M10, S4, S5, S6, H3, R2 ×2, R3, R4 |
| P7 | `fix --safe` não repara nenhuma armadilha nem documento reprovado | `traps.json` (0/32), `analysis.json` (0/29 limpos) |
| P8 | exemplos em prosa inválidos (D6) | `inline-snippets.json` |
| P9 | `bold` → “bl”; `w="full"` → `type-mismatch "width"` | C11; `replay.json` B08#1–4 |
| P10 | catálogo vivo sem `fill/stroke` e com “Any component also takes…” | `data/catalog-full.txt` |

## 9. Fatos comprovados × hipóteses

**Comprovados [A/B]:** taxas e IC por rodada; 42% hoje nos 50 documentos de 2.7.3; 7 células de 2.7.4.2/2.7.5 ainda falham e 7 foram resolvidas; mediana de 44 × 4 chamadas entre as rodadas; D1–D10; 10 armadilhas silenciosas; `fix --safe` 0/29 e 0/32; 38% dos diagnósticos sem dica; exemplos em prosa inválidos; regressões do §6.3; 4/4 falhas do braço A sem a regra no prompt; 0/4 em R1 com a regra.

**Hipóteses [C] — não verificadas:**
* H1: a taxa em B01–B10 continua ≈ 44–63% com o runtime atual e os mesmos prompts.
* H2: corrigir RC1+RC2+RC4 (catálogo, regras, prosa) eleva a 1ª tentativa de forma material. Limite superior mecânico, **supondo conformidade perfeita**: das 28 células reprovadas em 2.7.3, **5** teriam apenas causas de RC1/RC4 (T01/T04/T05), **6** apenas causas de “regra ausente” (T06/T07/T09/T10/T11/T12/T14/T15/T17), **20** o conjunto união de aceitação+regras+vocabulário, **25** se T08 também for resolvido (as demais têm T16/T13). Isso é teto, não previsão: em 2.7.4 o Core corrigiu parte dessas regras e a taxa ficou em 57–63%.
* H3: o efeito do tamanho da referência (×3,3) explica parte do ganho B−A de 2.7.5.
* H4: T08/T09 persistem por baixa saliência da regra, não por limitação do modelo.
* H5: o “defeito da cauda longa” só cede a uma redução global de dialetos (ou a documentação de todas as convenções divergentes).

## 10. Recomendações priorizadas (não implementadas)

Critério: impacto esperado na taxa de 1ª tentativa (evidência) × complexidade × risco. Nenhuma recomendação foi aplicada nesta fase.

| prioridade | recomendação | impacto esperado | complexidade | risco | base |
|---|---|---|---|---|---|
| **1** | **Medir antes de corrigir:** rodar B01–B10 com o runtime atual (n≥5/cenário, mesma referência de 2.7.3 e a atual), com **holdout** não visto pelos autores da correção e métricas separadas (erro / aviso / texto / interação). Exige autorização de custo. | define se H1/H2 valem; sem isso todo o resto é cego | média (infra existe: `lab/runner`) | baixo | §2, RC7 |
| **2** | **Consertar as superfícies de IA que ensinam o erro:** `catalog.ts` (remover “Any component also takes bg/border/w/h” para formas; listar `fill/stroke/strokeWidth/opacity/rotate` nas assinaturas de Drawing), regenerar `llms.txt`/`catalog.generated.txt` ou aposentá-los e repontar o `README` para `v2/core.txt`. Acrescentar ao catálogo as 4–5 regras que só o `core.txt` tem (breakpoints max-width, lista de métodos, `justify=between`). | alto: T01/T02/T12 (12/28 células distintas); teto mecânico 5 células “só RC1/RC4” | **baixa** (texto gerado) | baixo | RC1, RC2, D1–D3 |
| **3** | **Verificar a prosa:** estender `tests/ai-reference.test.ts` para compilar (fase de sintaxe) os trechos em crase balanceados e corrigir os 6 exemplos inválidos (`@badge { … Ok }`, `@button(…) { … Save }`, `@fill(…) { {{ }} }`, `@style … { bg … }`). Remover as contradições do prompt A-current se ele voltar a ser usado. | médio: T04/T05 (6 células); evita regressão futura | baixa | baixo | RC4, D6–D8 |
| **4** | **Aceitar ou normalizar, quando a semântica é inequívoca e o efeito é determinístico:** `@polygon` com string `x,y …` (T03, 6 células; `@path` já aceita a forma), pilha de fontes CSS (usar a 1ª família + `info`), escada de breakpoints mobile-first como erro **com correção sugerida estruturada**. Cada uma é decisão de linguagem (compatibilidade) e precisa de ADR e teste de equivalência. | médio–alto, **mas é a única linha que muda a 1ª tentativa sem depender do prompt**; teto de 2 células “só T02/T03/T11/T06” + sinergia | média | **médio** (cria alternativas; “um jeito só” se perde) | RC3, T03 |
| **5** | **Reduzir o ruído de opções anunciadas:** gerar assinaturas de gráfico por tipo (remover as 52 opções inaplicáveis de `core.txt`/`complete.txt`/catálogo); corrigir a dica `bold`→`bl` e a mensagem de `w="full"`. | baixo na 1ª tentativa, melhora o reparo e reduz tokens | baixa | baixo | D4, §6.3 |
| **6** | **Diagnóstico com dica em 100% dos códigos usados por IA:** `invalid-child` (22), `bad-prop` (40), `bad-style-value`, `bind-not-state`, `bad-token`, `decl-not-top-level`, `render-error`. | só reparo (RC5) — não mexe na 1ª tentativa; útil para o pipeline “gerar → checar → reparar” | média | baixo | RC5 |
| **7** | **Falhas silenciosas (omissão):** cobrir com requisitos estruturados no benchmark e, se desejado, avisos de “estado nunca lido”/“controle sem efeito” no validador. | impacto real no produto (10/32 armadilhas), pouco na 1ª tentativa | alta | médio (falso positivo) | P6 |
| **8** | **Reduzir dialetos em fase própria** (um vocabulário para caixa e forma; unificar os dois `@text`). Só depois de 1–4 medidos. | potencialmente o maior, **hipótese** (H5) | **alta** | **alto** (compatibilidade, migração) | RC3 |

Ordem sugerida: 1 em paralelo com 2 e 3 (baixo custo/risco; o experimento de 1 deve incluir um braço antes e outro depois de 2–3, para isolar o efeito); decidir 4 com os dados de 1; adiar 8.

## 11. Reprodução (todos offline, sem modelo; escrevem apenas em `docs/phase-2.7.6.1/data/`)

```bash
npx tsx docs/phase-2.7.6.1/replay.mts            # 50 + 102 documentos armazenados × toolchain atual → replay.json
npx tsx docs/phase-2.7.6.1/analysis.mts          # fix --safe, hints, tamanho, causas por célula → analysis.json
npx tsx docs/phase-2.7.6.1/traps.mts             # 32 armadilhas do laboratório → traps.json
npx tsx docs/phase-2.7.6.1/probes-now.mts        # bateria de 71 sondas da 2.7.4.1 (cópia, saída própria) → probes-now.json
npx tsx docs/phase-2.7.6.1/doc-vs-runtime.mts    # blocos, assinaturas, 21 afirmações × runtime → doc-vs-runtime.json
npx tsx docs/phase-2.7.6.1/inline-snippets.mts   # prosa em crase × parser → inline-snippets.json
npx tsx docs/phase-2.7.6.1/dump-catalog.mts && python3 docs/phase-2.7.6.1/doc-coverage-now.py
```

Observações de rigor: as sondas e traps do laboratório foram **importados**, não editados (o fixture T02 foi reescrito na 2.7.5.1.1; a forma original está nas sondas `canvas-w-h` / `canvas-w-full` e em C3). Os números “hoje” dependem do commit `8e8d236` (fim da 2.7.5.1.1). `results/274` não tem documentos; 2.7.4 só aparece em §2.
