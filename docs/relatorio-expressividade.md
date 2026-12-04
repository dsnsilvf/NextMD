# Relatório — Expressividade, eficiência de tokens e geração por IA (NextMD 2.6)

Baseline: commit `1e0d649` (`phase-2.6-isolation`, árvore limpa, verificada antes de começar). Branch deste trabalho: `benchmark/expressiveness`. Nenhuma linha do parser, runtime, renderer, gramática, orçamentos ou mecanismos de segurança foi alterada; só foram adicionados `benchmarks/expressiveness/` e `docs/ai/`. Fase 3.0 não iniciada; nada publicado nem mesclado.

## 1. O que foi (e o que não foi) executado — leia primeiro

| Item pedido | Estado |
|---|---|
| B01 cartão, B02 login, B03 dashboard em 6 tecnologias | **Medido** (HTML+CSS, Tailwind 4.3.5, Bootstrap 5.3.8, React 19 + Tailwind, React + CSS, NextMD isolado real) |
| B07 configurações, B08 geometria, B09 design system | **Só NextMD** (viabilidade; sem baselines, sem comparação de tokens entre tecnologias). B07 362, B08 313, B09 424 tokens o200k; renderizam com 0 diagnósticos |
| B04 landing, B05 mensageria, B06 e-commerce, B10 shell complexo | **Não implementados** (escopo; nada foi inventado para eles) |
| Tokenizers reais | **OpenAI o200k_base e cl100k_base** (gpt-tokenizer 2.9.0). Claude: **contagem oficial não executada** (sem chave/autorização de custo); o tokenizer legado `@anthropic-ai/tokenizer` aparece só como coluna rotulada, sem atribuição a modelos atuais |
| Modo A (standalone) e B (ambiente compartilhado) | Medidos. **Modo C (sistema reutilizável): não medido** (três cenários não separam custo inicial de custo marginal) |
| Experimentos de geração por IA (frio/quente, tentativas, reparo) | **Não executados com modelos independentes.** Só existe este modelo, que conhece o repositório: não há contexto frio válido. Há um pacote reproduzível (seção 8). Contagens de iterações do próprio autor aparecem na seção 5 como evidência qualitativa |
| Edições (10 pedidas) | **3 executadas** (E1 paleta, E2 adicionar componente, E3 remover componente) em B03 |
| Desempenho | Carga/FCP/DOM/transferência (9 rodadas, Chromium) e parse em Node. **Não medidos:** memória, frame time, reatividade local, layout, descarte (os da Phase 2.6 permanecem em `benchmarks/results/`) |
| Equivalência visual | Screenshots em 3 viewports (1440×900, 768×1024, 390×844), conteúdo obrigatório, sondagem estrutural, diferença perceptual por pixel contra a referência HTML+CSS. Não é igualdade pixel a pixel e as implementações NextMD **têm diferenças visuais reais** (seção 5) |
| Dogfooding | **Protótipo funcional** (seção 7) |
| Pacote independente (ZIP) | **Entregue** (seção 8) |
| Navegadores | Só Chromium neste benchmark (Firefox/WebKit não usados) |

Os baselines foram escritos de forma idiomática (componentes React com `.map`, classes utilitárias, variáveis CSS, tokens de tema Tailwind, sem verbosidade artificial). Foram escritos **por este mesmo modelo, que conhece o NextMD melhor do que conhece cada baseline neste repositório**; isso favorece o NextMD em esforço de acerto e deve ser lido como viés possível. A diferença visual dos baselines contra a referência é ≤ 2,3 %; a das implementações NextMD é maior (B02 8,4 %, B03 8,6 % em média).

## Tabelas por cenário (tokens o200k_base, modo A = standalone)

