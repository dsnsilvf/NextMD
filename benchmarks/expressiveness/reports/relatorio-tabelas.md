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

