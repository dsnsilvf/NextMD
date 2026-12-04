# Benchmark de expressividade — segunda rodada (NextMD 2.7)

> Escopo real desta rodada, sem arredondar para cima: **B01–B03 reexecutados no 2.7 com comparação completa nas 6 tecnologias; B04–B10 escritos e renderizados apenas no NextMD 2.7.** Os baselines (HTML+CSS, Tailwind, Bootstrap, React+Tailwind, React+CSS) de B04–B10 **não foram escritos**, portanto **não existe comparação de tokens ou de fidelidade para esses sete cenários**. Nenhum modelo de IA foi executado; nenhuma métrica de IA é reportada.

Preservado: referências visuais e implementações concorrentes originais (inalteradas), resultados do NextMD 2.6 (`results/round1-nextmd-2.6/`, `screenshots/*/nextmd-2.6-*.png`). Tokenizadores: `gpt-tokenizer 2.9.0` (o200k_base e cl100k_base) e o tokenizador legado da Anthropic (apenas como referência rotulada; **não** vale para modelos Claude atuais). Contagens de tokens de código-fonte, modo A (standalone).

## 1. Correção de uma medição da rodada 1 (L7 e L12)
As duas "limitações" visuais da rodada 1 (botão primário mais pálido, navitem desabilitado igual ao ativo) **não eram defeitos do botão**. O harness fotografava o documento ainda **bloqueado** (o estado inicial do modo isolado), e o CSS aplica `opacity: .75 !important` a todos os controles nesse estado: 75 % de `#4f46e5` sobre branco é exatamente o tom pálido observado, e o `!important` apaga a diferença do desabilitado. O harness agora libera o documento antes de capturar. Efeito colateral medido: B03 em tablet/mobile também mudava de layout enquanto bloqueado (a largura da superfície ainda não era informada).

## 2. Tokens de código-fonte (o200k, modo A)
| Cenário | NextMD 2.6 | **NextMD 2.7** | HTML+CSS | Tailwind | Bootstrap | React+Tailwind | React+CSS |
|---|---:|---:|---:|---:|---:|---:|---:|
| B01 | 241 | **255** | 376 | 278 | 296 | 405 | 513 |
| B02 | 346 | **390** | 829 | 676 | 715 | 795 | 1010 |
| B03 | 670 | **967** | 2033 | 2335 | 2166 | 1712 | 2014 |

Leitura honesta: o NextMD 2.7 continua o menor nos três cenários, mas **B03 cresceu 44 %** (670 → 967). Isso mistura dois efeitos, separados abaixo: o custo da nova sintaxe (+50) e conteúdo que o B03 de 2.6 simplesmente não tinha (ícones, badges de status, cabeçalho alinhado, gráfico configurado, dados em `@state` + `@for`).

### 2.1 Cenários novos (só NextMD 2.7)
| Cenário | Tokens NextMD 2.7 (o200k) | Bytes | Linhas | Baselines nas outras 5 tecnologias |
|---|---:|---:|---:|---|
| B04 | 1223 | 3805 | 114 | **não escritos** |
| B05 | 845 | 2413 | 76 | **não escritos** |
| B06 | 879 | 2552 | 65 | **não escritos** |
| B07 | 380 | 1374 | 37 | **não escritos** |
| B08 | 318 | 699 | 14 | **não escritos** |
| B09 | 457 | 1241 | 67 | **não escritos** |
| B10 | 1290 | 3762 | 136 | **não escritos** |

### 2.2 Decomposição dos custos (medida por transformação de texto, não estimada)
**Custo da sintaxe `{ }`**, mesmo conteúdo, 2.6 → 2.7 (fonte de `results/syntax-impact.json`):

| Cenário | 2.6 | 2.7 (mesmo conteúdo) | Custo da sintaxe |
|---|---:|---:|---:|
| B01 | 241 | 255 | +14 (5.8%) |
| B02 | 346 | 360 | +14 (4%) |
| B03 | 670 | 720 | +50 (7.5%) |
| B07 | 362 | 380 | +18 (5%) |
| B08 | 313 | 318 | +5 (1.6%) |
| B09 | 424 | 457 | +33 (7.8%) |

