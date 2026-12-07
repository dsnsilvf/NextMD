# Fase 2.7.6.7 — Calibração dos cenários restantes do benchmark (offline)

Você é um engenheiro sênior no repositório NextMD (monorepo TypeScript, testes vitest). Complete **somente esta fase**. Relatório final em português do Brasil. **Nenhuma chamada a IA externa, nenhum benchmark real, nenhum uso do `claude` CLI.** Tudo offline; o objetivo é deixar o benchmark pronto para quando o dono tiver tokens.

## 0. Por que esta fase
O piloto v2 (B02, B05, B08, B10, Sonnet 5.5) fechou em 8/8 no final e 5/8 na 1ª rodada, duas vezes: **os 4 cenários estão num teto e discriminam pouco**. Os outros seis cenários são os que podem dar sinal, mas hoje **não estão prontos** (fase 2.7.6.4, `docs/phase-2.7.6.4/report.md`, seção 2):
- **B07** e **B09**: a própria referência **não cumpre o manifesto** (`tests/ai-requirements.test.ts` linhas ~26-28 fixam o estado atual: B07 falha `reusable` e `navigation-switches`; B09 falha `button-variants`, `input-error`, `badge`, `custom-component`). Ou o requisito está mal calibrado, ou a referência está incompleta.
- **B06**: o rótulo "Page" em português não passa na checagem de texto obrigatório (lacuna conhecida); por isso ficou fora do piloto.
- **B01**: um único requisito verificável; "sucesso" quase não diz nada.
- **B03**, **B04**: só requisitos estruturais, sem nenhuma checagem funcional.

Resultado desejado: **os 10 cenários com referência verificada (`verified-success` no protocolo 2, rodada 1), requisitos justificáveis pelo manifesto, fixtures incompleta/quebrada e cobertura medida**, para que um piloto futuro possa usar B01–B10.

## 1. Estado do repositório e limites
Confirme com `git log`/`git status`. Só existe `main`. Crie `phase-2.7.6.7-scenario-calibration` a partir de `main`; commits locais pequenos (um por cenário ou grupo); **sem push**; não toque na `main`. Este arquivo já está commitado: **não o edite, apague nem commite de novo**. Arquivo não rastreado que você não criou: não toque, só registre.

**Proibido**:
- Alterar os arquivos históricos em `benchmarks/expressiveness/implementations/**` (são usados por outro benchmark: contagem de tokens). Referências **novas** vão em `benchmarks/ai-harness/calibration/` (crie).
- Alterar `benchmarks/ai-harness/results/*`, o protocolo v1, `PROTOCOL.md`, `firstTryPass`, ou o comportamento dos 4 cenários do piloto (B02, B05, B08, B10): os testes de `tests/ai-pilot-calibration.test.ts` e os números fixados em `tests/ai-requirements.test.ts` para esses cenários **devem continuar idênticos**.
- **Enfraquecer um requisito só para a referência passar.** Cada requisito deve ser derivável do manifesto (`benchmarks/expressiveness/scenarios/Bxx/manifest.json`: `requirements`, `design`, `note`); ao ajustar um, cite a frase do manifesto que o sustenta ou que mostra que ele excedia o manifesto.
- Código de produção (`packages/*`): não mexa. Se um requisito não puder ser verificado sem mudar o produto, vira **não verificável** (com motivo), nunca aprovado automaticamente.
- Aumentar limites de bundle, mudar o harness além do necessário (`run.ts`, `providers.ts` não precisam mudar; justifique se mudar).

Arquivos permitidos: `benchmarks/ai-harness/requirements.ts`, `benchmarks/ai-harness/calibration/*` (novo), `tests/*` (novos e os de calibração), `docs/phase-2.7.6.7/*`, e `benchmarks/ai-harness/PROTOCOL.md` **somente** se precisar documentar a calibração (acrescente, não reescreva).

## 2. Tarefas (por cenário; faça na ordem B07, B09, B06, B01, B03, B04)

Para **cada** cenário, execute o ciclo:
1. **Diagnóstico.** Leia o manifesto, os requisitos atuais e a referência histórica. Rode `npx tsx benchmarks/ai-harness/manual.ts check Bxx <arquivo>` (já existe; imprime veredito e requisitos não atendidos) na referência. Para cada requisito reprovado classifique, **com evidência**: (a) *requisito mal calibrado* (excede o manifesto ou checa o detalhe errado), (b) *referência incompleta* (o manifesto exige e a referência não faz), (c) *limitação do verificador* (o comportamento existe mas o predicado não o enxerga, por exemplo conteúdo gerado por `@for`, oculto ou em outro idioma).
2. **Correção**, conforme a classe:
   - (a) ajuste o predicado em `requirements.ts` e documente a frase do manifesto;
   - (b) escreva uma **referência completa nova** em `benchmarks/ai-harness/calibration/Bxx.mdx2`, à mão, enxuta, que cumpra o manifesto (não edite a histórica). Use só a sintaxe documentada em `docs/ai/v2/core.txt` e módulos; deve ter **zero diagnósticos** e passar o texto obrigatório;
   - (c) melhore o predicado (contexto rico: `max(AST, renderizado)` como já feito em `contextOf`) ou, se impossível, mova para `UNVERIFIABLE` com motivo.
