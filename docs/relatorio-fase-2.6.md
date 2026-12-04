# Relatório final — NextMD Fase 2.6

**Classificação final: INCOMPLETE.** Há requisitos obrigatórios parciais (matriz em `docs/phase-2.6/traceability.md`) e o orçamento de bundle original não é respeitado (R24 BLOCKED). Nenhuma garantia de segurança absoluta é dada. Nada foi publicado, mesclado nem enviado ao remoto.

## 1. Resumo da implementação
* **Renderização isolada real** (`@nextmd/isolated`): runtime + renderer + estilos no guest dentro de `<iframe sandbox="allow-scripts">` (origem opaca, CSP `default-src 'none'` com nonce, `allow=""`, sem rede), canal `MessageChannel`, handshake, watchdog por heartbeat, terminação não cooperativa, limite de mensagens, resize mediado pelo host, suspensão/retomada, montagem preguiçosa e orçamento global de documentos vivos.
* **Protocolo validado em runtime nos dois sentidos** (versão, instância, sequência crescente, tipos fechados, limites de tamanho/profundidade/chaves, sem chaves de protótipo nem funções).
* **Capability Broker** (deny-by-default, escopo, concessão/negação rígida/revogação, rate limit, auditoria, cancelamento, ciclo de vida) e **Resource Broker** (https, URL absoluta, sem redirecionamento/credenciais, tipo/tamanho/quantidade/tempo, bloqueio de endereços privados).
* **Seguro por padrão (breaking)**: host sem `security` agora é `untrusted`; legado exige `legacyUnrestricted: true`.
* **Modos extend/replace/unstyled** com diferenças observáveis em Chromium; **alto contraste imposto pelo host**; **relatório de acessibilidade** (contraste estático, nomes acessíveis).
* **Geometria**: dash/caps/joins/miter, sombra limitada, clip e máscara por id, hit-testing/bbox/distância/coordenadas locais com orçamento, limites geométricos.
* **Slots tipados** (`@slot(name, required, accepts, max)` + `@fill`), `@anchor`, `opacity` em blocos de estilo, componentes permitidos nas superfícies (bug achado pelos exemplos).
* **Introspecção**: `host.schemas()`, `inspect()`, `inspectStyle(id)` (origens por camada), `inspectPrivileged(id)`.
* **Contratos da 3.0** (ids, escopos, envelopes versionados, snapshot) — apenas contratos.
* **Labs** (Theme, Surface, Geometry, Isolation), **14 exemplos + 2 temas externos + exemplo de uso**, fuzz, benchmarks, ADRs, spec §30, `docs/security/isolation.md`, modelo de ameaças v2.6.

## 2. Evidência de testes
* `npm run typecheck`: limpo. `npx vitest run`: **55 arquivos, 680 testes, 0 falhas** (inclui 28 testes em Chromium real, 33 de protocolo/brokers, fuzz). `npm audit --omit=dev`: 0 vulnerabilidades.
* `npm run build`: OK. `npm run check:bundle`: **FALHA** (R24).
* Fuzz: sementes 20261203 (padrão), 1, 777, 31337 com `FUZZ_RUNS=1500` sobre estilo/tema/variante, geometria, gramática de path: sem falhas. Prova ausência de falhas **nos geradores usados**, não segurança.

## 3. Achados durante a fase (corrigidos)
* Meus testes e exemplos da 2.5 usavam sintaxe errada (`bg = x`) e **passavam sem verificar nada** (vacuosos). Reescritos com sintaxe real e controles positivos (CSS gerado presente).
* Superfícies não permitiam `@component` (recurso ausente nos defaults) — corrigido.
* `unstyled` e `replace` eram indistinguíveis — `unstyled` agora remove métricas/tipografia.
* Guest isolado inicialmente sem CSS (Tailwind) — build do guest via Vite.
* Comportamento padrão inseguro (host sem `security`) — ver breaking change.

