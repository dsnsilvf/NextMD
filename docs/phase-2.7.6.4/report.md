# Fase 2.7.6.4 — Protocolo de benchmark v2: infraestrutura, cobertura e proposta de piloto

**Nenhuma chamada externa foi feita e nenhum benchmark foi executado.** Tudo abaixo é offline (modelo falso nos testes, gerações já armazenadas para as estimativas).

## 1. O que foi implementado (somente infraestrutura de benchmark)
- **Protocolo versionado** (`benchmarks/ai-harness/PROTOCOL.md`; `bench-protocol-1` é o padrão e permanece congelado; `bench-protocol-2` com `--protocol=2`; o arquivo de resultado grava o nome do protocolo; resultados históricos sem o campo = v1).
- **First-Pass Clean preservado** (`firstTryPass`, mesma definição). Nas 50 gerações armazenadas, v1 e v2 dão exatamente os mesmos `firstTryPass`, `pass`, `cleanPass`, `warnings` e `errors` (teste).
- **First-Pass Success** (v2): documento limpo **e** todos os requisitos verificáveis e checagens funcionais atendidos já na rodada 1. Também `success` e `successRound` (qualquer rodada).
- **Prompt de reparo v2**: além dos diagnósticos, lista "Requirements of the task that the document does not meet yet" com o texto do requisito, sem a solução de referência (teste: nenhuma linha da referência aparece). O prompt de reparo v1 é idêntico byte a byte ao histórico (teste).
- **Não verificáveis explícitos**: cada cenário declara o que não consegue verificar (`UNVERIFIABLE`, com motivo). Isso vai em toda célula (`requirements.unverifiable`), nunca conta como atendido e nunca aprova nada.
- **Verificações funcionais** (interação roteirizada em instância nova): digitar em campo, alternar controle, pressionar botão/navegação, redimensionar; depois checa o estado ou o texto visível.
- **Correção de um defeito do v1 que afeta o piloto:** o enunciado v1 era `Título. Theme: <design.theme>. Layout: <design.layout>.`; nos manifestos B01–B06 essas chaves não existem, então o modelo recebia literalmente "Theme: undefined. Layout: undefined." e **nunca viu o design** (cores, estados, controles). O v2 usa `briefFor(id, 2)`, que renderiza o manifesto inteiro (design, responsivo, nº de elementos interativos, ícones, lista de recursos), sem solução. O v1 não foi alterado, e isso significa que os resultados históricos de B01–B06 foram medidos com esse enunciado deficiente.

## 2. Cobertura funcional por cenário
(S = estrutural, F = funcional, U = não verificável; cobertura = verificáveis ÷ (verificáveis + U), contando itens do manifesto que o harness conhece)
| Cenário | S | F | U | Cobertura | Referência atende |
|---|---:|---:|---:|---:|---|
| B01 Cartão financeiro | 1 | 0 | 2 | 33% | 1/1 |
| B02 Autenticação | 4 | 2 | 2 | 75% | 6/6 |
| B03 Dashboard | 7 | 0 | 4 | 64% | 7/7 |
| B04 Landing | 5 | 0 | 3 | 63% | 5/5 |
| B05 Mensageria | 4 | 1 | 2 | 71% | 5/5 |
| B06 E-commerce | 6 | 2 | 3 | 73% | 8/8 |
| B07 Configurações | 9 | 2 | 3 | 79% | **9/11** (falta componente reutilizável e troca de seção) |
| B08 Geometria | 7 | 0 | 3 | 70% | 7/7 |
| B09 Identidade | 9 | 0 | 2 | 82% | **5/9** |
| B10 Aplicação | 7 | 2 | 3 | 75% | 9/9 |
As referências B07 e B09 não cumprem os próprios manifestos (documentado em teste, não "ajustado"). O significado do sucesso em B01 é fraco (um único requisito verificável).

