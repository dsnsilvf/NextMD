# Fase 2.7.6.2.1 — Consistência do catálogo de IA

Escopo: corrigir apenas RC1, RC2 e D1–D3 do `docs/phase-2.7.6.1/report.md`. Zero chamadas a modelos; parser, sintaxe e comportamento do runtime intocados; benchmarks históricos e fixtures intocados.

## 1. Snapshot para o A/B futuro
- `docs/phase-2.7.6.2.1/snapshot-before/` (49 arquivos) + `MANIFEST.json` com sha256 por arquivo.
- Commit de origem: `f4a3c21` (última mudança de produção: `8e8d236`). Tag git: `ai-reference-before-2.7.6.2.1`.
- Contém `llms.txt`, `catalog.generated.txt`, `guide.txt`, `v2/**`, fontes `docs/ai/src/**`, referências congeladas 2.7.4.2 e `host.catalog('full')` ao vivo.

## 2. Alterações
| Arquivo | Mudança |
|---|---|
| `packages/host/src/catalog.ts` | Frase universal agora diz **"EXCEPT Drawing shapes"** (removido "Any component also takes bg= border= w= h="). Assinaturas de formas derivadas do registro: `fill stroke strokeWidth opacity rotate` (quando a spec os tem) + props próprias; props comuns de forma (`dash cap join shadow clip mask animate z …`) saem de cada assinatura e vão para uma linha "Most shapes also take". Nova `authoringRules()` lê de `BREAKPOINTS`, `STYLE_PROP_LIST`, `METHODS`, `GLOBAL_FUNCTIONS`: regra de breakpoints (max-width, desktop-first), valores de `justify`/`items`, métodos e funções globais. |
| `docs/ai/catalog.generated.txt`, `llms.txt` | Regenerados (já estavam defasados em relação ao catálogo vivo: `badge variant`, `select placeholder`, `xlabel/ylabel/yscale`, `@listitem`, etc.). |
| `docs/ai/guide.txt` | Linha de props universais: exceção para formas de desenho. |
| `docs/ai/src/core-head.txt` | Ressincronizado com o `v2/core.txt` publicado (a fonte estava defasada); `justify`/`items` com valores; lista completa de funções globais (`lower`/`upper` são globais, `contains` não existe). |
| `scripts/gen-ai-v2.ts` (novo) | Gerador do v2 restaurado (versão do commit `71ba157`), saída configurável via `AI_V2_OUT`. Reproduz `core.txt`/módulos byte a byte; revelou que `v2/complete.txt` commitado estava defasado. |
| `docs/ai/v2/{core,complete}.txt` | Regenerados. |
| `README.md`, `docs/ai/README.md` | Ponteiro único para a referência mantida; pipeline e fontes de verdade documentados. |

## 3. Evidência antes/depois
- `@rect` na assinatura (antes): `@rect(x?, y?, width?, height?, radius=, cap=, join=, miterLimit=, shadow=, clip=, mask=, maskOpacity=)` — sem `fill/stroke`.
  Depois: `@rect(x?, y?, width?, height?, fill=, stroke=, strokeWidth=, opacity=, rotate=, radius=, click=)`.
- Frase universal: antes anunciava `bg= border= w= h=` para "qualquer componente" (o runtime emite `unknown-prop` em formas — claims C1, C2, C10 da 2.7.6.1, ainda reproduzidos como warnings, agora corretamente documentados como inválidos).
- Regras ausentes agora presentes: breakpoints (`lg ≤1280, md ≤1024, sm ≤640`, max-width) e exemplo `@grid(cols=4, md.cols=2, sm.cols=1)` (limpo a 800 px); `justify=start|center|end|between|around|evenly`; `items=start|center|end|stretch|baseline`; métodos de string/lista; funções globais completas.
- Tamanho: catálogo 9 009 → 10 145 B; `llms.txt` 16 390 → 17 607 B; `v2/core.txt` 11 134 → 11 370 B (teste de ≤4 000 tokens o200k continua passando).

## 4. Testes
- Novo `tests/catalog-consistency.test.ts` (15 testes): todo nome em assinatura existe no registro; formas listam `fill/stroke/strokeWidth/opacity` e nunca `bg/border/pad/rounded`; o runtime rejeita `bg/border` em forma e aceita `fill/stroke`; breakpoints, valores de `justify/items`, métodos e funções globais do catálogo e do core v2 igualam core/runtime; exemplo responsivo limpo e escada mobile-first diagnosticada; **drift**: `catalog.generated.txt` = `host.catalog('full')`, `llms.txt` = catálogo + guide, `v2/**` = saída do gerador; ponteiros do README.
- `npx vitest run`: **110 arquivos, 1519 testes, todos passando**. `tsc --noEmit`: limpo. `check:bundle`: todos os orçamentos ok (host 245,3 KiB de 260; o arquivo `bundle-budget-check.md` foi revertido para não alterar resultado histórico).
- **Uma expectativa alterada, declarada:** `tests/host.test.tsx` limite do tamanho do catálogo `9100 → 10200` (orçamento de tamanho, não de conteúdo; o crescimento vem exatamente das regras pedidas). Comentário no teste registra o motivo.

## 5. Pendências (fora do escopo, não tocadas)
- RC4: exemplos em prosa nos módulos; a frase de interpolação em string (`ai-docs.ts` ainda reporta 2 blocos "INVALID" em `modules/components-slots.txt` e `state-events.txt`, pré-existente); D4/D5/D9; `polygon` com string; bugs de hint.
- Prompts históricos congelados (`docs/phase-2.7.4.2/references/*`) mantêm as afirmações antigas por design (baseline).
- Analisador `doc-vs-runtime.mts` ainda marca `@text` (dois vocabulários fluxo/canvas) como "props desconhecidas": artefato do analisador, não do catálogo.
- `benchmarks/expressiveness/results/ai-docs.json` e `docs/phase-2.7.6.1/data/*` são gerados por scripts e foram restaurados via git após cada execução.
- `docs/phase-2.7.5/generated/ai-reference.txt` (gerador próprio, fixado por teste) não foi alterado; segue como terceira superfície, sem divergência detectada nas regras.
