# Resultados do benchmark (Fase 2.7.5)

## Estágio 1 (modelo) — EXECUTADO, 36 chamadas (autorizado pelo dono: "Roda aí")
claude-sonnet-5-5, esforço médio, claude CLI (assinatura), run-id `s275-1` (dados: `benchmarks/ai-harness/results/suite275/s275-1/`). 6 cenários × 3 configurações × 2 amostras, sem rodada de reparo, 36/36 chamadas, sem falha de provedor.

| configuração | tarefa satisfeita | IC 95% (Wilson) | semântica válida | tokens de entrada (total) | saída (total) |
|---|---|---|---|---|---|
| A baseline (referência 2.7.4.2) | **8/12** | 39–86% | 9/12 | 178.608 | 2.463 |
| B só-docs (referência gerada 2.7.5) | **12/12** | 76–100% | 12/12 | 255.843 | 1.651 |
| C 2.7.5 (B + diagnóstico estruturado + `fix --safe`) | **11/12** | 65–99% | 12/12 | 255.850 | 1.752 |

Por cenário (amostra 0/1; 1 = passou): R1 A 10 · B 11 · C 11; R2 A 00 · B 11 · C 10; R3 11/11/11; R4 A 10 · B 11 · C 11; R5 11/11/11; R6 11/11/11.

**As 4 falhas de A** (todas previstas pelo que a 2.7.5 corrige): R1 usou a escada mobile-first (`cols=1, md.cols=2, lg.cols=3`; agora com aviso `breakpoint-mobile-first`); R2 ×2 inventou `contains(lower(n), lower(q))` (inexistente; a referência antiga não listava métodos); R4 usou `email.contains("@")` (inexistente).

**A falha de C (R2 #1) expôs um defeito de produto**, não um erro do modelo: `@list { @for … { @listitem(x) } }` renderizava vazio **sem diagnóstico** (o corpo era tratado como dado de texto porque só filhos diretos contavam como nós). Corrigido depois da rodada (`resolve.ts`, `tests/literals.test.ts`); reavaliar o mesmo documento gravado com o runtime corrigido dá **aprovado**. O resultado registrado acima **não foi alterado**.

### Leitura honesta
* **B − A = +33 pp (8→12 de 12)**: efeito do conteúdo da referência (métodos e regra max-width documentados), **confundido com o tamanho** (×3,3 mais tokens; entrada total +43%). Os ICs se sobrepõem (39–86 vs 76–100); com n=12 é indicativo, não conclusivo.
* **C − B = −1 documento**: nenhuma evidência de ganho do toolchain de diagnóstico/reparo neste estágio, e **não era possível haver**: sem rodada de reparo (Estágio 3) o diagnóstico estruturado não é consumido, e `fix --safe` aplicou **0** correções em 12 documentos (nenhum erro de digitação). A diferença C−B é o defeito acima (ruído de amostragem sobre um bug real).
* Saída menor com a referência gerada (mediana 116–131 vs 189 tokens/documento): menos tentativas verbosas; mas entrada maior.
* Limites: 1 modelo, 1 esforço, 2 amostras por célula, cenários escritos por nós; A roda sobre o runtime novo (favorece A).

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