**Tema, argumentos inline e resto** (o "tema" é o que um arquivo de tema compartilhado tiraria do documento — modo B; "argumentos inline" é a soma dos argumentos de layout/aparência como `bg=`, `pad=`, `w=`, medida apagando-os por expressão regular, logo **inclui argumentos de layout, não só aparência**):

| Cenário | Total | Tema (compartilhável) | Argumentos inline de layout/aparência | Resto (componentes padrão + estrutura) |
|---|---:|---:|---:|---:|
| B01 | 255 | 0 | 111 | 144 |
| B02 | 390 | 23 | 134 | 233 |
| B03 | 967 | 104 | 68 | 795 |
| B04 | 1223 | 163 | 185 | 875 |
| B05 | 845 | 76 | 187 | 582 |
| B06 | 879 | 72 | 107 | 700 |
| B07 | 380 | 0 | 11 | 369 |
| B08 | 318 | 0 | 22 | 296 |
| B09 | 457 | 221 | 4 | 232 |
| B10 | 1290 | 139 | 115 | 1036 |

**Reutilização (B10, `@component Stat`):** declaração = 110 tokens; 3 chamadas = 109; total com componente = **219**; os mesmos 3 cartões escritos por extenso = **361**. Ponto de equilíbrio: 2 instâncias. (Substituição textual do corpo; é uma aproximação do "escrito por extenso".)

**O que NÃO está separado:** a economia atribuível aos *componentes padrão* não pode ser isolada sem baselines; o que se mostra acima é só o custo de "resto" (estrutura + componentes padrão) dentro do NextMD. Não afirmo uma economia por componente padrão contra as outras tecnologias.

## 3. Fidelidade visual (B01–B03 contra a referência HTML+CSS)
Métrica: % de pixels diferentes (pixelmatch, limiar 0,15) na área comum. **Limitação:** o limiar é tolerante ao escurecimento de 0,75, então a métrica subestima o efeito do estado bloqueado, e deslocamentos de layout a inflam. Não substitui revisão humana.

| Cenário | Viewport | 2.6 (captura bloqueada) | 2.6 fonte, captura liberada | 2.7 |
|---|---|---:|---:|---:|
| B01 | desktop | 0.2% | 0.2% | 0.2% |
| B01 | tablet | 0.3% | 0.3% | 0.3% |
| B01 | mobile | 0.6% | 0.6% | 0.6% |
| B02 | desktop | 4.2% | 4.2% | 1.5% |
| B02 | tablet | 6.8% | 6.8% | 2.5% |
| B02 | mobile | 14.5% | 14.5% | 5.2% |
| B03 | desktop | 2.1% | 2.1% | 2.1% |
| B03 | tablet | 10.4% | 2.5% | 2.7% |
| B03 | mobile | 14.3% | 3.1% | 3.1% |

A coluna do meio separa os dois efeitos: a correção do harness (B03 tablet/mobile) e a melhora real do fonte (B02: 4,2 → 1,5 % no desktop). Diferenças que **ainda existem** no B03 vs referência: os rótulos do gráfico escalam com a largura (o SVG usa viewBox fixo de 480), os badges de status têm contraste menor, os ícones do cabeçalho de métrica ficam à direita com tamanho diferente.

## 4. Custo de edição (tokens do diff por edição; E1 paleta, E2 quinto cartão de métrica, E3 remover item de navegação)
| Edição | NextMD 2.6 | **NextMD 2.7** | HTML+CSS | Tailwind | Bootstrap | React+Tailwind | React+CSS |
|---|---:|---:|---:|---:|---:|---:|---:|
| E1 | 19 | **78** | 609 | 1292 | 1366 | 418 | 393 |
| E2 | 28 | **164** | 181 | 917 | 995 | 162 | 162 |
| E3 | 12 | **65** | 222 | 745 | 660 | 65 | 65 |

**Resultado desfavorável preservado:** o custo de edição do NextMD **subiu** (E1 19 → 78, E2 28 → 164, E3 12 → 65). Causa: o fonte 2.7 do B03 guarda os dados em linhas longas de `@state`, e a métrica é um diff por linha, então editar um item reescreve a linha inteira. Continua comparável ou menor que HTML/Tailwind/Bootstrap, mas **não é mais o menor** (React empata em E3 e ganha em E2).