Colunas: bytes UTF-8 do código-fonte, tokens, diferença visual (% de pixels diferentes vs. HTML+CSS; média de 3 viewports; **não é igualdade pixel a pixel**), validade (diagnósticos de erro/aviso do runtime para NextMD; para as demais tecnologias o conteúdo obrigatório está presente e a página renderiza sem erro de console — nenhum validador HTML foi executado), tokens de reparo (ver seção de geração por IA: não medidos em modo frio) e tempo de carga até `load` (mediana de 9 rodadas; NextMD = tempo até o guest isolado reportar `ready`).

### B01

| Tecnologia | Bytes | Tokens o200k | Tokens cl100k | Arquivos | Diferença visual | Conteúdo ausente | Validade | Reparo (tokens) | Carga mediana (ms) |
|---|---:|---:|---:|---:|---:|---:|---|---|---:|
| html-css | 1196 | 376 | 376 | 1 | referência | 0 | renderiza | n/d | 17 |
| tailwind | 872 | 278 | 288 | 1 | 0.1% | 0 | renderiza | n/d | 22.5 |
| bootstrap | 1030 | 296 | 297 | 1 | 0.1% | 0 | renderiza | n/d | 24.9 |
| react-tailwind | 1329 | 405 | 400 | 2 | 0.1% | 0 | renderiza | n/d | 53.6 |
| react-css | 1694 | 513 | 502 | 3 | 0.0% | 0 | renderiza | n/d | 58.3 |
| nextmd | 631 | 241 | 242 | 1 | 0.3% | 0 | 0 erros, 0 avisos | n/d | 102.1 |

### B02

| Tecnologia | Bytes | Tokens o200k | Tokens cl100k | Arquivos | Diferença visual | Conteúdo ausente | Validade | Reparo (tokens) | Carga mediana (ms) |
|---|---:|---:|---:|---:|---:|---:|---|---|---:|
| html-css | 2721 | 829 | 824 | 1 | referência | 0 | renderiza | n/d | 28.5 |
| tailwind | 2247 | 676 | 701 | 1 | 1.1% | 0 | renderiza | n/d | 28.7 |
| bootstrap | 2391 | 715 | 715 | 1 | 2.3% | 0 | renderiza | n/d | 28.8 |
| react-tailwind | 2642 | 795 | 782 | 2 | 1.1% | 0 | renderiza | n/d | 59.9 |
| react-css | 3340 | 1010 | 985 | 3 | 1.5% | 0 | renderiza | n/d | 58.3 |
| nextmd | 1055 | 346 | 349 | 1 | 8.4% | 0 | 0 erros, 0 avisos | n/d | 93 |

### B03

| Tecnologia | Bytes | Tokens o200k | Tokens cl100k | Arquivos | Diferença visual | Conteúdo ausente | Validade | Reparo (tokens) | Carga mediana (ms) |
|---|---:|---:|---:|---:|---:|---:|---|---|---:|
| html-css | 5911 | 2033 | 2025 | 1 | referência | 0 | renderiza | n/d | 18.2 |
| tailwind | 6769 | 2335 | 2342 | 2 | 1.1% | 0 | renderiza | n/d | 24.3 |
| bootstrap | 6299 | 2166 | 2167 | 1 | 1.6% | 0 | renderiza | n/d | 27.5 |
| react-tailwind | 5061 | 1712 | 1683 | 4 | 1.1% | 0 | renderiza | n/d | 67.2 |
| react-css | 5953 | 2014 | 1983 | 4 | 0.2% | 0 | renderiza | n/d | 61.8 |
| nextmd | 1961 | 670 | 671 | 1 | 8.6% | 0 | 0 erros, 0 avisos | n/d | 98.6 |

## Economia de tokens do NextMD (o200k, modo A) = (baseline − NextMD) / baseline × 100

Valores absolutos entre parênteses (baseline → NextMD).

