# Fase 2.7.6.3.2 — Validação de `@scrollarea.direction` (D10)

## Verificação (antes)
- **Registro** (`components/src/layout.ts`): `direction` era `string` com doc “y | x | both”.
- **Renderer** (`renderer-react/src/layout.tsx:75`): só `x` → `overflow-x-auto` e `both` → `overflow-auto`; **qualquer outro valor** → `overflow-y-auto`.
- **Validador**: sem enum, nada a checar. Reproduzido: `@scrollarea(direction="z")` limpo, renderizado como `y`.
Valores suportados de fato: `y` (padrão), `x`, `both`.

## Correção
- `direction` passou a `enum` `y | x | both`, padrão `y` (mesmo helper `e()` dos demais enums). Nenhuma mudança no renderer nem no parser.
- Diagnósticos (agora herdados do esquema): valor literal inválido → erro `invalid-value` “must be one of: y, x, both”, com “Did you mean …” quando há aproximação (`"z"`/`""`/`7`/`"X"`); valor vindo de estado/expressão e inválido em execução → `bad-prop` com a correção. O componente continua renderizando como `y`, como antes.
- Documentos válidos preservados: `y`, `x`, `both` (citados ou bare), omitido, e expressões que resultam em valor válido (`d`, `w ? "x" : "y"`) seguem limpos e idênticos.
- Documentação regenerada: `core.txt`/`complete.txt`/`modules/layout.txt` (`direction=y|x|both(="y")`), `components.md`, `docs/phase-2.7.5/generated/*` (arquivo fixado por teste de deriva). `catalog.generated.txt`/`llms.txt` não mudaram (não listam valores).

## Testes (`tests/scrollarea-direction.test.tsx`, 16)
Esquema (enum, valores, padrão) e docs geradas; renderização dos 6 casos válidos (classe CSS correta, sem diagnóstico); 6 inválidos (`"z"`, `z`, `"X"`, `""`, `7`, `"horizontal"`) com erro e correção, ainda renderizando `y`; dinâmicos: estado e ternário válidos, mudança de estado em tempo real, estado inválido reportado em execução.
Limite conhecido, inerente à avaliação dinâmica: um ramo de ternário **não tomado** com valor inválido (`w ? "x" : "q"` com `w=true`) só é diagnosticado quando executado.

## Resultados
- `vitest run`: 118 arquivos, **1637 testes verdes** (inclui guardas de deriva, Core ≤ 4000 tokens e `residual-audit`); `tsc --noEmit`: 0 erros.
- Navegadores reais (`tests/browser`): chromium 219/219; firefox 218 + 1 skip por desenho; webkit 218 + 1 skip por desenho.
- Orçamentos (KiB gz) sem alteração material: host 248,9/260 · isolated 14,9/17 · guest 178,9/195 · worker 86,5/100 · playground JS 684,4/750.
- Geradores reexecutados: sem diff além do esperado. Artefatos de benchmark restaurados.

## Observação (fora do escopo, não alterada)
`@navigation.direction` (`column | row`) segue como `string` livre com o mesmo padrão de falha silenciosa; não faz parte do D10.