## 5. Desempenho (NextMD isolado, Chromium, mediana de 9 execuções)
| Cenário | Tempo até pronto 2.6 (ms) | 2.7 (ms) |
|---|---:|---:|
| B01 | 102.1 | 90.4 |
| B02 | 93 | 93 |
| B03 | 98.6 | 93.8 |

Parse em Node: 0,16–0,33 ms por documento (era 0,12–0,27). Estável dentro do ruído; máquina única, sem throttling: evidência relativa, não absoluta. Orçamentos de bundle seguem dentro do aprovado (worker 91,7 de 92 KiB, agregado não confiável 280,2 de 285 KiB).

## 6. Quantidade de componentes e workarounds
| Cenário | Diretivas usadas | Componentes distintos | Nós DOM (desktop) | Linhas |
|---|---:|---:|---:|---:|
| B01 | 11 | 9 | 17 | 16 |
| B02 | 18 | 11 | 34 | 31 |
| B03 | 40 | 23 | 157 | 98 |
| B04 | 48 | 14 | 161 | 113 |
| B05 | 30 | 9 | 107 | 75 |
| B06 | 26 | 12 | 131 | 64 |
| B07 | 21 | 14 | 64 | 36 |
| B08 | 11 | 9 | 17 | 13 |
| B09 | 10 | 8 | 23 | 66 |
| B10 | 69 | 31 | 105 | 135 |

Workarounds contados manualmente nesta rodada (cada um é um custo real de autoria):
* **B05:** (1) não existe `@text` para fluxo normal (o nome colide com o `@text` do canvas) → usei interpolação Markdown `{{ expr }}`; (2) `@scrollarea` precisou de `height=1200` para poder usar `grow=1` (a área de rolagem não tem altura flexível própria).
* **B06:** (1) avaliação em estrelas é texto (`str.slice("★★★★★", 0, n)`), pois `@rating` é um controle editável; (2) imagens de produto são caixas coloridas (o modo isolado nega imagens externas), idênticas à regra do cenário.
* **B03:** (1) rótulos do gráfico não escalam bem (não resolvido).
* B02, B04, B10: nenhum workaround identificado.

## 7. Limitações novas encontradas ao escrever B04–B10
| Achado | Estado |
|---|---|
| `grow` na coluna não preenchia o elemento visível (centralização vertical impossível) | **Corrigido** + teste (falhava antes) |
| `@card(pad=0)` ignorado (padding embutido inline vencia a regra) | **Corrigido** + teste (falhava antes) |
| `@navitem(icon=)` declarado, mas ignorado pelo renderer | **Corrigido** + teste |
| `@for a, b in lista` usa ordem **índice, item**; indexar um número não gera diagnóstico claro | Documentado no guia; **sem diagnóstico melhor** |
| Nome de tema com hífen é lido como subtração | Documentado; **sem diagnóstico melhor** |
| Sem métodos de string (`"x".repeat`) | Documentado no guia (`str.*`) |
| Sem `@text` em fluxo normal | **Aberto** |
| Largura de borda por lado tem nomes crípticos (`bb`, `bt`) | Funciona; **ergonomia aberta** |
| Texto de gráfico escala com a largura (viewBox fixo) | **Aberto** |
| Altura de `@scrollarea` não é flexível | **Aberto** |

## 8. O que não foi feito (explícito)
* Baselines de B04–B10 nas cinco tecnologias concorrentes e, portanto, qualquer comparação de tokens/fidelidade/edição para esses cenários.
* Modo C (sistema reutilizável) completo; só há a medição de reutilização do B10.
* Execuções de geração por IA (frio/quente): nenhum modelo foi executado; o pacote independente está pronto (`reports/nextmd-ai-validation-package.zip`, briefs B01–B10, sem soluções), mas **sem resultados**.
* Contagem de tokens com o endpoint oficial da Anthropic (sem credenciais): só tokenizadores OpenAI e o legado rotulado.
* Responsividade de B04–B10 foi verificada por **ausência de overflow horizontal e presença do texto** nos três viewports e por inspeção visual de capturas selecionadas, não por comparação com referência.
