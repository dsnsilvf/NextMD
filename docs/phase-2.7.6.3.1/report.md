# Fase 2.7.6.3.1 — Fechamento da documentação (D5 e O2)

## Causa-raiz
**D5 — o achado da auditoria 2.7.6.3 estava incorreto quanto ao `catalog.generated.txt`.** O arquivo atual diz “a bare word is an enum value or palette name … otherwise a variable reference … a state with that name wins” e é byte a byte igual a `host.catalog('full')` (teste existente). A frase “bare words are strings” foi removida na 2.7.6.2.2.1 (`8926699`). A auditoria copiou a nota de pendência da 2.7.6.2.2, anterior a essa correção, sem reconferir o arquivo — erro de verificação, não regressão nem artefato velho.
Porém a investigação achou um **resíduo real em outra superfície vigente**: `docs/spec.md` dizia que, em propriedades `string`, `color`, **`enum`** ou `url`, um identificador desconhecido é a string de mesmo nome. Para `enum` isso é falso (ADR-2.7-02): valor declarado é sempre o literal; qualquer outro identificador é referência a estado (`@input(type=foo)` → erro `invalid-value`). Medido no runtime atual.

**O2 — artefato velho.** `docs/components.md` não foi regenerado depois que a 2.7.6.2.5 acrescentou o aviso “default is Portuguese” ao registro de `submitText`/`resetText`; nenhum teste cobria `gen-docs`.

## Correções (somente documentação e gerador)
- `docs/spec.md`: parágrafo “Bare words” reescrito (string/color/url: nome próprio, estado vence; enum: valor declarado ou referência a estado; várias palavras/`a-b`/`[a, b]` são expressões; entre aspas em chamadas).
- `docs/components.md` regenerado (2 linhas); `docs/functions.md` sem mudança.
- `scripts/gen-docs.ts`: variável `DOCS_OUT` para redirecionar a saída (usada pela guarda de deriva); comportamento padrão idêntico.
- Nenhuma mudança em parser/runtime/componentes. Prompts congelados e benchmarks intocados.

## Salvaguardas (`tests/docs-drift.test.ts`, 6 testes)
1. `components.md`/`functions.md` precisam ser idênticos ao que `gen-docs` produz (falha com “run npm run docs”).
2. O texto do registro de `@form` chega a `components.md`.
3. Nenhum documento **vigente** (README, spec, decisions, components/functions, todo `docs/ai/**`) pode afirmar que bare words são strings/“só nomes/enums” (varredura de todas as superfícies, não só catálogo e Core).
4. As quatro superfícies que enunciam a regra (`llms`, `catalog.generated`, `v2/core`, `v2/complete`) contêm os mesmos fatos.
5. `spec.md` contém a regra correta e não a antiga.
6. Essas frases são verdadeiras no runtime (executa `@badge(Hello)`, estado vencendo, paleta, enum vs. estado, enum inválido).
Verificação negativa: com `components.md` antigo e a frase “Bare words are strings.” acrescentada a um módulo, 3 testes falharam; revertido.

## Resultados
- Regerar `gen-docs`, `gen-ai-v2` e `gen-ai-reference`: **sem diff inesperado** (só o `components.md` já corrigido).
- `vitest run`: 117 arquivos, **1621 testes verdes**; `tsc --noEmit`: 0 erros.
- Orçamentos (KiB gz) inalterados: host 248,9/260 · isolated 14,9/17 · guest 178,9/195 · worker 86,5/100 · playground JS 684,3/750. Core ≤ 4000 tokens (guarda passa).

## Pendências
Nenhuma no escopo. O relatório 2.7.6.3 (D5 “I”, `catalog.generated.txt` “mantém…”) fica como registro histórico; esta fase o corrige: D5 e O2 resolvidos.