**Cenários que não servem para sucesso integral hoje:** B06 e B10 têm lacunas conhecidas na checagem de texto obrigatório (rótulo "Page" em português; "Save/Cancel" dentro de modal fechado). Com o requisito de texto exigido, nem a referência passa; por isso ficam fora do piloto.

## 3. Proposta de piloto
**Cenários:** B02 (formulário com estados e controles), B05 (aplicação com composer e painéis), B07 (aplicação de configurações, muitos recursos), B08 (desenho em canvas, sem texto obrigatório: o sucesso depende só de requisitos). **2 amostras por cenário = 8 células**, temperatura 0, `--protocol=2 --repairs=2`, referência `docs/ai/v2/core.txt` + módulos automáticos (`--modules=auto`), `--max-calls=24`.
Modelo: o padrão do harness é `claude-sonnet-5-5`; **decisão sua** (não alterei o padrão).
Comando previsto (não executado): `npx tsx benchmarks/ai-harness/run.ts --run --protocol=2 --repairs=2 --samples=2 --scenarios=B02,B05,B07,B08 --reference=docs/ai/v2/core.txt --modules=auto --max-calls=24 --label=pilot-v2`.
Limite estatístico: com n=2 só se valida o harness e o protocolo (se os requisitos são justos, se o reparo recebe os requisitos), não se tiram taxas.

## 4. Orçamento estimado (offline; tokens do tokenizador legado da Anthropic, aproximados)
| Cenário | Prompt inicial | Saída armazenada (média) / solução de referência | Chamadas esperadas (2 células) | Entrada esperada | Saída esperada |
|---|---:|---:|---:|---:|---:|
| B02 | 6 738 | 421 / 424 | 5 | 37 255 | 2 106 |
| B05 | 7 603 | 1 010 / 899 | 5 | 43 936 | 5 051 |
| B07 | 7 250 | 634 / 407 | 5 | 40 666 | 3 170 |
| B08 | 7 849 | 926 / 292 | 5 | 44 830 | 4 631 |
| **Total** | | | **mín. 8, esperado ≈ 20, máx. 24** | **≈ 167 mil (máx. ≈ 206 mil)** | **≈ 15 mil (máx. ≈ 22 mil; teto duro 144 mil = 24 × `max_tokens` 6 000)** |
Premissas: nas 20 gerações armazenadas dos 4 cenários, 100% falhariam em Success na 1ª rodada (então esperam-se reparos); a chance de a 1ª reparação também falhar foi **assumida em 50%** (desconhecida até medir); o prompt de reparo cresce a cada rodada (repete prompt + resposta anterior + ≈ 350 tokens de diagnóstico + ≈ 120 de requisitos). A saída armazenada vem de um enunciado deficiente, então é subestimada; usei também o tamanho das referências (≈ 10 mil tokens de saída no total). Não calculei valor em dinheiro porque o preço depende do modelo escolhido; basta aplicar a tarifa aos totais de tokens.

## 5. Verificação
vitest: 127 arquivos, 2077 testes verdes; tsc 0 erros; nenhum código de bundle foi tocado. `tests/ai-protocol.test.ts` (18) cobre versionamento, v1 congelado, First-Pass Success, requisitos no reparo sem vazar a referência, não verificáveis, funcionais e o enunciado `briefFor`.

## 6. Limitações
- Os requisitos verificam **presença e funcionamento básico**, não correção semântica nem aparência; cobertura de 33% a 82% por cenário (ver tabela).
- Requisitos derivados de manifestos em prosa; 2 referências não os cumprem (B07, B09), o que pode indicar requisito mal calibrado ou referência incompleta: o piloto ajuda a decidir.
- O enunciado v2 é novo: resultados v2 não são comparáveis com os v1 de B01–B06.
- Estimativas de tokens aproximadas; o uso real será gravado pelo provedor.
- Nada foi decidido sobre o modelo, o número de reparos (proposto 2) e a referência (proposta `core.txt`): aguardam sua aprovação.
