# Fase 2.7.6.3.3 — Confiabilidade do teclado em formulários (O1, O4)

## Mudança (só `packages/renderer-react/src/controls.tsx`)
- **O1 (IME):** Enter é ignorado quando `isComposing === true` **ou** `keyCode === 229` (o Enter que o WebKit entrega depois de `compositionend`, com `isComposing=false`). Mesma guarda no `@combobox` aberto: o Enter de confirmação do IME não escolhe mais uma opção.
- **Tecla segurada:** `repeat=true` não reenvia (a ação nativa continua cancelada). Antes, o auto-repeat executava N vezes, como o nativo; agora uma intenção = uma execução. Enters separados continuam sendo intenções separadas.
- **O4 (slider):** o `@slider` do renderer é `div[role=slider]`, não `input[type=range]`, e **não enviava** em nenhum motor (testado nos 3). O relato do O4 sobre o slider não se reproduz com este renderer; incluí `range` na lista de exclusão só como defesa, para `input range` cru.
- Sem mudança em sandbox, permissões, aninhamento, `valid`/`disabled`/`loading` (todos preservados e testados).

## Semântica definida (documentada em `docs/spec.md`)
Enter envia 1× apenas de campos de entrada de linha única (text, email, password, number…; checkbox/radio como antes). Nunca de textarea, slider, select/combobox, switch, botões ou outros controles; nunca durante composição IME; tecla segurada não reenvia; evento já tratado (`defaultPrevented`) é ignorado; em `@form` aninhado roda só o envio mais interno.

## Testes
- `tests/form-keyboard.test.tsx` (22): IME (isComposing, keyCode 229, Enter seguinte envia 1×, eventos de composição sozinhos, combobox), repeat, evento tratado, matriz de controles, gates, aninhado. 5 falham sem a correção.
- `tests/browser/form-runtime.test.ts` (+3 × 3 motores): IME sintético, repeat, textarea/slider. 2 falham sem a correção (Chromium).

## Resultados
vitest 122 arquivos / 1971 testes verdes; tsc 0 erros; orçamentos inalterados (host 249,0/260; guest 178,9/195; worker 86,7/100; playground JS 684,6/750). Navegadores (suíte `tests/browser` completa): chromium 222/222; firefox 221 + 1 skip por desenho; webkit 221 + 1 skip por desenho.

## Limitações de verificação
- **Composição é sintética:** eventos `KeyboardEvent` com `isComposing`/`keyCode` injetados. Nenhum IME real (japonês/chinês/coreano, Safari/macOS) foi exercitado, e `compositionstart/end` reais com a ordem de eventos do Safari não foram reproduzidos. A guarda `keyCode===229` segue o comportamento descrito do WebKit, não medido aqui.
- Teclados virtuais que reportam `keyCode 229` para Enter sem composição seriam ignorados; não observado, não testado.
- Enter no `@datepicker`/`@select` customizados segue o próprio controle (não envia); a matriz cobre os controles listados.
