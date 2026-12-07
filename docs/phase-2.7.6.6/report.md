# Fase 2.7.6.6 — Atrito da linguagem, rodada 2 (evidência cruzada de dois modelos)

## 1. Resumo
- **O que mudou (L, aprovado):** `minw`/`minh` agora aceitam `"full"` (`100%`, sem herdar `fit-content`); ícones `list` e `menu` adicionados ao conjunto fechado (33 → 35 ícones).
- **O que mudou (D + R):** mensagens unificadas em `w`/`h`/`minw`/`maxw`/`minh`/`maxh` rejeitando `vh`/`vw`/`rem` com alternativas reais; `form-no-action` oferece também remover `resetText`/`submitText`; `core.txt` atualizado em tamanhos (L19) e contraste `{{ }}` × `+` (L9); addendum em `docs/decisions.md` e nota em `docs/spec.md`.
- **O que não mudou:** `vh`/`vw`/`rem` seguem inválidos, `"fit"`/`"auto"` seguem inválidos em `minw`/`minh`, hint de `interpolation-in-string` já correto (sem edição em `validate.ts`), `forms.md` já correto, segurança/gramática/harness/limites de bundle inalterados.
- **Arquivos extras/intocados:** `docs/phase-2.7.6.6/prompt-gemini.md` e `evidence-gemini-B02-round1.mdx2` intocados; nenhum arquivo não rastreado.
- **Verificação:** `typecheck` PASS; `vitest` **131/131** arquivos, **2152/2152** testes; `core.txt` = **3794** tokens o200k (≤ 4000); `check:bundle` verde; classificação das 50 gerações 2.7.3 e das 2 rodadas do piloto inalterada.

## 2. Por tarefa
- **Tarefa A — `minh`/`minw` (L + D + R):**
  - *Antes:* `minh="full"`, `minh="100vh"`, `minw="full"` → `warning:bad-style-value: minh|minw: must be px (0–4000) or a percentage`. Tabela antes: `w`/`h` aceitam `px/%/full/auto/fit`; `maxw`/`maxh` aceitam `px/%/full/fit`; `minw`/`minh` só `px/%`.
  - *Mudança:* `packages/core/src/style.ts:58-61,127-135` (`dim` ganha `fit?: boolean` para `minw`/`minh` usarem `{ full: true, fit: false }` sem herdar `fit-content`; sufixo único `NO_CSS_UNITS` nos 6 props); `docs/decisions.md:271-275`; `docs/spec.md:211`; `docs/ai/src/core-head.txt:19` → `docs/ai/v2/{core,complete}.txt` e `docs/components.md` regenerados.
  - *Verdade do texto novo:* `minw`/`minh` aceitam exatamente `px (0–4000)`, `%` e `"full"` (`100%`); `maxw`/`maxh` aceitam também `"fit"`; `w`/`h` aceitam `"auto"` e `"fit"`; `vh`/`vw`/`rem` são rejeitados pela regex de `dim`.
  - *Teste:* `tests/friction-round2.test.ts` (matriz 6 props × 8 valores provando delta exclusivo em `minw`/`minh × "full"`, HTML `min-width/min-height:100%`, `100vh` inválido e Gemini B02 limpo).
- **Tarefa B — `{{ }}` em string (D auditado + R):**
  - *Antes (evidência `run-1796668941171.json`):* 3 ocorrências — B10#0 L64 `@badge("{{ created }} created", color=teal)` [caso (a)], B10#0 L130 `@alert.info("Order #{{ selected }} selected.")` [caso (c)], B10#1 L125 `@alert.info("Selected order #{{ selected }}")` [caso (c)]; 0 casos (b).
  - *Camada D (sem mudança):* o hint atual (`"" + created + " created"`, `"Order #" + selected + " selected."`, `"Selected order #" + selected`) compila limpo e renderiza o valor exato nos 3 casos reais e chega a `warningsOf`; mantido inalterado.
  - *Camada R:* 7 ocorrências somadas nas rodadas 1 e 2 (todas em `@badge`/`@alert.info`) sustentam reforçar `docs/ai/src/core-head.txt:9` → `docs/ai/v2/{core,complete}.txt`: contrasta `"Hi {{ name }}"` ✗ → `@text("Hi " + name)`, `@badge("Items: " + n)` ✓ (verdadeiro e compatível com `tests/ai-reference.test.ts`).
  - *Teste:* `tests/friction-round2.test.ts` (bloco Task B: alerta, hint, substituição válida e presença em `warningsOf`).
