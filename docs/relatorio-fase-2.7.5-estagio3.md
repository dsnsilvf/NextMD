# NextMD — Fase 2.7.5 — Relatório complementar: Estágio 3 (eficiência de reparo)

> Documento **independente**. Não altera nem se mistura com `docs/relatorio-fase-2.7.5.md` (Estágios 0 e 1). Executado com autorização do dono ("Faz o estágio 3"). Run-id `s275-3`; dados brutos em `benchmarks/ai-harness/results/suite275/s275-3/` (36 arquivos); driver `benchmarks/ai-harness/lab/stage3-275.ts`.

## 1. Pergunta
Dado um documento que falha por um motivo que o toolchain **diagnostica**, o diagnóstico **estruturado** (posição, código, mensagem, sugestão e correção candidata) leva o modelo a um documento correto **em uma única chamada de reparo** mais vezes do que a mesma informação como `código: mensagem` simples?

## 2. Desenho
* **Entradas fixas, sem primeira rodada de modelo:** 9 documentos defeituosos, cada um uma armadilha conhecida que gera diagnóstico — S1 vocabulário de caixa em forma de desenho; S2 `w/h` em canvas; S3 palavra CSS; S4 vocabulário de `@text` do canvas em fluxo; S5 `bind` a não-estado; H1 texto estático com binding inválido; H2 `bg` em formas; R1 escada mobile-first; R6 `{{ }}` em argumento string.
* **Dois braços**, mesmo prompt exceto o bloco de diagnósticos: **raw** = `código: mensagem | …`; **structured** = `linha:col código mensagem → sugestão [correção]`. Mesma referência (a gerada 2.7.5, 6.409 tokens), mesmo enunciado, mesmo documento defeituoso.
* 9 documentos × 2 braços × 2 amostras = **36 chamadas**, uma rodada de reparo cada; ordem intercalada; claude-sonnet-5-5, esforço médio, claude CLI (assinatura); parada após 3 falhas seguidas do provedor (não ocorreu). Sem `fix --safe` automático em nenhum braço (isolar o formato do diagnóstico).
* Verificação: a mesma da suíte (resultado funcional após interações), `taskSatisfied`; `clean` = sintaxe + semântica + sem avisos + tarefa.

## 3. Resultados
| braço | reparado em 1 chamada | IC 95% (Wilson) | limpo | entrada (total) | saída (total) | saída mediana/doc |
|---|---|---|---|---|---|---|
| raw | **17/18** | 74–99% | 17/18 | 390.239 | 1.334 | 64 |
| structured | **18/18** | 82–100% | 18/18 | 388.853 | 1.357 | 64,5 |

Por documento (amostra 0/1; 1 = reparado): todos `11` nos dois braços, exceto **S4 raw = `10`**. A única falha (raw, S4 #1) respondeu `@box(fg="#dc2626", weight=bold) { Alert }`: trocou o vocabulário mas colocou o texto como Markdown dentro de uma caixa em vez de `@text`, e a verificação exige o componente de texto — um erro de interpretação da tarefa, não de formato de diagnóstico.

## 4. Leitura honesta
1. **Efeito do formato: +1 documento (94% → 100%), estatisticamente indistinguível** (ICs quase totalmente sobrepostos; com 18 por braço não se detecta nada menor que ~30 pp). Não há evidência de que o diagnóstico estruturado repare melhor.
2. **Efeito teto:** com um diagnóstico que já nomeia o problema e uma referência que descreve o vocabulário correto, o modelo repara quase tudo em uma chamada nos dois formatos. A hipótese "estruturado reduz rodadas" não pôde ser testada porque quase não há rodadas a reduzir (16 dos 18 pares idênticos).
3. **Custo:** a entrada é praticamente igual (±0,4%) — dominada pela referência (~21 mil tokens por chamada com a sobrecarga do cliente); o bloco estruturado acrescenta ~4,7 mil caracteres no total (1,3%) e 23 tokens de saída. Sem diferença prática de custo.
4. **Escopo do que foi medido:** reparo de defeitos **diagnosticados**. Nada aqui diz respeito às falhas silenciosas (omissão de requisito; 7 de 17 armadilhas no Estágio 0), que não têm diagnóstico para formatar e continuam sendo o limite do toolchain.
5. **Validade:** 1 modelo, 1 esforço, defeitos semeados por nós (armadilhas já conhecidas e, em parte, documentadas na referência usada), 2 amostras por célula; defeitos "de laboratório" tendem a ser mais fáceis que os reais. Não mede eficiência em múltiplas rodadas.

## 5. Conclusão e consequência para as decisões
* O ganho observado da 2.7.5 em IA (Estágio 1, +33 pp indicativo) vem do **conteúdo da referência**, não do formato do diagnóstico — o Estágio 3 não contradiz nem reforça o formato estruturado: **empate técnico no teto**.
* O formato estruturado continua útil por razões que independem de precisão (consumo por máquina, `fix --safe` com hash, posições corretas), mas **não se justifica como alavanca de precisão** com base nestes dados.
* Próximo passo, se se quiser testar rodadas: partir de defeitos **reais** (saída de modelo da primeira rodada em cenários difíceis) e/ou de uma referência "core" menor, onde o diagnóstico precise carregar mais informação. O Estágio 2 (holdout) segue não executado.

## 6. Reprodução
`npx tsx benchmarks/ai-harness/lab/stage3-275.ts --plan` · `--dry-run` (provedor falso: 36/36, valida só o encanamento) · `--run --authorized="…" --run-id=… --max-calls=36`. Testes do repositório: 1.365 passando (sem alteração de código de produto neste estágio).
