# Relatório final — NextMD Fase 2.4 (permissões seguras, eventos universais e movimento)

Este relatório descreve o que foi feito e o que **não** foi. O NextMD **não** é declarado completamente seguro: o modelo reduz e controla superfícies conhecidas, com evidência de testes, mas não oferece isolamento de processo e não substitui as responsabilidades da plataforma hospedeira (seção 11). Detalhes técnicos: `docs/security/permissions.md`, `docs/security/threat-model.md` (§3.9), `docs/decisions.md`, `docs/performance.md` (§7).

## 1. Funcionalidades implementadas

* **Modelo de permissões** separando Capability / Permission / Policy / Budget / Trust. A confiança nunca é definida pelo documento; negativa explícita do host sempre prevalece.
* **Permission Manager** (`@nextmd/core`): `render`, `state.write`, `events.local`, `events.external`, `animation`, `timer`, `media.play`, `resources.external`, `resources.attachment`, `overlay.viewport`. Reservadas e **indisponíveis** (sem funcionalidade criada): `storage`, `state.shared`, `navigation`, `clipboard.write`.
* **`@permissions`** (somente solicitação, nunca concessão) e **analisador estático de capacidades** (`capabilityAnalysis`, `getRequestedPermissions`), com chaves por escopo (`events.external:chat.send`, `resources.external:https://origem`) e marcação de valores dinâmicos.
* **Interaction Lock** (`locked`/`unlocked`/`manual`/`policy`); operações bloqueadas são descartadas e nunca reexecutadas.
* **SDK**: `createHost({ security: { profile, defaultPolicy, interactionLock, permissions, patches, requests }, onPermissionRequest, onSecurityViolation })` e `getPermissions`, `getRequestedPermissions`, `getSecurityState`, `lock`, `unlock`, `grant`, `revoke`, `revokeAll`, `requestPermissions`, `suspend`, `resume`, `destroy`.
* **Perfis** `preview`, `untrusted`, `trusted`, `custom`. Em configuração explícita, ausência de allowlist de eventos **bloqueia** (corrige o legado em que ausência liberava tudo).
* **Eventos universais** em todo componente visual, objeto `event` seguro (congelado, só dados), despachante com limite de taxa, coalescência, reentrância, profundidade e circuit breaker; `@events(...)` em nível de documento; teclado só com foco dentro do documento e nunca a partir de campos.
* **Movimento**: `transition`, `scale/rotate/dx/dy`, `@animation`/`@keyframe`/`animate=`, `@timeline` (Web Animations), tudo tipado, limitado e sujeito a `animation`, governor e *reduced motion*; o contêiner recorta (`overflow: clip`).
* **Agendador compartilhado e Resource Governor**: `@timer(fps, after, tick, timeout, enabled)`, `event.delta` em segundos, sem catch-up, limites por documento e globais.
* **Ciclo de vida** Locked/Active/Suspended/Unmounted/Destroyed; segurança de streaming e de patches (autorizações vinculadas à revisão/requisitos analisados).
* **ResourceManager integrado** às permissões; **Security lab** no playground usando as APIs reais; **10 exemplos de documento único**, sem JavaScript por exemplo (`examples/seg-01…09`, `examples/conversation/*`).

## 2. Modelo de permissões (resumo)

`efetivo = capacidade suportada ∩ política do host ∩ concessões ∩ lock/ciclo de vida ∩ orçamentos`. Negativa **rígida** (deny explícito, por permissão ou escopo, ou `revoke(p, {deny:true})`) sempre vence; `defaultPolicy:'deny'` e entradas omitidas do perfil são negativas **brandas** (o host pode conceder depois). Prompts só nascem de **gesto** (evento confiável `isTrusted`, janela de 100 ms); timers, lifecycle, animação, respostas tardias, streaming e patches não abrem prompt. Prompts são coalescidos, limitados por minuto, deduplicados enquanto há um aberto para o mesmo escopo, com *cooldown* após negativa.

## 3. Fronteiras de confiança

Autor (não confiável) → parser → validador → runtime (puro, sem I/O) → `Gate` → renderer → DOM. O documento só enxerga o `Gate` por valor, sem sintaxe que o nomeie; `SecurityController`, políticas, concessões, auditoria e UI de permissão pertencem ao host e ficam **fora** da árvore do documento. O perfil é escolhido pelo host, nunca pelo conteúdo.

## 4–5. Vulnerabilidades encontradas e correções

| # | Achado | Correção | Teste de regressão |
|---|---|---|---|
| 1 | Ausência de allowlist de eventos liberava todos os eventos externos | em `security` explícito, ausência = bloqueio | `gate*.test` |
| 2 | `@avatar(src=https://…)` criava `<img>` sem passar pelo ResourceManager (burlava lock e permissão) | avatar usa `useResource` | `adversarial` VULN-1 |
| 3 | `animate=constructor` / `ease="constructor"` resolviam via `Object.prototype` | busca por propriedade própria + tabela sem protótipo | VULN-2 |
| 4 | Movimento podia pintar fora da mensagem | raiz recorta quando há movimento | `adversarial` (limite visual) |
| 5 | Gesto de overlay era registrado para eventos não confiáveis | gesto só para evento confiável | `adversarial` (overlay) |
| 6 | Inundação de cliques empilhava até 4 prompts idênticos | deduplicação por permissão+escopo | `adversarial` (prompts) |
| 7 | **Referências sem esquema (`/api/x`, `logo.png`) eram tratadas como inline**: um documento bloqueado/sem permissão fazia o navegador do usuário fazer GET na **origem do host** (com cookies) via `@image`, `@avatar`, `![]()` — **achado pelo fuzzer** | classificadas e controladas como `resources.external` | VULN-3 |
| 8 | `revoke()` não tinha efeito em permissões liberadas por política | marcador de revogação exige nova concessão | `permissions.test` |
| — | Regressão de desempenho **minha** (first resolve +22 %), achada pelo benchmark e removida | índice de props por spec | benchmarks |