- **Tarefa C — `form-no-action` (D):**
  - *Antes (B10#1 L133):* `@form(submit=notify = notify, submitText="Save", resetText="Cancel", valid=len(company) > 0)` → `warning:form-no-action` com hint `Add reset=<action> (e.g. reset=[name = ""])` (não sugeria remover `resetText`).
  - *Mudança:* `packages/runtime/src/validate.ts:424` → `Add reset=[...] (e.g. reset=[draft = ""]) or remove resetText` (e `Add submit=<action> (e.g. submit=n++) or remove submitText`). `code`, severidade e condição de disparo inalterados; `docs/ai/src/modules/forms.md:2` já descreve corretamente a regra (sem edição).
  - *Verdade do texto novo:* `reset=[draft = ""]` é sintaxe válida de ação de reset e remover `resetText`/`submitText` elimina o aviso sem criar botão indesejado.
  - *Teste:* `tests/friction-round2.test.ts` (bloco Task C) + `tests/form-authoring.test.tsx`.
- **Tarefa D — Ícones `list` e `menu` (L):**
  - *Sincronia e contagem:* `tests/icons.test.ts:7` garante paridade exata `[...ICON_NAMES].sort() == Object.keys(ICONS).sort()`; nenhum teste fixava a contagem `33`.
  - *Mudança:* `packages/canvas/src/icons.ts:35-36` e `packages/core/src/icons.ts:2` (adicionados ao final, sem reordenar):
    - `list`: `['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4 6h.01', 'M4 12h.01', 'M4 18h.01']` (3 marcadores circulares à esquerda com `strokeLinecap="round"` + 3 barras curtas).
    - `menu`: `['M4 6h16', 'M4 12h16', 'M4 18h16']` (3 barras horizontais largas, hambúrguer clássico). Visualmente distintos (marcadores + barras recuadas vs. barras cheias).
  - *Coerência:* `ICON_SUGGESTIONS` intocado (`ICON_SUGGESTIONS ⊆ ICON_NAMES` e lista proibida da 2.7.6.5.1 verdes); docs geradas verificadas via `gen-ai-v2.ts` e `gen-docs.ts`.
  - *Teste:* `tests/friction-round2.test.ts` (bloco Task D: paridade 35, SVGs distintos em `@glyph`, zero `unknown-icon` em `@button`/`@navitem`) + `tests/icons.test.ts`.

## 3. Evidência antes × depois (prompt de reparo, offline)
- **Pilot R2 `B02#1` (`run-1796668941171.json`):**
  - *Antes:* `warning:bad-style-value: minh: must be px (0–4000) or a percentage`
  - *Depois:* `warning:bad-style-value: minh: must be px (0–4000), a percentage or "full" (CSS units like vh/vw/rem are not supported; use "full", "100%" or px)`
- **Pilot R2 `B10#1` (`run-1796668941171.json`):**
  - *Antes:* `unknown-icon ("list")` | `interpolation-in-string ("Selected order #{{ selected }}")` | `form-no-action` (`Add reset=<action>...`) | `bad-style-value` (`minh=full`)
  - *Depois:* `unknown-icon` e `bad-style-value` **eliminados**; restam `interpolation-in-string` (hint inalterado) e `form-no-action` (`Add reset=[...] (e.g. reset=[draft = ""]) or remove resetText`).
- **Gemini B02 (`docs/phase-2.7.6.6/evidence-gemini-B02-round1.mdx2`):**
  - *Antes:* `warning:bad-style-value: minh: must be px (0–4000) or a percentage` (L16: `minh="full"`)
  - *Depois:* **0 diagnósticos** (aprovação limpa na primeira tentativa).

## 4. Tokens do core (`docs/ai/v2/core.txt`, o200k)
- **Antes:** 3749 · **Após A:** 3774 (+25) · **Após B (final):** 3794 (+45) · **Limite:** 4000 · **Margem:** 206 tokens.

## 5. Verificação
- `npm run typecheck`: PASS.
- `npx vitest run`: antes **130 arquivos / 2141 testes** → depois **131 arquivos / 2152 testes** (todos verdes; `packages/renderer-react` não foi alterado, logo `test:browsers` dispensado).
- **Classificação inalterada (offline):** `tests/ai-protocol.test.ts` (50 gerações 2.7.3), `tests/ai-pilot-calibration.test.ts`, `tests/harness-diagnostics.test.ts` e `tests/friction-round2.test.ts` (rodadas 1 e 2 do piloto = 16 células) confirmam `firstTryPass`, `cleanPass` e `firstPassSuccess` idênticos.
- **Testes existentes com texto atualizado (4 em `tests/friction-diagnostics.test.ts`):** (1–2) testes de `icon="list"` e `icon="menu"` atualizados para refletir que agora são ícones nativos (com cobertura de nomes proibidos sem equivalente mantida via `dashboard`/`security`); (3) prompt de reparo v2 trocou `icon="list"` por `icon="delete"` (`did you mean "trash"?`); (4) asserção de texto em B10#0/B10#1 atualizada para `not.toContain('Unknown icon "list"')`.

## 6. Propostas não implementadas e custo de bundle da Tarefa D
- **Bundle Tarefa D (`npx tsx scripts/check-bundle.ts`, sem elevar limites):**
  - Arquivos: `packages/canvas/src/icons.ts` **1969 → 2097 B** (+128 B brutos / **+40 B gz**); `packages/core/src/icons.ts` **555 → 569 B** (+14 B brutos / **+6 B gz**).
  - Unidades gz: `host` 249.6 → 249.7 KiB (lim. 260), `guest` 175.1 → 175.1 KiB (lim. 195), `worker` 87.3 → 87.4 KiB (lim. 100), `aggregate untrusted` 268.6 → 268.6 KiB (lim. 312), `aggregate trusted` 257.8 → 257.9 KiB (lim. 270). Tudo **ok**.
- **Propostas não implementadas:**
  - *Mais ícones comuns* (`bell`, `calendar`, `clock`, `download`, `upload`, `eye`, `info`, `alert`, `folder`, `link` — 10 ícones): custo estimado ~600 B brutos / ~200 B gz; risco baixo, porém aumenta superfície do catálogo e exige decisão explícita de escopo do conjunto fechado.
  - *Unidades CSS (`vh`/`vw`/`rem`):* risco alto de quebrar isolamento de superfície (em documentos embutidos em chat/iframe, `100vh` referencia a viewport da janela/iframe e não a altura do card/superfície) e de divergir do modelo de caixa em px/% (`ADR-2.7-03`).

## 7. Próximo passo
Repetir o piloto v2 (e o teste manual com Gemini) **apenas quando o usuário autorizar**; nenhuma chamada a IA externa foi executada nesta fase.
