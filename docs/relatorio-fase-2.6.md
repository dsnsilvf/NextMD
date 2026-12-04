# Relatório final — NextMD Fase 2.6 (Runtime Isolation, Security Architecture & Specification Completion)

**Classificação final (aceite final): COMPLETE para o escopo de engenharia verificável, com uma exceção declarada: R23 permanece PARCIAL por limitações externas (memória não comprovadamente limitada no Firefox/WebKit; contagem oficial de tokens exige chave de API).** Verificação com tecnologias assistivas: PENDENTE (externa). Auditoria independente: NÃO realizada (release gate).

Não há afirmação de segurança absoluta. O NextMD reduz e controla superfícies conhecidas, com evidência reproduzível; a fronteira real é a do navegador. Detalhes: `docs/security/isolation.md`, `docs/security/threat-model-2.6.md`, `docs/phase-2.6/adversarial-review.md` (revisão interna, **não** auditoria independente), `docs/phase-2.6/traceability.md`.

## 1. Resumo da implementação
* **Worker dedicado** (ADR-2.6-9): parser, compilador, runtime, estado, resolução de estilo, eventos, patches e limites rodam num Worker blob **dentro** do iframe sandbox (origem opaca, CSP `connect-src 'none'`, `worker-src blob:`). O shell só renderiza uma árvore validada com stubs de função. O host mata o iframe sem cooperação; o shell mata um Worker que não responde e mostra aviso. Nenhuma política foi relaxada; o Worker não tem rede (teste com controle positivo, 3 motores).
* **Modo seguro por padrão** (ADR-2.6-11): host sem `security` ⇒ `untrusted`; `NextMDView` recusa `untrusted-in-realm` salvo `allowUnisolated`; `renderMode: 'static' | 'trusted'` explícito; `legacyUnrestricted` obsoleto (aviso único); documentos/temas/componentes nunca escolhem privilégio.
* **Integração de referência para mensageria** (`createMessagingSurface`): cromo do host (autor, hora, denunciar, desbloquear) fora do iframe, views preguiçosas sob orçamento global, bloqueadas até o clique do host, eventos só da allowlist. Sem especificidades de produto.
* **Resource Broker unificado** (ADR-2.6-10) em `@nextmd/core`, usado pelo modo isolado e opcionalmente pelo in-realm (`resourceBroker` → `blob:`).
* **Limites de estilo**: cadeia de tokens ≤16, camadas por elemento ≤64 (DAG com visitados), definições ≤600, temas ≤20, tokens ≤500. Taxonomia de limites (ADR-2.6-13).
* **Geometria, slots, a11y, introspecção, contratos 3.0, labs, 14 exemplos**: como antes, mais overlays/foco/teclado/aria verificados em navegador real e testes automatizados dos labs.
* **Suítes novas**: navegadores (3 motores), exaustão de recursos (individual + combinada), fuzz de layouts/capabilities/recursos/protocolo/payloads e **fuzz do protocolo contra guest real**, smoke de mutação (7 guardas), benchmarks por motor/modo.

## 2. Resultados nos três navegadores
Playwright 1.65.2: Chromium 1248, Firefox 1572, WebKit 2388. Suíte `npm run test:browsers` (tests/browser: isolamento, protocolo hostil, Worker, 14 exemplos, ciclo de vida/escala, mensageria, a11y/foco/overlay, fuzz de protocolo, exaustão). Resultado do CI final na seção 9.
* **Diferença de motores (medida):** Chromium isola um iframe em loop (host 17 ms de pior quadro); **Firefox e WebKit não** (host congelado ≈2,5 s). Worker em loop: host segue renderizando nos três (333/333/344 quadros em 5,5 s). Por isso o Worker foi necessário (evidência: `benchmarks/results/shell-freeze.md`; um resultado de 60 fps no Chromium sozinho esconderia o problema).
* WebKit exigiu stubs de ICU/libxml/libjxl neste ambiente (CachyOS, sem root): contorno de ambiente, não de produto.