## 6. Evidências

* `npm run ci` (typecheck + testes + build + orçamento de bundle): **sucesso, 43 arquivos, 537 testes**.
* Novos testes: `tests/security/{permissions,gate,gate-dom,analyzer,events,scheduler,motion,lifecycle,examples,adversarial}.test.ts(x)`, `tests/fuzz/security.fuzz.test.tsx`.

## 7. Testes adversariais

24 casos locais e controlados (sem sistemas externos; resolvers em memória): autoautorização via interpretador (18 nomes/caminhos hostis), `@permissions` em qualquer posição e em patch, lock em todos os caminhos (cliques, teclado, submit, timers, emit, ciclo de vida), gestos forjados com `trustSyntheticEvents` desligado, spam/cooldown de prompts, 200 documentos × timers contra o teto global, timers que se alternam, enxurrada de eventos, animações infinitas, isolamento entre documentos (mesmo nome de animação/ids), captura de teclado (campo de senha), injeção por nomes/cores/ids/alvos, forma do objeto `event`.

## 8. Resultados de fuzz

Três propriedades (documento hostil bloqueado/sem concessão; documento concedido sob limites do governor; sequências aleatórias de lock/unlock/revoke/grant/suspend/resume/patch/tick/click). Executado com 4 sementes (20261203, 1, 777, 31337) a 600 execuções base: sem falhas finais. Durante o desenvolvimento o fuzzer encontrou o achado #7. Evidência de ausência de falhas **nos geradores usados**, não prova.

## 9. Benchmarks antes/depois (2.3 × 2.4, mesma máquina e sessão, intercalados, 3 execuções)

| célula | 2.3 | 2.4 |
|---|---|---|
| parse / compile 500 cards | 7,6 / 19,4 ms | 7,2 / 19,5 ms (igual) |
| first resolve 500 cards | 22,2–25,0 ms | 18,9–20,1 ms (mais rápido, por otimização) |
| service-orders first render (500) | 44–53 ms | 38–40 ms |
| patch por id (500 cards) | 10,6–11,6 ms | 11,4–11,7 ms (≈ +5 %) |
| `gate.check` | — | 46–66 ns (327 ns negado/ask) |
| análise estática 500 cards | — | 0,85 ms |
| clique processado | — | ≈ 4 µs, com ou sem segurança |

Detalhe e método em `docs/performance.md` §7.

## 10. Impacto em bundle e memória

* Bundle do playground (gzip): JS 331,5 → 361,4 KB (**+9,0 %**), CSS 7,4 → 7,8 KB; inclui o Security lab (~6 KB de fonte gzip) e os 10 exemplos (~3 KB). Orçamento elevado **deliberadamente** (falhou com +5 %). Parcela só da biblioteca não foi medida separadamente.
* Memória por instância renderizada: 58,3 → 62,2 KiB (**+6,7 %**); sem crescimento em 2000 ciclos de create/destroy (163–175 KiB, como em 2.3).

## 11. Limitações remanescentes, riscos residuais e responsabilidades do host

* **Sem isolamento de processo/realm**: interpretador e renderer rodam no JavaScript do host. Limites são por render/ação, **não** por tempo real.
* **Engano visual dentro da própria caixa** do documento continua possível; o host deve manter sender/horário/denúncia fora do `NextMDView`.
* **Texto de prompt é influenciável pelo atacante** (nomes de evento, hosts): o host deve exibi-lo como dado, com origem/evento exatos.
* **Resolvers (`attachment://`, `asset://`) e SSRF/DNS-rebinding são responsabilidade do adaptador do host**, não do core.
* **Modo legado** (sem opção `security`): tudo liberado e allowlist ausente = permitir tudo; mantido por compatibilidade e **inseguro para conteúdo de usuários** — o host deve sempre configurar um perfil.
* Host deve: escolher o perfil por conhecimento próprio do remetente, configurar allowlist de eventos com schemas e validar no servidor, renderizar prompts fora do documento, manter `trustSyntheticEvents` desligado, aplicar CSP (há um `<style data-nmd-keyframes>` de forma fixa), suspender/destruir documentos fora da tela.
* Canais laterais/temporização não tratados. Permissões reservadas não existem.
* Mudanças de comportamento intencionais: ver `permissions.md` §11 (legado × configurado, referências sem esquema, `<style>` de keyframes, `@timeline` único, unidades de `transition`, handlers `mount` não executam durante streaming/unmount/suspensão).
* Teste de orçamento de operações às vezes passa de 5 s sob carga paralela (isolado ≈ 1,9 s); não é regressão funcional, mas é um teste sensível a carga.

## 12. O que não foi verificado

* Execução real em Chromium dos novos recursos além da verificação manual do Security lab (calculadora bloqueada, perfil untrusted, fluxo de prompt com concessão escopada); keyframes/WAAPI com centenas de nós e custo de frame não medidos; o harness de stress de navegador da 2.3 não foi reexecutado.
* Comportamento de `isTrusted`, foco e teclado foi coberto em happy-dom e manualmente, não por suíte automatizada em navegador.
* Nenhuma garantia sobre dependências (React, markdown-it) além do que o CI já audita.
* Nada foi publicado nem enviado ao remoto.