| Cenário | html-css | tailwind | bootstrap | react-tailwind | react-css |
|---|---:|---:|---:|---:|---:|
| B01 | 35.9% (376→241) | 13.3% (278→241) | 18.6% (296→241) | 40.5% (405→241) | 53.0% (513→241) |
| B02 | 58.3% (829→346) | 48.8% (676→346) | 51.6% (715→346) | 56.5% (795→346) | 65.7% (1010→346) |
| B03 | 67.0% (2033→670) | 71.3% (2335→670) | 69.1% (2166→670) | 60.9% (1712→670) | 66.7% (2014→670) |
| **média** | 53.7% | 44.5% | 46.4% | 52.6% | 61.8% |
| **mediana** | 58.3% | 48.8% | 51.6% | 56.5% | 65.7% |
| **melhor** | 67.0% | 71.3% | 69.1% | 60.9% | 66.7% |
| **pior** | 35.9% | 13.3% | 18.6% | 40.5% | 53.0% |

Cenários em que o NextMD perdeu em tokens: **nenhum dos três medidos** — mas veja a fidelidade visual: a economia vem acompanhada de diferenças visuais (B03 tablet/mobile 10–14 %, chips de status ausentes, B02 sem links reais) e de componentes padrão do NextMD que as demais tecnologias precisaram escrever (ícones, cards, inputs). Compare tokens e fidelidade **juntos**; nenhum score agregado é calculado.

### Modo B (ambiente compartilhado: sem o sprite de ícones e sem tokens de tema compartilhados)

| Cenário | html-css | tailwind | bootstrap | react-tailwind | react-css | nextmd |
|---|---:|---:|---:|---:|---:|---:|
| B01 | 376 | 278 | 296 | 405 | 513 | 241 |
| B02 | 829 | 676 | 715 | 795 | 1010 | 346 |
| B03 | 2033 | 2244 | 2166 | 1621 | 2014 | 670 |

O sprite de ícones usado pelas tecnologias de baseline custa 2735 tokens (o200k) e **não** está incluído nas tabelas acima (os 31 ícones são fornecidos pelo ambiente a todas; o NextMD os traz embutidos no runtime). Modo C (sistema reutilizável) **não foi medido**: três cenários não bastam para separar custo inicial de abstrações e custo marginal sem inventar números.

### Tokenizers

* **o200k_base**: gpt-tokenizer 2.9.0 (OpenAI GPT-4o/4.1 family encoding)
* **cl100k_base**: gpt-tokenizer 2.9.0 (GPT-4/3.5 encoding)
* **claudeLegacy**: @anthropic-ai/tokenizer (legacy; NOT valid for current Claude models). Official Claude count_tokens endpoint NOT run: no API key/authorisation in this environment.

A coluna `claudeLegacy` (em `results/tokens.csv`) vem do tokenizer legado e **não é atribuída a modelos Claude atuais**. A contagem oficial por `count_tokens` **não foi executada** (sem chave/autorização de custo).

## Referência compacta para IA

| Documento | Tokens (o200k) |
|---|---:|
| docs/spec.md (especificação) | 6732 |
| docs/components.md (referência completa) | 34827 |
| **docs/ai/llms.txt (catálogo gerado do registry + guia)** | **4078** |
| — catálogo gerado | 2895 |
| — guia | 1163 |
| módulo canvas-geometry.txt | 302 |
| módulo components-slots.txt | 133 |
| módulo forms.txt | 157 |
| módulo state-events.txt | 176 |

Exemplos da documentação compacta validados com parser+compilador+renderer reais (modo estrito): **7/7**. Cobertura: o catálogo gerado lista todos os componentes do registry com assinaturas; o guia cobre sintaxe, props universais, layout, tema, formulários, estado e as armadilhas encontradas neste benchmark. **Taxa de sucesso por modalidade de documentação: não medida** (exige execuções de modelos em contexto frio; ver pacote independente).

## Edição iterativa (B03; custo = tokens das linhas alteradas no diff; regeneração = tokens de todo o fonte)