## 3. Fuzzing
Sementes 1, 777, 31337, 20261203, 20261204 com `FUZZ_RUNS=1500`: 5 arquivos / 23 testes sem falhas após as correções. Propriedades com oráculo e controle positivo (a execução comprova que o recurso foi alcançado): layouts aninhados hostis; pedidos de capability (sucesso ⇔ conhecido ∧ válido ∧ ciclo de vida ativo ∧ concedido ∧ dentro da taxa); referências de recurso contra o parser de URL como oráculo; mensagens de protocolo; estilo/tema/geometria/path; protocolo contra guest real (tempestade de 400 mensagens + 5 MB + objeto de 3000 níveis ⇒ encerramento fail-closed, host intacto).
**Bugs reais achados pelo fuzz e corrigidos:** (1) `{ toString: false }` em prop de movimento derrubava o resolver (`String()` lançava) — regressão em `tests/regressions-fuzz.test.tsx`; (2) round-trip do printer quebrava com markdown indentado após diretiva (preexistente desde a 2.5; confirmado no worktree da 2.5); (3) oráculo do fuzz de segurança estava defasado (rejeitava a folha de estilo tipada da 2.5) — agora valida a gramática da folha. Evidência de ausência de falhas **para estes geradores**, não prova.

## 4. Decisão do Worker (justificada)
Ver ADR-2.6-9. Custo: +≈87 KiB gz e serialização por atualização de árvore. Benefício comprovado: o host não congela por interpretador em loop em nenhum motor. **Risco residual:** o renderer (thread principal do shell) só é limitado por limites determinísticos de árvore/geometria; shell comprometido ou patológico ainda pode travar o host no Firefox/WebKit até o iframe ser removido.

## 5. Exaustão de recursos (`tests/browser/exhaustion.test.ts`)
Seis documentos hostis individuais (layout de 400 níveis, cadeia de 200 tokens, 2000 variantes encadeadas, 4M iterações aninhadas, 300 animações, timer a 1000 fps) e 12 instâncias hostis simultâneas com inundação de 400 patches/updates: o host mede quadros antes/durante/depois. Pior intervalo de quadro no host durante (ms): Chromium 51 (combinado 78), Firefox 71 (91), WebKit 97 (133); antes/depois ≈ 17–19 ms em todos. Em todos: teardown remove tudo (0 iframes) e o host se recupera. Sem garantia de tempo real; números são de uma máquina, headless.

## 6. Bundle (conflito — NÃO alterado)
`docs/phase-2.6/bundle-analysis.md`: decomposição (host só núcleo 85,5 KiB gz; host+renderer 229,8; isolated parent 13,2; guest 163+8; Worker 86,7), cenários estático / confiável interativo / não confiável interativo, duplicação inevitável pela fronteira de isolamento, e **proposta** de orçamentos independentes + agregados. `benchmarks/bundle-budget.json` permanece 361 411 / 7 770; `check:bundle` falha contra ele (playground agora entrega os dois modos). Decisão do mantenedor.

## 7. Regressão de geometria (~6 %): causa e correção
Causa (perfil de CPU): specs de componentes ganharam props opcionais (cap, join, miterLimit, shadow, clip, mask) e o resolver gravava `props[nome] = undefined` para cada prop opcional ausente, inflando todo objeto de forma (`element` +14 %, GC +36 %). Correção: pular props opcionais ausentes sem default; slots/fill movidos para fora do caminho quente. Nenhuma validação removida (701+ testes). Resultado: resolve 2,85→2,34 ms (2.5: 2,64), buildScene 0,41→0,33 ms (2.5: 0,37); célula combinada +6–9 % → +1–4 % (resíduo = validações novas mantidas). `benchmarks/results/geometry-regression.md`.

## 8. Benchmarks (arquitetura Worker, 5 rodadas, mediana/p95)
`benchmarks/results/isolated-modes-{chromium,firefox,webkit}-v2.6-final.md`: init→pronto ≈ 90 ms (Chromium/Firefox) e 36 ms (WebKit); 20 inits concorrentes ≈ 1,0–1,1 s (WebKit 0,42 s); suspend/resume/destroy ≈ 0–2 ms no host; quadros do host com 0/1/10/30 documentos vivos sem degradação (≈16–17 ms; picos isolados 20–110 ms no Firefox/WebKit); cenário de mensageria (60 mensagens, orçamento 6): 6 iframes vivos, 0 restantes após destroy. **Memória:** heap do host por documento inconclusivo (ruído de GC; heap dos iframes não é mensurável entre motores) — não medido. Modo estático/in-realm: microbenchmarks em Node (`phase26-*`). **Tokenizers:** somente os verificáveis (o200k/cl100k via gpt-tokenizer; tokenizer legado `@anthropic-ai/tokenizer`); **não existe tokenizer público dos modelos Claude atuais**, logo contagens para Claude 5 são desconhecidas e o legado não equivale aos modelos atuais.

