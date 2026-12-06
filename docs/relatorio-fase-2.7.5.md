# NextMD — Fase 2.7.5: Consistência semântica e base de linguagem nativa para IA

Branch `phase-2.7.5-semantic-consistency` · 14 commits (e3ff9f6 … 5bfb678) · **suíte: 1.291 → 1.363 testes (99 → 106 arquivos), 100% passando, `tsc` limpo.** Nenhuma chamada paga a modelo foi feita nesta fase.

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

**O que NÃO está provado:** que isso melhore a precisão de IA. Os estágios 1–3 com modelo (36+ chamadas) **não foram executados** (exigem sua autorização). O que existe é evidência offline determinística (§9).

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

## 9. Benchmark (suíte pronta; só o Estágio 0 foi executado)
Suíte de 6 cenários realistas validada offline (referência limpa e aprovada; 7 armadilhas falham a verificação) e 3 configurações (A baseline, B só-docs, C 2.7.5) com C−B isolando o diagnóstico e B−A confundido pelo tamanho da referência. **Estágio 0 (0 chamadas):**
* 24 respostas reais da 2.7.4.2 reavaliadas: aprovadas **21 → 23**; falhas silenciosas **1 → 0**; nenhuma regressão. A falha restante (S6) agora tem diagnóstico com a reescrita.
* 17 armadilhas conhecidas: 10 geram diagnóstico, **7 continuam silenciosas** (omissão de requisito: invisível a análise estática); `fix --safe` reparou 0/17 — serve a erros de digitação, não de intenção.
* Prompt de reparo estruturado é maior em caracteres que o bruto; o benefício (menos rodadas) é hipótese.
Plano proposto para autorização: **Estágio 1 = 36 chamadas** (6 × 3 × 2), claude-sonnet-5-5 médio via CLI, ≈615 mil tokens de entrada e ≈14 mil de saída (ESTIMATIVA), para após 3 falhas consecutivas; Estágios 2 (holdout novo) e 3 (reparo, até +36) só depois de ver o 1. Com 12 documentos por célula só diferenças grandes são detectáveis.

## 10. Riscos, limites e o que ficou aberto
1. Ganho de precisão em IA **não medido**; a referência ×3,3 pode até piorar (custo/atenção).
2. Falhas por omissão (7/17 armadilhas) continuam fora do alcance do toolchain.
3. Auditoria: 77 itens "sem efeito" e 2 sondas (`x` em `canvas:text`/`icon`) por revisar; parser, tema, eventos e bindings fora do escopo das sondas. A `consistency-matrix.md` não foi regenerada após a correção dos apelidos (ainda mostra o estado do Milestone A; `component-audit.md §3.1` e `audit-findings.json` estão atualizados).
4. Reexecuções da auditoria demoram >10 min (sondas serializadas) e a contagem de sondas mudou de 2.332 para 2.310 após o ajuste — não investigado.
5. Heurística mobile-first: só literais numéricos e breakpoints embutidos.
6. Política de nomes adiada para uma fase com ferramenta de migração (`color`/`fg`, `w/h` em desenho).

## 11. Decisão proposta
**Entregar 2.7.5 como está** (melhorias de produção verificadas offline, sem custo de compatibilidade) e **decidir o benchmark pago em seguida**: sugestão de autorizar o Estágio 1 (36 chamadas, mesmo modelo da 2.7.4.2). Se C−B ≈ 0 e B−A ≤ 0, a conclusão é que o ganho está na robustez do produto, não na precisão do modelo, e o próximo passo é um perfil de referência "core" menor.

## 12. Reprodução
`npx vitest run` · `npx tsc --noEmit -p .` · `npx tsx scripts/audit-registry.ts` · `npx tsx scripts/gen-ai-reference.ts` · `npx tsx benchmarks/ai-harness/lab/offline275.ts` · `npx tsx scripts/perf-275.ts` · `npx tsx benchmarks/ai-harness/lab/suite275-cli.ts --plan` · `nextmd check <f> --json` · `nextmd fix <f> --safe` · `nextmd fmt <f> --compact`. Índice dos artefatos: `docs/phase-2.7.5/README.md`.