## 4. Desempenho (mesma máquina; 5 execuções × 30 chamadas, mediana das medianas; faixa min–max)
| célula | 2.5 | 2.6 |
|---|---|---|
| compile 200 cards estilizados | 3,06 (2,94–3,67) | 3,22 (3,02–3,62) |
| first resolve 200 cards | 1,99 (1,95–2,26) | 1,96 (1,94–2,26) |
| troca de tema 200 cards | 0,63 (0,59–0,67) | 0,62 (0,55–0,64) |
| geometria 500 círculos | 1,16 (1,11–1,20) | 1,24 (1,20–1,32) — **~+6 %**, faixas quase disjuntas, regressão provável |
| host.create+render+destroy ×40 | 21,9 | 22,4 |
Células só da 2.6: validação de 10k mensagens ≈ 2,1 ms; análise de acessibilidade 200 cards ≈ 0,3 ms. A célula "update" retornou 0,000 (cache) e não informa nada.
**Isolado (Chromium, 7 execuções):** criar→pronto ≈ 79 ms (76,8–82), 20 documentos simultâneos ≈ 1,27 s (≈ 63 ms cada: cada iframe interpreta o bundle de 691 KiB), 4 tarefas longas no host (máx 75 ms), heap do host 3,7 MiB. Teste de watchdog: guest em loop infinito foi terminado e o host manteve ~60 fps nessa execução (comportamento do Chromium, não garantia). Não foi medido: memória por instância isolada, tempo de quadro, GPU. Baseline 2.4 só nas células já existentes (`runtime-v2.4-final-run*.md`).
**Tokens** (`benchmarks/results/tokens.md`): tokenizers reais o200k/cl100k (gpt-tokenizer) e o legado do Claude; **não** há tokenizer dos modelos Claude atuais. Catálogos sob demanda: ex. dashboard ≈ 848 tokens vs completo ≈ 2895 (o200k).

## 5. Orçamento de bundle — conflito (NÃO alterado)
Revertido o aumento unilateral da 2.5 (budget original 361 411 B JS / 7 770 B CSS). Medido (gzip): chunk inicial 385 220 B (**+6,6 %** sobre o orçamento 2.4; +5 % = 379 482 B), CSS 8 247 B (+6,1 %); total agregado com o guest isolado (238 KB) e Labs (9 KB) = **640 642 B (+77 %)**. O guest é carregado sob demanda (lazy), mas o custo agregado existe e foi reportado. As funcionalidades obrigatórias da 2.5/2.6 (motor de estilo, layouts, geometria) explicam o crescimento do chunk inicial; não há evidência de que seja possível respeitar o orçamento sem remover funcionalidade. **Decisão necessária do responsável**: aprovar novo orçamento ou pedir otimização/divisão (não tentada além do lazy).

## 6. Compatibilidade
* **Breaking**: host sem `security` → `untrusted` (travado; eventos/recursos negados). Migração: `createHost({ legacyUnrestricted: true })` ou configurar `security.profile`. Testes não-segurança do repositório passaram a usar a opção explícita; testes que afirmavam o padrão antigo foram alterados para afirmar o novo padrão **e** o opt-out.
* Props de aparência atuam no próprio elemento (2.5); `opacity` agora aceito em `@style`; enums que colidem com funções (`round`) exigem aspas (`cap="round"`).
* Nenhuma API removida.

## 7. Decisões sem instrução explícita
ADR-2.6-1…8 em `docs/decisions.md` (iframe único em vez de Worker+renderer; brokers como autoridade; guest hostil; padrão seguro; semântica dos modos; slots no escopo do chamador; contratos 3.0 apenas; orçamento não alterado).

## 8. Trabalho remanescente (não minimizado)
Worker dedicado ao runtime (R03); Firefox e WebKit (browsers não instalados; baixar exigiria autorização) (R05/R21); `renderMode` explícito e revisão de caminhos do modo confiável (R06/R09); limites de explosão de variantes/cadeias de tokens (R10); `replace/unstyled` por extração de decoração em dados (R11); auditoria de props universais por componente (R12); contenção de overlays e acessibilidade de foco/teclado em navegador real (R13/R16); revisão do custo real das 5000 formas, API de transformação de coordenadas completa (R14); introspecção de orçamento/dependências reativas (R17); verificação manual dos Labs (R19); fuzz de layout, capability requests, referências de recursos, payloads de evento (R22); benchmarks de memória/quadro/GPU e tokenizer Claude atual (R23); decisão sobre o orçamento de bundle (R24); reescrita completa das especificações (R26). Regressão de ~6 % em geometria a investigar.

## 9. Git
Branch `phase-2.6-isolation` (a partir de `phase-2.5-styling`), commits pequenos por mudança coerente, working tree limpa após o último commit, **nada publicado nem mesclado**.