| Tecnologia | Edição | Arquivos | Linhas | Tokens do diff | Tokens de regeneração |
|---|---|---:|---:|---:|---:|
| html-css | E1 | 1 | 6 | 609 | 2033 |
| html-css | E2 | 1 | 2 | 181 | 2033 |
| html-css | E3 | 1 | 2 | 222 | 2033 |
| tailwind | E1 | 2 | 4 | 1292 | 2335 |
| tailwind | E2 | 1 | 2 | 917 | 2335 |
| tailwind | E3 | 1 | 2 | 745 | 2335 |
| bootstrap | E1 | 1 | 6 | 1366 | 2166 |
| bootstrap | E2 | 1 | 2 | 995 | 2166 |
| bootstrap | E3 | 1 | 2 | 660 | 2166 |
| react-tailwind | E1 | 2 | 6 | 418 | 1641 |
| react-tailwind | E2 | 1 | 2 | 162 | 1641 |
| react-tailwind | E3 | 1 | 2 | 65 | 1641 |
| react-css | E1 | 2 | 6 | 393 | 1943 |
| react-css | E2 | 1 | 2 | 162 | 1943 |
| react-css | E3 | 1 | 2 | 65 | 1943 |
| nextmd | E1 | 1 | 2 | 19 | 670 |
| nextmd | E2 | 1 | 2 | 28 | 670 |
| nextmd | E3 | 1 | 1 | 12 | 670 |

E1 = trocar a cor de destaque; E2 = adicionar um quinto card de métrica; E3 = remover o item de navegação "Billing". As demais 7 edições pedidas (tipografia, posicionamento, variante, responsivo, tema, reordenação, estado) **não foram executadas**. Ressalvas: o diff é por linha, então HTML/Tailwind/Bootstrap (linhas longas) são penalizados; custo de localizar o trecho não é contado; validade pós-edição foi verificada por renderização **apenas para o NextMD** (E1–E3: 0 diagnósticos, conteúdo alterado visível). Nas demais tecnologias as edições são transformações de texto não revalidadas.

## Custo acumulado e ponto de equilíbrio (modelo com premissas explícitas — NÃO é medição de execuções de IA)

Premissas: saída por interface = tokens do fonte final de B01–B03 (média NextMD 419.0; é um **piso**: ignora raciocínio, reparos e tentativas); entrada por tarefa = 150 tokens de briefing (suposição); NextMD exige contexto de documentação = llms.txt (4078 tokens); as demais tecnologias: 0 tokens de documentação (suposição de que o modelo já as conhece, o que é favorável a elas). "Contexto retido" = documentação paga uma vez; "reinserido" = paga a cada interface. Tokens processados ≠ custo monetário (preços e cache não foram aplicados).

| N | NextMD retido | NextMD reinserido | html-css | tailwind | bootstrap | react-tailwind | react-css |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 4647 | 4647 | 1229 | 1246 | 1209 | 1121 | 1329 |
| 5 | 6923 | 23235 | 6147 | 6232 | 6045 | 5603 | 6645 |
| 10 | 9768 | 46470 | 12293 | 12463 | 12090 | 11207 | 13290 |
| 20 | 15458 | 92940 | 24587 | 24927 | 24180 | 22413 | 26580 |
| 50 | 32528 | 232350 | 61467 | 62317 | 60450 | 56033 | 66450 |
| 100 | 60978 | 464700 | 122933 | 124633 | 120900 | 112067 | 132900 |

Ponto de equilíbrio com contexto **retido** (N* = documentação / economia média por interface): html-css: 7 interfaces; tailwind: 7 interfaces; bootstrap: 7 interfaces; react-tailwind: 8 interfaces; react-css: 6 interfaces. Com contexto **reinserido** a cada interface o equilíbrio **não ocorre** contra nenhum baseline (economia média por interface 660/677/640/552/760 < 4078 tokens de documentação). Os cenários são pequenos/médios (média 1079 tokens em HTML); a economia absoluta cresce com a complexidade, então interfaces maiores antecipam o equilíbrio.

