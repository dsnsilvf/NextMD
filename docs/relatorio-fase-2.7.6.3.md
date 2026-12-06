# Fase 2.7.6.3 — Auditoria final de fechamento

Commit auditado: `807ea86` (branch `phase-2.7.6.2.5.1-form-runtime`). Somente investigação: nenhum código de produção alterado; artefatos gerados pelos scripts de reprodução foram restaurados com git.

## Veredito: **READY** para o novo benchmark ao vivo
Não há defeito confirmado que comprometa a validade do benchmark. Há 5 observações não bloqueantes (§4) e limitações intencionais já documentadas (§3). Condições de leitura dos resultados no fim (§6).

## 1. Método
Reli o relatório 2.7.6.1 (D1–D12, P1–P10, RC1–RC7, recomendações 1–8) e os relatórios 2.7.6.2.1 a 2.7.6.2.5.1. Cada resolução foi **reverificada contra o código atual**: reexecução de `docs/phase-2.7.6.1/doc-vs-runtime.mts` e `traps.mts`; sondas próprias (`@circle bg`, polígono em string, `space-between`, `contains`, mobile-first, `w="full"`, etc.); regeneração de todos os geradores e diff; suíte, tsc, orçamentos e navegadores reais.

## 2. Matriz de fechamento
Legenda: **R** resolvido · **P** parcial · **I** limitação intencional/decisão de linguagem · **A** aberto (não bloqueante).

| Achado original | Status | Resolução e evidência (verificada hoje) | Cobertura de regressão | Risco residual |
|---|---|---|---|---|
| D1/P1/P10 catálogo: “Any component also takes bg/border/w/h”; formas sem `fill/stroke` | **R** (2.7.6.2.1) | frase ausente de `catalog.ts`/`llms.txt`/`catalog.generated.txt`; sonda: `@circle(bg)`→`unknown-prop` com dica “use fill” | testes de deriva do catálogo/llms/v2; `ai-reference.test.ts` | baixo |
| D2 assinaturas Drawing sem fill/stroke | **R** (2.7.6.2.1) | sinatura gerada do registro; `doc-vs-runtime` S2: 0 props inexistentes | idem | baixo |
| D3 README aponta `llms.txt` | **R** (2.7.6.2.1) | `README.md:294`: v2/core é o prompt mantido; llms é “single-file variant” | revisão + testes de deriva | baixo |
| D4 52 opções de gráfico anunciadas e ignoradas | **R** (2.7.6.2.3) | geradores filtram `CHART_INAPPLICABLE`; diagnóstico `inapplicable-prop` (info) | 7 testes de matriz de aplicabilidade (verdes) | baixo; `info` não aparece em todos os clientes (decisão documentada) |
| D5 bare words (core × catálogo) | **I** | runtime aceita (`@card(title=Hello)` limpo); core documenta a semântica real (2.7.6.2.2.1); `catalog.generated.txt` mantém “bare words are strings” | teste de guarda do Core | baixo (não é erro executável) |
| D6/P8 exemplos em prosa inválidos | **R** (2.7.6.2.2/.2.1) | `S1`: 0 blocos com diagnósticos em v2/llms/guide; frases inline classificadas (CTX/FRAG/NEG) | `ai-reference.test.ts` (spans inline) | 23 FRAG por desenho (legenda no Core) |
| D7/D8 prompt A-current histórico | **I** | prompts congelados mantêm o texto antigo (baseline A/B) | n/a | **não usar A-current** como referência atual |
| D9 rótulos PT em referência inglesa | **R** (2.7.6.2.5) | assinatura sem `Enviar/Limpar`; regra “always set submitText/resetText”; padrão em execução preservado | `form-authoring.test.tsx` (13) | baixo; i18n não implementado (por decisão) |
| D10 `scrollarea.direction` sem valores | **A** | `direction="z"` é aceito sem diagnóstico; core mostra `direction=(="y")` | nenhuma | baixo (propriedade rara) |
| D11/D12 consistência de assinaturas e blocos | **R** (mantido) | `S1/S2` hoje: 0 inexistentes; blocos cercados limpos | guardas existentes | baixo |
| P2 polígono em string sem dica | **R** (2.7.6.2.4) | `bad-prop` com dica “string x,y não aceita aqui (é para @path d=)” | `tests` 2.7.6.2.4 | aceitar a string = decisão de linguagem **I** |
| P3 `space-between`, pilha de fontes, `flex` | **R** (2.7.6.2.4) | todos com dica (sondas) | idem | baixo |
| P4 texto em `{ }`, declaração inline, `@use` local | **R** | `unexpected-text`/`bad-use` com dica | idem | baixo |
| P5 mobile-first, `contains`/`lower` | **R** (2.7.6.2.1/.4) | `breakpoint-mobile-first` com dica; `unknown-method`/`unknown-function` com sugestão; regras no Core | idem | baixo |
| P9 `bold`→“bl”; `w="full"` | **R** (2.7.6.2.4) | `bold`→`weight`; `w="full"` com dica numérica | idem | baixo; `w="full"` ainda emite 3 diagnósticos para 1 causa (ruído) |
| RC2 regras ausentes no prompt | **R** | Core contém breakpoints, métodos, `justify`, regras de form | guarda de 4000 tokens: 3632 o200k | baixo |
| RC4 prosa × parser | **R** | ver D6 | idem | baixo |
| RC5/P6 10 armadilhas **silenciosas** (omissão) | **I** | `traps.mts` hoje: 22 LOUD / 10 SILENT (inalterado) | n/a | afeta *produto*, não a 1ª tentativa; recomendação 7 não implementada por decisão |
| P7 `fix --safe` repara 0/32 | **I** | inalterado (fora do escopo das fases) | n/a | só pipeline de reparo |
| RC3 dois dialetos (caixa × forma, dois `@text`) | **I** | não alterado (rec. 8, “fase própria”) | n/a | principal causa-raiz restante de erro de IA; **é o que o benchmark mede** |
| RC6 T08/T09 com regra presente | **I** | regra no Core; sem mudança | n/a | indecidível sem benchmark |
| RC7 instrumento de medida | **P** | critério “limpo” inalterado; harness une diagnósticos de criação e de render (`benchmarks/ai-harness/run.ts:20,58`) | n/a | ver O3 |
| Recomendação 1 (medir antes) | **pendente = o próprio benchmark** | — | — | — |
| *Surgidos depois:* diagnósticos no modo isolado perdiam código/dica/posição e o corte de 100 itens escondia erros | **R** (2.7.6.2.4) | revalidado em navegador real nos 3 motores (`slim-worker.test.ts`) | 8 testes × 3 motores | baixo |
| *Surgido:* worker slim sem verificação em navegador (relatório afirmou “sem navegador”) | **R** (2.7.6.2.4.2) | 3 motores executados; guard estático do grafo (7 testes) | `worker-slim-guard.test.ts` | O6 (texto histórico) |
| *Surgido:* `@form` aninhado (HTML inválido, ação dupla) | **R** (2.7.6.2.5.1) | um só `<form>`; interno é grupo; ação exatamente uma vez (browser ×3) | `form-nesting` (8) + `browser/form-runtime` (5×3) | baixo |
| *Surgido:* envio de `@form` morto em Chromium/Firefox isolados (sandbox sem `allow-forms`) | **R** (2.7.6.2.5.1) | envio explícito por clique/keydown; medido hoje: Enter executa 1× em text/number/email/password/checkbox/radio nos 3 motores | idem | O1/O4 |
| Renderer legado de `form` em `extra.tsx` | **R** | removido; teste prova que `form` resolve a `controls.tsx` | `form-nesting` | nenhum |

