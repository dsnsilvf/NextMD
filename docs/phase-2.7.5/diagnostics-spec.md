# Diagnósticos estruturados e protocolo de reparo (Milestone D)

## Relatório (`nextmd check <arq> --json`)
```json
{ "version": 1, "contentHash": "<16 hex>", "ok": true,
  "counts": { "error": 0, "warning": 1, "info": 0, "cascaded": 0 },
  "diagnostics": [ { "id": "unknown-prop@1:6", "code": "unknown-prop", "severity": "warning", "phase": "semantic",
      "message": "...", "hint": "Did you mean \"gap\"?", "range": {"start":{"line":1,"col":6},"end":{"line":1,"col":12}},
      "component": "box", "property": "gapp", "suggestion": "gap", "expected": "...", "cascade": false,
      "fixes": [ { "description": "rename \"gapp\" to \"gap\"", "safe": true, "edits": [ { "range": {...}, "text": "gap" } ] } ] } ] }
```
`contentHash` = sha256(fonte)[0:16]. Saída com código 1 se houver erro (fora de cascata).

## Reparo localizado (`nextmd fix <arq> --safe [--write]`)
* Só aplica correções com `safe: true` (hoje: `quoted-scalar`, renomeação por did-you-mean de `unknown-prop`, valor de enum/estilo por did-you-mean).
* **Staleness:** o relatório carrega o hash do conteúdo; `applyFixes` recusa (`StaleReportError`, exit 3) se o texto mudou.
* **Sem sobreposição:** edições sobrepostas são puladas e reportadas; aplicação de trás para frente.
* **Não piora:** se o resultado tem *mais* erros que o original, é descartado (`reverted`).
* Idempotente (aplicar de novo não muda nada). Correções sem edição mecânica (ex.: `breakpoint-mobile-first`) ficam como orientação (`safe:false`, sem edits).
* Sem `--safe` o comando recusa (exit 2).

## Redução de cascata
Se existe erro de sintaxe, os diagnósticos de fases posteriores recebem `cascade: true` e não entram em `counts` nem são consertados.

## Códigos novos/alterados na 2.7.5
`unknown-method`, `invalid-receiver`, `argument-count` (métodos), `interpolation-in-string`, `quoted-scalar` (antes `type-mismatch` *erro*), `breakpoint-mobile-first`. Diagnósticos de estilo (`bad-style-value`, `unknown-variant`…) agora têm **posição real** (antes todos apontavam 1:1 — `styleSpan` nunca era atribuído) e did-you-mean para enums.

## Limites
Sugestões vêm de distância de edição (≤3, ≤metade do nome); sem sugestão não há correção. Ausências semânticas (ex.: lista estática onde se pediu filtro) são invisíveis a qualquer análise estática — ver benchmark-results.md.
