# Fase 2.7.5.1 — Conclusão da auditoria semântica

Escopo: fechar a auditoria deixada pela 2.7.5, sem novos recursos, componentes, sintaxe ou mudança de arquitetura. **Zero chamadas a modelo; o benchmark de IA não foi alterado.**

## 1. Achados antes / depois

| | Antes (2.7.5) | Depois (2.7.5.1) |
|---|---|---|
| Achados pendentes | 77 (76 “sem efeito observável” + 1 “obrigatória só nomeada”) | **77 classificados individualmente, 0 sem classe** |
| Sondas sobre `x` (`canvas:text`, `icon`) | 2 “a revisar” | explicadas: artefato da sonda (o placeholder obrigatório caía no 1º posicional); sondas agora passam obrigatórias por nome |
| Sondas | 2.332 | 2.310 genéricas + 22 contextuais = **2.332 contabilizadas** (4.118 contando o 2º valor/contexto) |

**Por que 2.332 → 2.310.** As 22 sondas de diferença são as de `style`/`variant` (universais), que não têm amostra genérica: antes eram contadas como sonda; agora exigem uma declaração (`@style`/`@variant`) e rodam na passada contextual. O total contabilizado é igual (teste `registry-audit`).

Classificação dos 77: **Context-dependent 38 · Insufficient test coverage 23 · Intentional 10 · Actual implementation defect 5 · Dead/unsupported 1.** Lista completa, com razão, evidência, ação e teste: `docs/phase-2.7.5.1/data/pending-findings.json`.

## 2. Defeitos confirmados e correções

| Defeito | Correção | Teste |
|---|---|---|
| `chart.scatter` ignorava `grid=false` e `axes=false` | `charts.tsx` | `tests/audit-fixes.test.tsx` |
| `chart.radar` ignorava `grid`, `axes` e `tooltip=false` | `charts.tsx` | idem |
| `@chip color=` sobrepunha `sx` (cor inline vencia a regra de classe) | `controls.tsx`: tint só quando o usuário não definiu cor/fundo/borda | idem (strings de estilo cruas) |
| `@outlet` aceitava `home` e props universais em silêncio | `resolve.ts`: aviso `unsupported-prop` | idem |
| `@outlet home` nunca foi lido | doc do registro: “não implementado”; **removê-lo seria quebra** → fica para fase de depreciação | idem |

Verificação: 9 dos 12 testes de regressão falham no código anterior (3 são controles).

## 3. Auditoria estendida (`tests/semantic-audit.test.tsx`, 39 casos, todos passam)

Tema/estilo, eventos, bindings, resolução responsiva (breakpoints max-width, superfície arredondada a 8 px) e precedência (inline > `sx` > variante > estilo > tema), verificados em comportamento real (happy-dom; e Chromium real em `tests/browser/style-application.test.ts`, com `NMD_BROWSER=chromium`). Varredura de **toda prop de estilo × todo componente**: nenhuma declaração válida é ignorada em silêncio, exceto as já **diagnosticadas** (partes de tabela, `@outlet`) ou de geometria própria (`avatar.w`, `spinner.w` sobrepostos por `size` — intencional, documentado).

## 4. Nomes

Unificados (semântica idêntica, retrocompatível, via `ComponentSpec.aliases`): `w/h`→`width/height` em `@rect`, `@arrow`, `@node`; `fg`→`color` em `@icon` e `@text` do canvas (`fs`→`size`); `color`→`fg` no `@text` de fluxo.

Preservados como distintos: `color` (acento) de `@button/@badge` ≠ `fg`; `width/height` de `@image` ≠ `w/h` universais.

**Bloqueio documentado — `w/h` em `@canvas`:** manter diagnosticado. Aceitá-lo tornaria inócuo o trap T02 do laboratório 2.7.4 (`benchmarks/ai-harness/lab`) e o teste de diagnóstico dedicado; como o benchmark não pode ser alterado nesta fase, o alias foi retirado (tentado e revertido; testes pinam o comportamento). Reavaliar quando o laboratório puder ser atualizado.

## 5. Diferenças intencionais preservadas

`scatter/radar/bar.markers` e `donut/pie.grid/axes/markers` (opções do esquema de séries compartilhado, sem camada correspondente); `link.href` obrigatório e só nomeado; `theme.scheme` (visível só no modo escuro); `timeline.play`, `video.controls`, `image.lazy`, `rating.clearable`, `timer.enabled` (dependem de contexto/tempo/política; cobertos por EV4/EV5 e testes).

## 6. Pendências / bloqueios

* **264 propriedades** continuam “sem efeito visível” em documento mínimo (desenho 121, gráficos 68, demais 75). Não são os 77 e **não foram classificadas como defeito**: o motivo mais comum é a sonda mínima não ter pré-condição (traço base, segunda forma, máscara, dados); tentativa de pré-condição genérica para desenho não alterou a contagem. Reportado honestamente como limitação da sonda; refinar por componente é trabalho de uma fase futura.
* `@outlet home`: remoção adiada (quebra).
* `w/h` em `@canvas`: ver §4.

## 7. Testes

Suíte completa: **108 arquivos, 1.421 testes, todos passam**. `tsc --noEmit`: limpo. Auditoria: 5,4 s (era >10 min: sondas de `@timer` mantinham o processo vivo; corrigido com `runtime.destroy()` por execução).

## 8. Arquivos modificados

* Produção: `packages/components/src/{index,extra,layout}.ts`, `packages/renderer-react/src/{charts,controls}.tsx`, `packages/runtime/src/resolve.ts`.
* Auditoria/testes: `scripts/audit-registry.ts`, `tests/{registry-audit.test.ts,semantic-audit.test.tsx,audit-fixes.test.tsx}`, `tests/browser/style-application.test.ts`.
* Gerados/docs: `docs/phase-2.7.5/{consistency-matrix.md,component-audit.md,naming-policy.md,data/*.json}`, `docs/components.md`, `docs/phase-2.7.5.1/data/{pending-before,pending-findings,semantic-audit}.json`.

## 9. Compatibilidade e desempenho

Compatibilidade: todo documento válido continua válido; só se **aceitam** mais nomes (aliases) e se **emitem avisos** novos (`@outlet`). Mudança visual intencional: gráficos `scatter/radar` passam a respeitar flags documentadas (antes ignoradas); `@chip` respeita `sx`. Sem regressão de segurança conhecida (R12 universal-props passa). Desempenho: auditoria ≈100× mais rápida; sem impacto em runtime/render.

Matriz de consistência regenerada da implementação final: `docs/phase-2.7.5/consistency-matrix.md`. Resultados legíveis por máquina: `docs/phase-2.7.5/data/audit-findings.json`, `docs/phase-2.7.5.1/data/`.