## Desempenho (Chromium headless, uma máquina, 9 rodadas por célula, sem warmup de cache entre contextos)

| Cenário | Tecnologia | Carga mediana (ms) | p90 | dp | FCP mediano | Nós DOM | Transferência gzip (B) |
|---|---|---:|---:|---:|---:|---:|---:|
| B01 | html-css | 17 | 29.9 | 4.12 | 28 | 17 | 642 |
| B01 | tailwind | 22.5 | 38.3 | 7.8 | 32 | 17 | 3142 |
| B01 | bootstrap | 24.9 | 40.1 | 6.29 | 40 | 18 | 31527 |
| B01 | react-tailwind | 53.6 | 94.4 | 13.21 | 64 | 20 | 73798 |
| B01 | react-css | 58.3 | 88 | 11.96 | 72 | 20 | 71395 |
| B02 | html-css | 28.5 | 35.9 | 3.99 | 36 | 30 | 1256 |
| B02 | tailwind | 28.7 | 105 | 24.49 | 36 | 30 | 4017 |
| B02 | bootstrap | 28.8 | 58.1 | 9.79 | 40 | 32 | 32040 |
| B02 | react-tailwind | 59.9 | 81 | 7.92 | 68 | 33 | 74687 |
| B02 | react-css | 58.3 | 88 | 9.89 | 68 | 32 | 72371 |
| B03 | html-css | 18.2 | 21.9 | 2.13 | 28 | 126 | 2094 |
| B03 | tailwind | 24.3 | 33.3 | 3.91 | 36 | 126 | 5665 |
| B03 | bootstrap | 27.5 | 43.2 | 7.92 | 36 | 131 | 32792 |
| B03 | react-tailwind | 67.2 | 73.8 | 6.09 | 80 | 129 | 76473 |
| B03 | react-css | 61.8 | 75.4 | 8.01 | 76 | 129 | 73500 |
| B01 | **nextmd (isolado)** | 102.1 | 117.1 | 7.59 | - | - | 380 (documento) + 278 328 (runtime aprovado: 271,8 KiB) |
| B02 | **nextmd (isolado)** | 93 | 103.7 | 4.31 | - | - | 555 (documento) + 278 328 (runtime aprovado: 271,8 KiB) |
| B03 | **nextmd (isolado)** | 98.6 | 101 | 1.44 | - | - | 871 (documento) + 278 328 (runtime aprovado: 271,8 KiB) |

Parse do NextMD (Node, 30 amostras): B01 0.15 ms, B02 0.12 ms, B03 0.27 ms (mediana). **O custo do isolamento é apresentado separadamente**: o modo isolado paga iframe sandbox + Worker + bundles de ~272 KiB gzip por página; as tecnologias de baseline não oferecem as mesmas garantias de segurança, então a comparação direta de tempo e de bytes **não é equivalente em garantias**. Para uma única página, o NextMD transfere muito mais bytes que qualquer baseline (a economia de tokens não é economia de transferência). Memória, quadros por segundo e reatividade local **não foram medidos** neste benchmark (os orçamentos e a memória da Phase 2.6 continuam em `benchmarks/results/`); orçamentos aprovados preservados (nenhum arquivo de orçamento foi alterado).


## 2. Respostas objetivas às perguntas de pesquisa

