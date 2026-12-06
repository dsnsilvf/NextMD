# NextMD — Fase 2.7.5: Consistência semântica e base de linguagem nativa para IA

Branch `phase-2.7.5-semantic-consistency` · 12 commits (e3ff9f6 … a609198) · **suíte: 1.291 → 1.365 testes (99 → 106 arquivos), 100% passando, `tsc` limpo.** Estágio 1 do benchmark (36 chamadas) executado com autorização; Estágios 2–3 não.

## 1. Resumo executivo
A 2.7.4.2 mostrou que sintaxe não era o gargalo (Atual = Humana = Compacta). Esta fase atacou o que os dados apontaram: **inconsistências de produção que fazem o modelo falhar em silêncio**. Mantidos: um vocabulário, uma gramática, um runtime, um modelo de segurança; sem dialetos.

| # | Achado (evidência) | Ação | Estado |
|---|---|---|---|
| 1 | 9 apelidos de estilo declarados mas mortos: validador rejeitava, renderer ignorava 7 (auditoria, 2.310 sondas) | `findProp` resolve apelido → propriedade canônica | **corrigido**, 14 testes de equivalência de HTML |
| 2 | `email.includes("@")` inexistente: H3 falhou 6/6 na 2.7.4.2 | 14 métodos por allowlist, *lowering* para `str.*`/`list.*` | **feito**, H3 gravado passa agora |
| 3 | `"{{ x }}"` em string: literal silencioso | aviso `interpolation-in-string` | **feito** |
| 4 | S6: `cols=1, md.cols=2, lg.cols=4` (mobile-first) executava ao contrário sem aviso | aviso `breakpoint-mobile-first` + regra max-width na referência | **feito** |
| 5 | número/booleano entre aspas: erro estático mas coerção no runtime | aviso `quoted-scalar` (schema decide) | **feito** |
| 6 | **Defeito novo:** todo diagnóstico de estilo apontava para 1:1 (`styleSpan` nunca atribuído) e não sugeria correção | posição do valor + did-you-mean | **corrigido** |
| 7 | diagnóstico não consumível por máquina | `check --json`, `fix --safe` com hash de conteúdo | **feito** |
| 8 | docs de IA escritas à mão podem divergir do registro | referência gerada + exemplos compilados + teste de deriva | **feito** |
| 9 | só formatação legível | `fmt --compact` (−6,3% tokens, AST idêntica) | **feito** |

**Evidência de IA (Estágio 1, 36 chamadas):** A baseline 8/12, B só-docs 12/12, C 2.7.5 11/12 tarefas satisfeitas. O ganho vem da *referência* (métodos e regra max-width documentados), confundido com o tamanho dela (×3,3); o diagnóstico/reparo (C−B) **não mostrou efeito mensurável** e o Estágio 1 não o exercita (sem rodada de reparo). n=12 por configuração: indicativo, não conclusivo. Estágios 2–3 não executados. O benchmark também **expôs um defeito de produto** (`@list` + `@for` + `@listitem` renderizava vazio, sem diagnóstico), já corrigido (§9).

## 2. Milestone A — auditoria do registro
Inventário vivo: 154 componentes (153 nomes), 18 categorias, 82 propriedades universais, 1.246 declarações próprias (197 nomes), 67 propriedades de estilo. 2.310 sondas por propriedade sobre validador, runtime e renderer; achados classificados em 391 (130 doc, 175 inconsistência semântica — em grande parte sombreamentos benignos —, 77 ambíguos a revisar, 9 compatibilidade). 0 divergências de enum/default. Limites: sondas mínimas por propriedade (não cobrem combinações, tema, eventos); "sem efeito observável" (77) é lista de revisão, não de defeitos. Dados: `docs/phase-2.7.5/data/`, matriz por componente em `consistency-matrix.md`.

