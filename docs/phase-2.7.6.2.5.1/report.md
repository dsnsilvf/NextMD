# Fase 2.7.6.2.5.1 — Fechamento do runtime de formulários

## Reprodução
1. **`@form` aninhado** (DOM, happy-dom): `<form>` dentro de `<form>` (HTML inválido, aviso do React); Enter/clique no interno executava a ação interna **e** a externa (estado `n=6` = 5 + 1).
2. **Defeito novo, encontrado ao testar em navegador real**: o sandbox do guest isolado não tem `allow-forms`. Em **Chromium e Firefox** o evento `submit` nativo nunca dispara, então o botão de envio e o Enter de **qualquer** `@form` ficavam inertes no modo isolado (WebKit não aplica a regra). Reproduzido: `tests/browser/form-runtime.test.ts` falhava em chromium e firefox (`Runs` ficava 0) e passava em webkit; o happy-dom não revelava isso.

## Correção (`packages/renderer-react/src/controls.tsx`)
- Envio **explícito e único em todos os motores**: o clique no botão cancela a ação nativa e executa `submit`/`reset`; Enter em campo de texto de uma linha (keydown) cancela o envio implícito nativo e executa `submit`. `valid`/`disabled`/`loading` aplicados em um só lugar. Botões do `<form>` externo mantêm `type=submit|reset` (contrato do teste de auditoria).
- **Semântica de aninhamento (documentada)**: o `@form` mais externo é o `<form>`; um `@form` dentro dele vira `<div role="group">` com `submit/reset/valid/disabled/loading` próprios. Enter e botões dele executam **somente** o submit mais interno, uma vez; `disabled` do externo também bloqueia o interno; o reset interno não toca campos externos.
- Diagnóstico `nested-form` mantido (warning), agora descrevendo a semântica e sugerindo um único `@form` ou `@column`.
- **Renderer legado** de `form` em `extra.tsx`: provado inalcançável (teste: `extraRenderers.form === defaultRenderers.form === controlRenderers.form`; layout/overlays não definem `form`; `controls.tsx` já era um superconjunto) e **removido**. O teste permanece como guarda.
- Documentação: regra de aninhamento em `docs/ai/src/modules/forms.md`; v2 regenerada. Rótulos padrão e i18n intocados.

## Testes
- `tests/form-nesting.test.tsx` (8): renderer único; um só `<form>` no DOM; interno/externo executam exatamente uma vez por interação (botão e Enter), validação interna bloqueando também o Enter, reset interno isolado, externo desabilitado bloqueia interno, diagnóstico; form comum (botão + Enter + valid + loading + reset, contando execuções); dois forms irmãos continuam `<form>`.
- `tests/browser/form-runtime.test.ts` (5 × 3 motores): DOM com um único form, inner/outer exatamente uma vez (com espera para detectar disparo tardio ou duplo), Enter inválido não executa nada, form comum, form desabilitado.
- Resultados: chromium 219/219; firefox 218 + 1 skip por desenho; webkit 218 + 1 skip por desenho (suíte `tests/browser` inteira). `vitest run`: 116 arquivos, 1615 testes verdes. `tsc --noEmit`: sem erros. Nenhum teste existente foi alterado.
- Orçamentos (KiB gz): host 248,9/260 · isolated 14,9/17 · guest 178,9/195 · worker 86,5/100 · untrusted 280,3/312 · trusted 257,1/270 · playground JS 684,3/750 · CSS 8,9/12. Core dentro de 4000 tokens (guarda passa).

## Compatibilidade
Formulários válidos mantêm rótulos, atributos `type`, gating e ações; em Chromium/Firefox isolados o envio, antes morto, passa a funcionar. Forms aninhados deixam de ser `<form>` (agora grupo) e deixam de disparar a ação externa. Enter em `combobox` continua tratado só pelo próprio controle. Artefatos de benchmark regravados pelos testes foram restaurados.

## Bloqueios
Nenhum.