* **Menos tokens para interfaces visualmente equivalentes?** Nos três cenários medidos, **sim em tokens de fonte**, mas **com equivalência visual menor** (diferença média 0,3 % em B01, 8,4 % em B02, 8,6 % em B03 contra 0–2,3 % dos baselines) e com componentes que o NextMD traz prontos (ícones, cards, campos). A economia média (o200k, modo A) foi de 44,5 % a 61,8 % conforme o baseline (tabela acima). Não é uma comparação entre implementações igualmente fiéis.
* **Pequenas, médias, grandes; cresce com a complexidade?** Contra HTML+CSS: 35,9 % (B01) → 58,3 % (B02) → 67,0 % (B03). Contra Tailwind: 13,3 % → 48,8 % → 71,3 %. Contra React+Tailwind a economia ficou entre 40,5 % e 60,9 %, crescente (B01 40,5 → B02 56,5 → B03 60,9). Três pontos não permitem afirmar proporcionalidade.
* **Custo de ensinar a linguagem:** `llms.txt` = 4 078 tokens (catálogo gerado 2 895 + guia 1 163), contra 6 732 da especificação e 34 827 da referência completa. Os baselines supostamente não precisam de documentação (suposição favorável a eles).
* **Primeira tentativa válida / custo de reparo / geração por IA:** **desconhecido** (não medido em contexto frio). Evidência do autor (conhece o repositório): B01 precisou de 4 versões, B02 de 1 versão sintaticamente válida (com 8,4 % de diferença visual), B03 de 4 versões. As causas foram limitações do NextMD ou documentação insuficiente (seção 5), não sintaxe inválida: os documentos sempre foram válidos, mas visualmente diferentes do desenho.
* **Custo de modificar:** em B03, diffs de 12–28 tokens no NextMD contra 65–1 366 nas outras tecnologias (tabela de edição). Ressalva: diff por linha penaliza HTML de linhas longas; só 3 das 10 edições; só o NextMD teve a validade pós-edição verificada por renderização.
* **Reproduzir designs profissionais sem componentes excessivamente específicos?** Em grande parte sim (B03 dark, B07, B08 e B09 foram expressos com cards, grid, shell, theme/style/variant e canvas), mas com perdas concretas (seção 5).
* **Limitações que obrigam soluções verbosas:** sim — o chip 40×40 de B01 exigiu `@canvas` + `@circle` + `@icon`; centralização exige `place=center`; chips de status em tabela são impossíveis dentro de `@table` (seção 5).
* **Personalização completa continua eficiente?** B09 (dois temas com tokens, estilos, estados e variante) custou 424 tokens e renderizou sem diagnósticos, mas **sem baseline** e com uma variante que não foi aplicada (L8).
* **Comparável a frameworks convencionais?** Para dashboards/formulários/geometria sim, com lacunas; para layouts de página inteira (fundo de página, shell com topo fixo, tabelas ricas, links) ainda não (seção 5). B04–B06 e B10 não foram testados.

## 3. Desempenho e transferência: a história inversa

Para uma única página isolada, o NextMD levou ≈ 93–102 ms até o guest reportar `ready` (mediana de 9 rodadas) contra 17–29 ms (HTML/Tailwind/Bootstrap) e 54–67 ms (React). Transferência: o documento NextMD tem 380–871 B gzip, **mas o runtime aprovado soma 271,8 KiB gzip por página** (isolated 13,6 + guest 170,9 + worker 87,2), contra 0,6–5,7 KiB (HTML/Tailwind), ≈ 32 KiB (Bootstrap) e ≈ 72–76 KiB (React). **Menos tokens de geração não é menos bytes transferidos.** O isolamento (iframe sandbox + Worker) explica parte do tempo; as demais tecnologias não oferecem essas garantias, logo a comparação não é equivalente em segurança. Parse: 0,12–0,27 ms em Node.

## 4. Custo acumulado (modelo, não medição)

A tabela de custo acumulado acima usa tokens do fonte final como piso da saída, 150 tokens de briefing e 4 078 de documentação para o NextMD. **Contexto retido:** equilíbrio entre 6 e 8 interfaces dependendo do baseline. **Contexto reinserido a cada interface: nunca** (economia média por interface 552–760 < 4 078). Os cenários são pequenos; interfaces maiores antecipam o equilíbrio. Reparos, tentativas e raciocínio (que não são medidos) deslocam o equilíbrio para os dois lados. Não foram aplicados preços nem desconto de cache de prompt (sem métrica verificável aqui).

