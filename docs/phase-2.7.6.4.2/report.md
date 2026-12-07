# Fase 2.7.6.4.2 — Piloto v2 (executado, autorizado)

Execução autorizada por você via `claude` logado. Modelo `claude-sonnet-5-5`, protocolo `bench-protocol-2`, `core.txt` + módulos automáticos, 2 amostras × B02, B05, B08, B10, no máximo 2 reparos e 24 chamadas. Resultado bruto (prompts não são gravados; respostas e usos sim): `benchmarks/ai-harness/results/run-1796606618539.json` (arquivo novo; nenhum histórico alterado). Resumo: `docs/phase-2.7.6.4.2/data/pilot-summary.json`.

**Como o CLI foi chamado:** modo isolado novo (`--provider=cli-isolated`): sem ferramentas, sem MCP, sem skills, sem configurações de projeto, sem sessão salva e a partir de um diretório vazio (para a memória/CLAUDE.md do repositório não entrarem no prompt). O id do provedor no arquivo de resultado é `claude-cli:claude-sonnet-5-5:isolated`. Os argumentos do modo `cli` histórico não mudaram.

## 1. Resultado
| Célula | Rodadas | 1ª rodada | Final |
|---|---:|---|---|
| B02#0 | 1 | verified-success | verified-success |
| B02#1 | 2 | failed-validation (`link-blocked`) | verified-success |
| B05#0 | 1 | verified-success | verified-success |
| B05#1 | 1 | verified-success | verified-success |
| B08#0 | 1 | verified-success | verified-success |
| B08#1 | 1 | verified-success | verified-success |
| B10#0 | 2 | failed-validation (erro de sintaxe + avisos) | verified-success |
| B10#1 | 2 | failed-validation (aviso `unknown-icon`) | verified-success |
- **First-Pass Success: 5/8. Sucesso final: 8/8** (todas em ≤ 2 rodadas). First-Pass Clean (v1) também 5/8.
- **Nenhum caso exercitou o caminho novo "limpo mas com requisito faltando"**: as três falhas da 1ª rodada foram de validação. Portanto, neste piloto, v2 e v1 coincidem; o mecanismo de reparo por requisito está validado só offline (46 testes), não ao vivo.
- Todos os `verified-success` carregam os requisitos **não verificáveis** à parte (B02 2, B05 2, B08 3, B10 3; cobertura 70–75%).

## 2. O que as falhas mostraram (sinais de qualidade de documentação/diagnóstico, não tratados aqui)
- `@link(..., href="#")` (B02#1): o placeholder `#` é recusado como âncora (`link-blocked`: "must look like #id").
- `icon="list"` (B10#0 e B10#1): ícone fora do conjunto interno (≈ 30 nomes); o aviso lista os válidos.
- `click=a++; b = false` com `;` (B10#0): erro de sintaxe; ações múltiplas são uma lista `[a++, b = false]`.
Cada uma foi corrigida no reparo com os diagnósticos já existentes.

## 3. Uso de tokens e tempo: estimado × medido
| | Estimado (esperado) | Medido |
|---|---:|---:|
| Chamadas | 8–24 (esperado ≈ 20) | **11** |
| Tokens de entrada | ≈ 163 mil | **146 381** |
| Tokens de saída | ≈ 19 mil | **27 681** |
| Tempo | — | ≈ 4,3 min (soma das chamadas) |
Por cenário (entrada / saída medidas): B02 38 047 / 4 499; B05 27 041 / 5 615; B08 27 359 / 5 182; B10 53 934 / 12 385.
- **Chamadas abaixo do esperado**: 5 de 8 células acertaram de primeira (a estimativa assumia 100% de falha na 1ª rodada).
- **Entrada por chamada ≈ 5,7–6 mil tokens acima da estimativa** (ex.: B02 1ª chamada 12 391 contra 6 738): é o sistema padrão do próprio CLI (o modo isolado remove ferramentas, MCP, skills e memória, mas não o prompt-base do CLI). Esse custo fixo vale para toda chamada pelo CLI e **não existiria** pela API direta; parte dele é leitura de cache.
- **Saída acima do estimado (+44%)**: o `output_tokens` do CLI inclui raciocínio. Ex.: B02#0 gerou 1 595 caracteres de documento (≈ 450 tokens) e 1 781 tokens de saída.
- Pelo valor, aplique a tarifa do Sonnet 5.5 a esses totais (não calculei).

## 4. Validade e limitações
- n=2 por cenário: valida protocolo, harness e calibração; **não** estima taxas nem compara versões da documentação.
- Execução pelo CLI (não pela API): o prompt-base do CLI e o raciocínio adaptativo podem diferir de uma chamada direta; resultados por CLI e por API não devem ser misturados.
- Um único modelo, da mesma família que escreveu a documentação.
- Os 4 cenários não incluem B01, B06 e B09 (cobertura baixa ou lacunas conhecidas).

## 5. Próximos passos possíveis (nada executado)
1. Tratar os três achados da seção 2 (placeholder `#` em links, lista de ícones/mensagem, ação múltipla).
2. Rodada maior (n ≥ 5) para medir se o caminho de requisitos aparece e para comparar documentação antes/depois.
3. Decidir modelos adicionais e se a medição deve ser pela API.