## 3. Limitações intencionais (não tratadas como defeito)
Rótulos padrão em português; `required` só marca o campo (documentado + info `required-not-enforced`); `@polygon` com string e bare words aceitos/recusados por decisão de linguagem; `info` não exibido por todos os clientes; prompts históricos congelados; orçamentos “2.7.3 ref limit (over)” já existentes (host, trusted) dentro do limite vigente.

## 4. Observações não bloqueantes (com reprodução e local)
- **O1 — Enter com IME no WebKit.** `packages/renderer-react/src/controls.tsx:451` só testa `nativeEvent.isComposing`; o Safari/WebKit pode entregar o Enter que confirma a composição com `isComposing=false` e `keyCode=229`. Repro: input dentro de `@form(submit=n++)`, `dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',keyCode:229,bubbles:true,cancelable:true}))` → `n=1` nos 3 motores. `isComposing:true` → 0 (correto). Evento sintético: composição real por IME não foi exercitada.
- **O2 — `docs/components.md` desatualizado.** `npx tsx scripts/gen-docs.ts` produz diff nas linhas de `submitText`/`resetText` (a doc da 2.7.6.2.5 não foi regenerada). Não faz parte de nenhum prompt de IA.
- **O3 — Diagnósticos duplicados no harness.** `ai-harness/run.ts:20,58` concatena `inst.diagnostics` e `render().diagnostics`; vários problemas aparecem duas vezes e a cópia de render às vezes sem dica (`@row(justify=space-between)`, `e.contains("@")`). Afeta só o texto do reparo e contagens brutas, igualmente entre braços; o critério de “limpo” não muda.
- **O4 — Divergências mínimas de Enter vs. nativo.** `@slider` (input range) envia no guest; Firefox nativo não envia. `@combobox` fechado não envia (tratado pelo controle). Enter repetido (tecla segurada) executa N vezes — igual ao nativo (medido: 3/3 nos 3 motores), portanto paridade, não defeito. Textarea, select, counter, rating, switch, segmented, multiselect e botões **não** enviam (correto).
- **O5 — D10** (acima) e **O6**: o relatório 2.7.6.2.4.1 ainda contém a frase falsa “sem navegador”, corrigida no relatório 2.7.6.2.4.2.

## 5. Resultados e orçamentos (medidos nesta auditoria)
- `vitest run`: 116 arquivos, **1615 testes verdes**. `tsc --noEmit`: 0 erros. Core: 3632 tokens (guarda ≤ 4000 passa).
- Navegadores reais, suíte `tests/browser` completa: chromium **219/219**; firefox **218 + 1 skip por desenho**; webkit **218 + 1 skip por desenho**.
- Geradores `gen-ai-v2` e `gen-ai-reference`: sem diff; `gen-docs`: diff apenas O2.
- Orçamentos (KiB gz, medido/limite): host 248,9/260 · isolated 14,9/17 · guest 178,9/195 · worker 86,5/100 · untrusted 280,3/312 · trusted 257,1/270 · playground JS 684,3/750 · CSS 8,9/12. Todos dentro.

## 6. Condições para interpretar o benchmark
1. Use `docs/ai/v2/core.txt` (+ módulos) como referência; **não** `A-current` nem snapshots congelados.
2. Esperar que os erros restantes sejam de dialetos (RC3), T08/T09 e as 10 omissões silenciosas — não de documentação inconsistente.
3. Não comparar a taxa com 2.7.3/2.7.5 sem ressalva (tarefas de tamanhos diferentes, §2 do relatório 2.7.6.1).
4. Se o reparo for medido, deduplicar diagnósticos (O3).

Nenhuma correção foi implementada e o benchmark não foi executado.