## 3. Milestone B — consistência semântica
* **Apelidos** (§1 #1) e **política de nomes**: nenhuma renomeação; propriedade própria vence universal (verificado nos 154 componentes); `bg`+`background` → `duplicate-prop`. Ver `naming-policy.md`.
* **Literais** (`literal-semantics.md`): o schema da propriedade decide; sem obrigação global de aspas. Estilo já coagia silenciosamente; registro rejeitava com erro estático mas coagia na execução — agora um só comportamento.
* **Responsividade** (`responsive-semantics.md`): regra max-width inalterada; largura da superfície é arredondada a 8 px (641 conta como 640) — decisão antiga agora testada com viewports determinísticos; heurística mobile-first só vê literais numéricos.
* Não resolvido: unificar `color`/`fg` e `w/h` vs `width/height` em desenho (mudaria o sentido de documentos existentes).

## 4. Milestone C — fundação de expressões
Métodos permitidos: string `includes startsWith endsWith trim toLowerCase toUpperCase slice split replace replaceAll`; lista `includes at slice join`. Semântica JavaScript onde isso importa (`replace` = primeira ocorrência, `join()` = `","`, `split` exige separador). Diagnósticos estáticos: `unknown-method` (com sugestão), `invalid-receiver`, `argument-count`. Custo: ≈5% sobre a forma de namespace. Segurança: §8.

## 5. Milestone D — diagnóstico e reparo
Relatório JSON versionado (faixa, componente, propriedade, sugestão, correções candidatas, hash), reparo `--safe` (só edições mecânicas, sem sobreposição, recusa relatório defasado, descarta resultado que piora, idempotente), marcação de cascata após erro de sintaxe. Especificação: `diagnostics-spec.md`. Limite: sem sugestão não há correção; hoje 3 classes de correção segura.

## 6. Milestone E — documentação gerada
`scripts/gen-ai-reference.ts` produz a referência de IA do registro, do schema de estilo, da tabela de breakpoints e da allowlist de métodos (só as regras são texto manual); `gen-docs` passa a emitir a tabela de métodos (antes uma edição manual em `docs/functions.md` seria sobrescrita por `npm run docs`). Cobertura: 154/154 componentes na referência; 153/154 com exemplo; 1.246/1.246 propriedades próprias com doc. Exemplos compilados sem erro/aviso (teste); arquivo versionado = saída do gerador (teste de deriva). **Custo:** 6.409 tokens contra 1.949 da referência da 2.7.4.2 (×3,3) — a precisão que isso compra é exatamente a hipótese a medir no estágio 1; talvez um perfil "core" menor seja melhor.

## 7. Milestone F — formatador
Estilos `readable` (padrão, inalterado) e `compact` (sem indentação — cosmética — e sem linhas em branco; comentários mantidos). Em 166 documentos (13 fixtures + 153 exemplos): AST idêntica à original, idempotente nos dois estilos, mesmos diagnósticos; **tokens o200k 5.138 → 4.814 (−6,3%)**. Fonte com erro de sintaxe nunca é reescrita. Migração: não há renomeação, portanto não há ferramenta de migração além de `fix --safe`.

## 8. Segurança, compatibilidade, desempenho
`security-review.md`: allowlist por tipo de execução (protótipo/`constructor` inalcançáveis), mesmos limites e orçamento das funções registradas, 21 tentativas adversariais, reparo com hash e não-piora. `compatibility.md`: nada válido deixa de ser válido; mudanças só ampliam o aceito ou adicionam avisos (fixtures com `{{ }}` em strings reescritos). `performance.md`: compilar+renderizar 0,34 ms/doc; relatório estruturado 0,61 ms/doc.

## 9. Benchmark
Suíte de 6 cenários realistas validada offline e 3 configurações (A baseline, B só-docs, C 2.7.5; C−B isola o diagnóstico, B−A é confundido pelo tamanho da referência).

**Estágio 0 (offline, 0 chamadas):** 24 respostas reais da 2.7.4.2 reavaliadas: aprovadas 21 → 23, falhas silenciosas 1 → 0, sem regressão. 17 armadilhas: 10 geram diagnóstico, 7 silenciosas (omissão de requisito), `fix --safe` 0/17.

**Estágio 1 (modelo, 36 chamadas, claude-sonnet-5-5 médio, CLI, autorizado):**
| | tarefa satisfeita | IC 95% | tokens de entrada |
|---|---|---|---|
| A baseline | 8/12 | 39–86% | 178.608 |
| B só-docs | 12/12 | 76–100% | 255.843 |
| C 2.7.5 | 11/12 | 65–99% | 255.850 |
* As 4 falhas de A são exatamente as que a 2.7.5 trata: escada mobile-first (R1), `contains/lower` inventados (R2 ×2), `email.contains` (R4).
* **Defeito de produto achado pelo benchmark:** a falha de C (R2 #1) foi `@list { @for … { @listitem } }` renderizando vazio sem diagnóstico (só filhos diretos contavam como corpo de nós). Corrigido em `resolve.ts` depois da rodada, com teste; o documento gravado passa com o runtime corrigido. O número da tabela **não foi alterado**.
* **B − A = +33 pp** (indicativo; ICs se sobrepõem; confundido por ×3,3 de tamanho de referência e +43% de entrada). **C − B = −1 documento = ruído sobre o bug acima**; `fix --safe` aplicou 0 correções (nenhum erro de digitação) e não houve rodada de reparo, então o ganho do diagnóstico estruturado continua **não medido**.
* A roda sobre o runtime novo (favorece A). Dados: `benchmarks/ai-harness/results/suite275/s275-1/`; análise: `docs/phase-2.7.5/benchmark-results.md`.
* Estágio 2 (holdout) e Estágio 3 (reparo, +36 chamadas) **não executados**.

## 10. Riscos, limites e o que ficou aberto
1. Ganho de precisão em IA medido só no Estágio 1 (n=12/configuração); o efeito do diagnóstico/reparo não foi exercitado. A referência ×3,3 aumenta a entrada em 43%.
2. Falhas por omissão (7/17 armadilhas) continuam fora do alcance do toolchain.
3. Auditoria: 77 itens "sem efeito" e 2 sondas (`x` em `canvas:text`/`icon`) por revisar; parser, tema, eventos e bindings fora do escopo das sondas. A `consistency-matrix.md` não foi regenerada após a correção dos apelidos (ainda mostra o estado do Milestone A; `component-audit.md §3.1` e `audit-findings.json` estão atualizados).
4. Reexecuções da auditoria demoram >10 min (sondas serializadas) e a contagem de sondas mudou de 2.332 para 2.310 após o ajuste — não investigado.
5. Heurística mobile-first: só literais numéricos e breakpoints embutidos.
6. Política de nomes adiada para uma fase com ferramenta de migração (`color`/`fg`, `w/h` em desenho).

## 11. Decisão proposta
**Entregar 2.7.5 como está.** Dados favorecem a *referência nova* (+33 pp indicativo) e não distinguem o toolchain de reparo. Próximo passo sugerido: Estágio 3 (reparo, até +36 chamadas) para medir o que o diagnóstico estruturado realmente compra, e um perfil de referência "core" menor para separar conteúdo de tamanho. O Estágio 2 (holdout) só faz sentido depois disso.

## 12. Reprodução
`npx vitest run` · `npx tsc --noEmit -p .` · `npx tsx scripts/audit-registry.ts` · `npx tsx scripts/gen-ai-reference.ts` · `npx tsx benchmarks/ai-harness/lab/offline275.ts` · `npx tsx scripts/perf-275.ts` · `npx tsx benchmarks/ai-harness/lab/suite275-cli.ts --plan` · `nextmd check <f> --json` · `nextmd fix <f> --safe` · `nextmd fmt <f> --compact`. Índice dos artefatos: `docs/phase-2.7.5/README.md`.