3. **Texto oculto/idioma (B06 "Page")**: descubra por que a checagem falha (idioma do rótulo? string gerada?). Resolva sem enfraquecer: se o texto vive em elemento inicialmente oculto, use `HIDDEN_TEXT` + requisito funcional `hidden-content` como no B10; se é questão de idioma/rótulo do manifesto, siga o manifesto. Registre a causa-raiz.
4. **Requisitos funcionais** (`F(...)` em `FUNCTIONAL`): para B03, B04, B06, B07, B09 e B01, acrescente **apenas** checagens funcionais que o manifesto realmente descreve (ex.: troca de seção, alternar controle, abrir modal, validação). Para B01 e qualquer cenário sem comportamento descrito no manifesto, **não invente**: documente que o sucesso é fraco e quantifique (nº de requisitos verificáveis).
5. **Fixtures** (em `tests/ai-calibration-full.test.ts`, novo; padrão de `tests/ai-pilot-calibration.test.ts`): por cenário, (i) referência → `verified-success` na rodada 1 e sem diagnósticos; (ii) **≥ 2 incompletas** (limpas, texto presente, mas faltando um requisito obrigatório) → `failed-requirements` com a lista exata; (iii) **≥ 1 quebrada** (erro de sintaxe/componente inexistente) → `failed-validation`; (iv) o prompt de reparo v2 contém o requisito faltando e nenhuma linha da referência; (v) avaliação determinística (ordem invertida dá o mesmo relatório).
6. **Não verificáveis**: revise `UNVERIFIABLE` do cenário; todo requisito do manifesto deve estar em `REQUIREMENTS`/`FUNCTIONAL` **ou** em `UNVERIFIABLE` com motivo. Nenhum requisito do manifesto fica sem classificação. Escreva um teste que compare a lista de requisitos do manifesto com a união das duas (pode ser por contagem + ids, desde que cada item do manifesto seja mapeado explicitamente em uma tabela do teste).

## 3. Tarefa final — prontidão e orçamento (offline)
1. **Tabela de cobertura B01–B10** (estruturais, funcionais, não verificáveis, cobertura = verificáveis ÷ (verificáveis + não verificáveis), referência atende N/N): compare com a tabela da 2.7.6.4.
2. **Estimativa de custo** para um piloto futuro com os 10 cenários (2 amostras, 2 reparos, `core.txt` + módulos automáticos, protocolo 2): reaproveite o método de `docs/phase-2.7.6.4.1/budget.mts` (prompts reais do runner com provedor que só grava). Entregue chamadas mín./esperado/máx., tokens de entrada/saída esperados e máximos, e **duas variantes**: (a) os 10 cenários; (b) só os 6 recém-calibrados (B01, B03, B04, B06, B07, B09). Não calcule dinheiro. Registre também a calibração observada nos dois pilotos reais (tokens medidos/chamada; a entrada pelo CLI traz ≈ 5,7 mil tokens extras por chamada do prompt-base do CLI).
3. **Comando proposto** (não execute): ambas as variantes, via `--provider=cli-isolated` e via API.

## 4. Verificação
`npm run typecheck`, `npx vitest run` completo (contagens antes/depois), guarda do core. Prove que **nada mudou** nos 4 cenários do piloto e nas 50 gerações armazenadas: `firstTryPass`/`cleanPass`/`warnings`/`errors` idênticos em v1 e v2 (testes existentes). Prove determinismo. Se o Vitest imprimir `Timeout calling "onTaskUpdate"` com todos os testes passando, é um estouro de RPC do teste pesado `universal-props-audit` (conhecido); registre-o, não o ignore em silêncio.

## 5. Relatório (`docs/phase-2.7.6.7/report.md`, português do Brasil, ≤ 140 linhas)
1. Resumo em 6 linhas. 2. **Tabela por cenário e requisito reprovado**: classe (a/b/c), evidência (frase do manifesto), correção, arquivo:linha. 3. B06: causa-raiz da checagem de "Page" e solução. 4. Tabela de cobertura B01–B10 (antes × depois). 5. Referências novas: lista de arquivos e por que a histórica não servia. 6. Estimativa de custo (duas variantes) e comandos. 7. Verificação (typecheck, vitest antes/depois, 4 cenários do piloto inalterados). 8. **Limitações honestas**: o que continua não verificável, cenários com sucesso fraco (B01), risco de requisito derivado de manifesto em prosa. 9. Próximo passo: rodar o piloto de 6 ou 10 cenários **somente quando o dono autorizar**.

Cada requisito novo ou alterado precisa de uma justificativa de uma linha ligando-o ao manifesto. Termine com `git status` limpo em relação ao que você criou e informe os hashes dos commits. **Complete this phase only.**
