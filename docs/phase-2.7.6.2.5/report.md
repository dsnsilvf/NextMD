# Fase 2.7.6.2.5 — Confiabilidade de autoria de formulários (D9)

## D9 original e achados reproduzidos
D9 (fase 2.7.6.1): `core.txt` mostrava `@form(submitText=(="Enviar"), resetText=(="Limpar"))` numa referência em inglês; os rótulos padrão são em português. Reproduzido: o registro tem `default: 'Enviar'/'Limpar'` e o gerador imprimia isso como se fosse o padrão desejável.

A investigação do comportamento de `@form` (sonda com interações reais em happy-dom) achou mais quatro armadilhas silenciosas dentro do escopo:

| # | Achado | Evidência | Correção |
|---|---|---|---|
| D9.1 | Rótulos padrão em português ensinados numa referência inglesa | `core.txt:68` | Gerador omite o default de `form.*Text`; regra explícita em `core` e `forms`; doc do registro avisa. Comportamento mantido (testes existentes exigem `Enviar`/`Limpar`). |
| D9.2 | `submitText`/`resetText` sem `submit`/`reset`: o botão nunca existe, sem aviso | sonda A | warning `form-no-action` com hint `submit=…` |
| D9.3 | `valid`/`loading` sem `submit` não fazem nada | sonda M | info `form-no-action` |
| D9.4 | `required=true` não bloqueia o envio (só asterisco + `aria-required`); doc não dizia | sonda C | regra documentada + info `required-not-enforced` (só quando há `submit` sem `valid`) |
| D9.5 | `@form` aninhado: HTML inválido e duplo envio com Enter (n=6) | sonda J | warning `nested-form` com hint `@column` |

Também documentado (comportamento já correto): `@button` simples dentro do form nunca envia; `disabled` desabilita campos e botões internos; `reset=` executa ação de estado; `loading` bloqueia reenvio.

## Alterações
- `packages/runtime/src/validate.ts`: 3 diagnósticos novos (acima). Nenhum é erro, então documentos existentes continuam compilando.
- `scripts/gen-ai-v2.ts`, `docs/ai/src/core-head.txt`, `docs/ai/src/modules/forms.md`, doc de `submitText`/`resetText` em `components/src/extra.ts`; documentação v2 regenerada.
- Sem mudança de renderer nem de padrões em tempo de execução.

## Testes (`tests/form-authoring.test.tsx`, 13)
Interações reais com `userEvent`: envio por botão e por Enter, `valid` bloqueando ambos, `error=` exibido, exemplo do módulo (envia e limpa), `required` não bloqueia, botão simples não envia, `disabled`/`loading` (resposta libera), `reset`, tipos de `input`, rótulos padrão vs explícitos, os 3 diagnósticos novos, ausência de `Enviar`/`Limpar` nas assinaturas, e todos os blocos `mdx2` de `forms.txt`/`core.txt` sem erro nem aviso.

## Resultados
- `vitest run`: 115 arquivos, 1607 testes verdes (nenhum teste enfraquecido).
- `tsc --noEmit`: sem erros.
- Core ≤ 4000 tokens o200k (guarda `ai-reference.test.ts` passa).
- Orçamentos (KiB gz): host 248,7/260 · isolated 14,9/17 · guest 178,6/195 · worker 86,5/100 · untrusted 280,0/312 · trusted 256,9/270 · playground JS 683,8/750 · CSS 8,9/12. Nenhum limite alterado.

## Compatibilidade
Sem alteração de comportamento em execução. Documentos que usavam `submitText` sem `submit`, `@form` aninhado ou `valid`/`loading` sem `submit` passam a receber diagnósticos (warning/info), nunca erro.

## Pendências
- Os rótulos padrão continuam em português (mudar para i18n quebraria testes e contrato existentes); a decisão de localizá-los fica para uma fase própria.
- O renderer legado `form` em `renderer-react/src/extra.tsx` é sobrescrito por `controls.tsx` (código morto); não foi removido por estar fora do escopo.
- Impacto na taxa de acerto da IA não medido (benchmark ao vivo não foi iniciado, como pedido).