## 5. Auditoria de expressividade e limitações (evidências deste benchmark)

| # | Categoria | Evidência | Impacto |
|---|---|---|---|
| L1 | Limitação de layout | `w`/`h`/`minh`/`maxw` dimensionam o **wrapper externo**; `bg`/`border`/`rounded` pintam o elemento interno. Um chip 40×40 circular (B01) saiu como pílula 40×20; solução: `@canvas(40,40)` + `@circle` + `@icon` | Verbosidade, fidelidade |
| L2 | Limitação de propriedade | Não existe `mx`/margem automática (warning `@card has no property "mx"`); centralizar = `place=center` no filho | Nomes/descoberta |
| L3 | Limitação de tema | Token `background` do `@theme` não pinta o fundo da página; o iframe tem a altura do conteúdo, então um `@column(bg=…)` raiz cobre só o conteúdo (B01, B03, dogfood: faixa branca abaixo) | Fidelidade visual |
| L4 | Limitação de layout | Em `@shell`, `@header` irmão de `@sidebar`/`@main` vira uma terceira coluna (B03); o cabeçalho precisa ir dentro de `@main` | Estrutura não óbvia |
| L5 | Limitação de componente | `@table` só aceita texto nas células: chips de status coloridos de B03 (Paid/Pending/Failed) **não foram reproduzidos** | Perda de fidelidade |
| L6 | Limitação de componente | Não há componente de link: "Forgot password?" (B02) vira botão preenchido | Fidelidade/semântica |
| L7 | Limitação de propriedade (causa não isolada) | Botão primário de B02 com `bg="#4f46e5"` saiu mais claro que o desenho | A investigar |
| L8 | Bug/limitação de tema (não isolado) | `@variant(button.ghost)` aplicou em `.nmdtheme` (dogfood) mas não no `@theme` inline de B09 (botão "Ghost" ficou sólido) | Inconsistência |
| L9 | Problema de documentação | `{{ }}` não interpola em argumentos de diretiva (`@button("Clicked {{ n }}")` mostra o texto cru; correto é `"Clicked " + n`); `surface.width` é `null` até ser medido (erro "Cannot compare null with number") | Armadilhas para IA |
| L10 | Nomes inconsistentes | `@glyph(name, size)` mas `@icon(x, y, name, size)`; mensagem de erro `"x" expects a number` quando o nome vem primeiro | Diagnóstico insuficiente |
| L11 | Limitação de responsividade | Sem media queries (só `surface.width`); sidebar de B03 não colapsa como no desenho em tablet/mobile (diferença 10–14 % nesses viewports) | Fidelidade |
| L12 | Acessibilidade (não verificado) | `@navitem(disabled=true)` (B07) não pareceu desabilitado visualmente | A verificar |
| L13 | Problema de desempenho | 93–102 ms até `ready` e 271,8 KiB gzip de runtime por página, independentemente do tamanho do documento | Custo fixo do isolamento |
| — | Restrição de segurança legítima | Sem HTML/CSS/JS bruto, sem fontes arbitrárias, sem `<a href>` livre | Intencional |

Repetição excessiva: estilos inline por componente (cada card repetia `bg/border/rounded`) só foram resolvidos com `@style(panel)` (tema), o que exige conhecer o mecanismo. Estruturas profundas: `@canvas` para forma+ícone. Propriedades difíceis de descobrir: a lista de props universais só está em `docs/components.md`.

