# Política de nomes (Fase 2.7.5)

**Decisão: nenhuma renomeação em produção.** A auditoria (Milestone A) não encontrou nomes *errados*; encontrou (1) apelidos declarados mas inertes — corrigidos — e (2) sombreamentos legítimos. Renomear quebraria documentos existentes sem ganho medido; o que melhora a geração por IA é diagnóstico e documentação, não novo vocabulário (a 2.7.4.2 mostrou Human = Compact = Atual em precisão).

## Regras vigentes (agora verificadas por teste)
1. **Um vocabulário oficial.** O nome canônico de uma propriedade de estilo é o curto do `STYLE_PROP_LIST` (`pad`, `bg`, `fg`, `rounded`, `ta`, `fs`, `place`, `m`, `font`).
2. **Apelidos longos são equivalentes, não dialeto.** `padding, margin, radius, textAlign, textColor, textSize, alignSelf, background, family` resolvem para a propriedade canônica no validador, no resolvedor e no renderer (HTML idêntico). Escrever os dois no mesmo elemento dá `duplicate-prop`.
3. **Propriedade própria vence universal.** Se um componente declara uma propriedade com o nome de uma universal ou de um apelido (ex.: `@button color`), a declaração do componente é a lida. Verificado em todos os 154 componentes (`tests/registry-audit.test.ts`).
4. **Vocabulários de domínio permanecem distintos.** `fill/stroke` (desenho) ≠ `bg/border` (caixa); `padding` do canvas (px) ≠ `pad` (escala); `@text` de fluxo ≠ `@text` de canvas. A distinção é documentada na referência gerada, não uniformizada.
5. **Nome novo exige:** doc de uma linha, tipo/enum no schema, exemplo validado e linha na referência gerada (o teste de deriva falha se faltar).

## Dados (docs/phase-2.7.5/data/audit-findings.json)
173 pares própria×universal em 27 nomes; os mais frequentes `gap` (24, mesma escala), `opacity/rotate/transition/z` (19 cada, mesma semântica redeclarada em formas de desenho), `shadow` (16), `animate` (15), `variant` (7, vocabulário próprio de botão/badge). Os que mudam o significado (`w/h` em `@canvas/@rect`, `bg`, `border`) estão listados na matriz de consistência e descritos na referência gerada.

## Não feito / adiado
Unificar `color` (acento) vs `fg` (texto) em `@button/@badge` e `w/h` vs `width/height` em desenho: mudaria o significado de documentos existentes. Fica como candidato para uma fase com ferramenta de migração (`fix --safe` já fornece o mecanismo de reescrita localizada).

## Atualização 2.7.5.1
Apelidos adicionados onde a semântica é idêntica e a compatibilidade se mantém: `w/h` → `width/height` em `@rect`, `@arrow` e `@node`; `fg`→`color` em `@icon` e `@text` do canvas (`fs`→`size`); `color`→`fg` no `@text` de fluxo. **Não unificados** (conceitos distintos): `color` (acento) de `@button/@badge` ≠ `fg`; `width/height` de `@image` ≠ `w/h` universais; `w/h` de `@canvas` passou a ser aceito na 2.7.5.1.1 (mesma semântica de `width/height`; os fixtures T02 do laboratório foram atualizados, resultados históricos intactos); um único lado (`@canvas(w=320)`) continua sem efeito e agora é avisado (`unsupported-prop`). `@avatar.w` / `@spinner.w` são sobrepostos por `size` (intencional).
