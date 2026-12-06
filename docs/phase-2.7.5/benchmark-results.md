# Resultados do benchmark (Fase 2.7.5)

## Estágios 1–3 (modelo): NÃO EXECUTADOS
O plano exato (36 chamadas no estágio 1; estimativa ≈615 mil tokens de entrada e ≈14 mil de saída, rótulo ESTIMATIVA) está em `suite275-cli.ts --plan`. Aguarda autorização explícita do dono; o gate recusa a execução sem ela. Não há, portanto, afirmação de ganho de precisão em IA nesta fase.

## Estágio 0 — offline, 0 chamadas (docs/phase-2.7.5/data/offline-stage0.json)
**Tamanho da referência:** A 1.949 tok → gerada 6.409 tok (o200k; ×3,3). Custo real a pesar contra qualquer ganho.

**Replay das 24 respostas reais gravadas (configuração A-current da 2.7.4.2) no toolchain 2.7.5**
| | antes | agora |
|---|---|---|
| tarefa satisfeita | 21/24 | **23/24** |
| falhas silenciosas | 1 | **0** |
Viraram aprovadas: H3 #0 e #1 (`email.includes` agora existe). A falha restante (S6 #2, `cols=1, md.cols=2, lg.cols=4`) **agora tem diagnóstico** (`breakpoint-mobile-first`) com a reescrita correta. Nenhuma regressão. `fix --safe` não alterou nenhum desses 24 (não havia correção mecânica segura).

**Armadilhas conhecidas (17, de S1–S6, H1–H3 e R1–R6):** todas falham a verificação (por construção); **10** produzem diagnóstico, **7 são silenciosas** (omissões semânticas: acento usado como cor do texto, texto estático em vez de binding, colunas responsivas ausentes, botão nunca habilitado, busca sensível a caixa, lista estática, sem estilo). `fix --safe` reparou **0/17**.

**Leitura honesta:** o ganho verificável é (a) vocabulário/métodos que antes inexistiam, (b) erros que antes eram silenciosos agora falam, (c) posição e sugestão nos diagnósticos. O que nenhuma análise estática alcança — o modelo *esquecer* um requisito — permanece (7/17). O reparo seguro é útil para erro de digitação, não para erro de intenção. Prompts de reparo estruturados são **maiores** em caracteres que os brutos (ex.: 80–212 vs 28–58 por diagnóstico); o benefício esperado (menos rodadas) é hipótese a testar nos estágios 1/3.

Dry-run do pipeline completo com provedor falso (responde as referências): 36/36 chamadas simuladas, 12/12 por configuração — valida o encanamento, **não** é resultado de modelo.