### Melhorias futuras priorizadas (por evidência e impacto)
1. **Modelo de caixa** (L1): aplicar tamanho e aparência ao mesmo elemento, ou documentar `h=full` interno. Afeta qualquer caixa colorida com dimensão fixa.
2. **Fundo da página/superfície e altura do iframe** (L3): `background` do tema pintar o documento; permitir `minh=surface.height`.
3. **`@table` com células ricas ou `@badge` em células** (L5) e **componente de link** (L6): maiores perdas de fidelidade.
4. **`@shell` com topo sobre sidebar+main** (L4) e comportamento responsivo da sidebar (L11).
5. **Nomes e diagnósticos** (L2, L10): `mx`/`my`, ordem de argumentos consistente, mensagens que indiquem a posição esperada.
6. **Documentação** (L9): interpolação em argumentos, `surface` nulo, exemplo de design system; `docs/ai/llms.txt` já cobre parte.
7. **Investigar L7, L8, L12** com reproduções mínimas antes de classificar como bugs.
8. **Custo fixo do runtime** (L13): carga sob demanda de módulos (respeitando os orçamentos aprovados).

## 6. Edição, equivalência e validade — ressalvas
Equivalência visual por pixel só é calculada contra HTML+CSS; todos os baselines foram escritos para coincidir com o mesmo desenho. O requisito de texto obrigatório foi satisfeito por todas as implementações nos três viewports (o nome "Nexus Analytics" e a navegação são tratados como só-desktop porque as sidebars somem abaixo de 900 px nos baselines também). Execução do NextMD: modo **isolado** (sandbox + Worker), perfil `untrusted`; modos estático e confiável foram usados apenas no dogfooding (confiável) e na validação da documentação (confiável, renderização estática); a comparação entre modos para o mesmo documento **não** foi feita sistematicamente.

## 7. Dogfooding
`benchmarks/expressiveness/dogfood/`: `site.mdx2` (≈ 90 linhas: sidebar com navegação interna por `@outlet`, hero, cards, exemplo interativo, página de documentação com acordeões, página de resultados com `@chart.bar` e `@table`, rodapé, seleção de tema entre `aurora.nmdtheme` e `paper.nmdtheme`, modal "View page source"). O único código não-NextMD é `host.tsx` (≈ 15 linhas: criar host, registrar os dois temas, montar `NextMDView`) e o script de build (gera o código-fonte embutido no modal; é geração de texto, não visual). Verificado em Chromium: contador interativo funciona, troca de tema funciona, modal mostra o código-fonte, sem erros de console exceto um 404 de favicon. Limitações: usa o modo confiável **em-realm**, não o isolado (temas `.nmdtheme` externos exigem `styling.library` do host); o gradiente do hero não foi aplicado; o fundo da página não é pintado pelo tema (L3). Capturas em `screenshots/dogfood/`. É uma prova de expressividade, não um site completo.

## 8. Pacote independente para outras IAs
`reports/nextmd-ai-validation-package.zip` (≈ 0,5 MB): `spec/llms.txt` + módulos + catálogo, 9 exemplos válidos (os do guia e dois do repositório sem relação com os desafios), desafios B01–B03 (brief, dados, imagens de referência **geradas pelo HTML+CSS**), `tools/validate.cjs` (validador autocontido, minificado; não expõe o código-fonte legível), `README.md` com critérios, instruções de envio, versão exata (baseline `1e0d649`; commit de construção registrado dentro do ZIP). **As soluções NextMD de B01–B03 não estão no pacote.**

## 9. Reprodução, verificação e estado
Comandos em `benchmarks/expressiveness/README.md`. Testes da Phase 2.6 não foram alterados e não foram reexecutados integralmente neste benchmark (nenhum código de produto mudou). Orçamentos aprovados intactos (`benchmarks/bundle-budget.json` sem diff).

## 10. Conclusão sem favorecimento
Os números suportam uma afirmação estreita: **para os três cenários medidos, o fonte NextMD tem 13–71 % menos tokens que cada baseline, com economia absoluta crescente com o tamanho, ao custo de fidelidade visual menor, de 4 078 tokens de documentação e de ≈ 272 KiB gzip de runtime por página.** Não demonstram superioridade geral, nem sucesso de geração por IA em contexto frio (não medido), nem cobertura dos cenários B04–B06 e B10 (não testados). Os pontos que mais precisam evoluir são L1, L3, L5, L6 e L4.