## 9. Verificação de testes (vacuidade) e revisão adversarial
* Testes críticos têm controle positivo + negativo e prova de ativação (ex.: Worker sem rede só vale porque a mesma sonda alcança o servidor fora do sandbox; fuzz de capability exige ao menos um sucesso; mensageria clica antes/depois do desbloqueio).
* **Smoke de mutação** (`docs/phase-2.6/mutation-smoke.md`): 7 guardas desativadas uma a uma (deny-by-default, replay de sequência, bloqueio de IP privado, credenciais em URL, recusa untrusted-in-realm, `allow-same-origin`, `connect-src`) — **7/7 detectadas**.
* Revisão adversarial interna: `docs/phase-2.6/adversarial-review.md` (A1–A14). Achado dela: labs usavam API errada que derrubava o resolver com tema malformado — corrigido (tema inválido é ignorado + diagnóstico) com teste.

## 10. CI completo
Log: `docs/phase-2.6/ci-final.log`, executado após a última alteração de código.
* `typecheck`: OK. `vitest run`: **63 arquivos, 714 testes, 0 falhas**. `build`: OK.
* Navegadores: Chromium 39/39; Firefox 38 + 1 ignorado (teste só-Chromium de iframe em loop); WebKit 38 + 1 ignorado.
* `npm audit --omit=dev --audit-level=high`: OK.
* **`check:bundle`: FALHA (exit 1) contra o orçamento original — conflito conhecido (seção 6), orçamento não alterado.**

## 11. Riscos residuais
Renderer no Firefox/WebKit (A10); bugs do navegador, canais laterais, exaustão de GPU/CPU/memória fora do alcance; engano visual dentro da caixa do documento; payload de eventos é dado não confiável (validar no servidor); SSRF/DNS rebinding em resolvers próprios do host; modo trusted compartilha o realm por escolha do host; WebKit só testado com bibliotecas stubadas; fuzz não é prova; sem auditoria externa.

## 12. Requisitos pendentes
R12 (auditoria por componente das props universais), R17 (consumo de orçamento por nó e dependências reativas na introspecção), R23 (memória por documento entre motores; sem tokenizer oficial dos modelos Claude atuais), **R24 (bloqueado: aprovar novos orçamentos de bundle)**. Stress de 5000 itens de geometria e testes com leitor de tela não foram feitos.

## 13. Git
Branch `phase-2.6-isolation`; commits pequenos por mudança coerente; nada publicado, nada mesclado; Fase 3.0 não iniciada. Worktree temporário da 2.5 usado só para comparação (fora do repositório).


---
# Aceite final (Phase 2.6 — Final Acceptance and Release Gates)

## A. Classificação da implementação
COMPLETE no escopo de engenharia verificável; R23 PARCIAL (ver D/G). Matriz: `docs/phase-2.6/traceability.md`.

## B. Resultado do CI (após a última alteração) — `docs/phase-2.6/ci-final.md`
typecheck OK; vitest 64 arquivos / 692 testes OK; build OK; **check:bundle OK com os novos orçamentos**; audit OK; fuzzers (5 sementes × 1500) OK; mutação 7/7; navegadores na máquina de desenvolvimento e **na imagem oficial Playwright (Ubuntu 24.04)**: Chromium 89/89, Firefox 88+1 ignorado, WebKit 88+1 ignorado. Não executado a partir daqui: workflow GitHub `browsers`.

## C. Prontidão para produção — `docs/phase-2.6/release-readiness.md`
Implementação: completa. Verificação automatizada: aprovada. Compatibilidade: 3 motores em Linux oficial (sem macOS/Windows/dispositivos). **Experimentação controlada: PRONTO.** **Produção com conteúdo de terceiros: NÃO PRONTO** (auditoria independente, AT manual, soak em Firefox/WebKit nativos, decisão sobre risco do renderer).

## D. Riscos residuais
Renderer na thread principal pode travar o host no Firefox/WebKit (limites reduzem, não eliminam; o watchdog **não** interrompe thread bloqueada); retenção de memória após destruir iframes no Firefox/WebKit (≈2 MiB/doc no WebKit sem explicação); WebKit local usou bibliotecas de outra distribuição (substituição **real**, não stubs vazios: ICU 74.2 e libxml2 2.9.14 do Ubuntu; ver `browser-verification.md`); contraste do tema escuro não auditado; engano visual dentro da caixa; SSRF em resolvers do host; payload de eventos é dado não confiável.

## E. Verificações externas ainda necessárias
Auditoria de segurança independente; validação manual com leitores de tela (`a11y-manual-protocol.md`); execução do workflow `browsers` em runners do GitHub e testes em macOS/Windows/iOS/Android; soak de horas em WebKit/Firefox nativos; `benchmarks/tokens-official.ts` com chave autorizada.

## F. Orçamentos de bundle (aprovados e aplicados; ADR-2.6-14)
host 230,4/240; isolated 13,6/15; guest 170,9/180; worker 87,2/92; agregado não confiável 271,8/285 (= isolated+guest+worker; o host in-realm **não** é carregado); agregado confiável 238,4/248 (host + CSS do renderer); playground JS 645,8/690, CSS 8,1/9 KiB gzip. Os 527 KiB da soma dos tetos individuais não são um cenário (host e guest/Worker são mutuamente exclusivos; página mista informativa = 499,8). Metodologia (frio/quente/cache/sob demanda/dev×produção): `bundle-analysis.md`. Valores históricos preservados no JSON.

## G. Evidências R12, R17, R23, R24
* **R12:** `tests/universal-props-audit.test.tsx` (componentes × props universais × valores hostis; controle: todas as combinações executadas).
* **R17:** `inspectStyle().reactive` (dependências reativas + passos/nós consumidos vs limites); `tests/introspect-reactive.test.tsx`.
* **R23:** `docs/phase-2.6/memory.md` + `benchmarks/results/memory-*.md` (PSS por árvore de processos = direto no total/indireto por documento; CDP no Chromium; controles; ruído); criação/destruição repetidas, suspensão/retomada, múltiplas instâncias, crescimento residual, contagem de iframes/workers. **Pendente:** limite de memória no Firefox/WebKit e tokens oficiais (condições em `memory.md`).
* **R24:** `benchmarks/bundle-budget.json` (schema 2 + histórico), `scripts/check-bundle.ts`, ADR-2.6-14.

## H. Itens adicionais entregues
Limites e backpressure do renderer (`docs/security/renderer-limits.md`, ADR-2.6-15); stress de 5000 itens em Node e 3 motores (`benchmarks/results/geometry-stress-*`, compartilhamento de definições de clip); auditoria de acessibilidade automatizada (corrigiu paleta/tokens AA, nomes de formas interativas, anel de foco do combobox/select, exemplos) e protocolo manual; achado do WebKit nativo (indicador de foco em `<select>`) só detectado na imagem oficial.

## I. Verificações de encerramento (2026-12-04)
Ver `docs/phase-2.6/release-readiness.md` ("Closing verifications"): (1) 714→692 = 39 testes de navegador movidos para a suíte separada + 17 novos, sem cobertura removida; (2) o job `browsers` (PR/push/nightly) roda as suítes à parte e falha se algum navegador faltar ou se testes forem pulados (`scripts/check-browser-run.mjs`); tornar o check *obrigatório* é configuração do repositório no GitHub; (3) a auditoria de props universais ganhou controles positivos funcionais; (4) crescimento residual de memória no Firefox/WebKit registrado como risco operacional; (5) contraste do tema escuro, leitores de tela, testes de longa duração e auditoria independente registrados como pendências. Nenhuma segurança absoluta nem prontidão para conteúdo hostil em produção é declarada.
