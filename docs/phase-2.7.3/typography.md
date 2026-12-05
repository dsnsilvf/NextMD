# Tipografia — decisões e evidências (Fase 2.7.3)

## Geist — **entregue como fonte opcional (OFL), sem CDN e sem data URI**
| pergunta | resposta |
|---|---|
| origem e licença | Vercel (`vercel/geist-font`), pacote npm `geist@1.9.2`, **SIL OFL 1.1**. Baixado com autorização do dono (tarball de 5,3 MB; só um arquivo foi aproveitado). Licença junto da fonte: `packages/renderer-react/fonts/OFL-Geist.txt`. |
| arquivo | `packages/renderer-react/fonts/Geist-latin.woff2`: **24,7 KiB**, variável (pesos 100–900), subconjunto Basic Latin + Latin-1 + pontuação geral + `€ − →`, features `kern liga calt tnum ccmp locl mark mkmk case`. Original variável completo: 67,9 KiB (975 glifos). Gerado com `pyftsubset` + `woff2_compress`. |
| como chega ao documento | O tema padrão já lista `"Geist"` primeiro. **Modo isolado:** o CSP do guest só permite fontes `blob:`/`data:`, então o **host passa os bytes** em `config.fonts` (ArrayBuffer) e o guest registra um `FontFace` — sem URL, sem CDN. Opção **somente do host**: ≤ 4 fontes, ≤ 400 000 B cada, família `^[A-Za-z][\w .-]{0,39}$`, peso `^\d{3}( \d{3})?$`; o worker nunca recebe os bytes; documento algum consegue pedir fonte. **Modo confiável:** `@font-face` normal na página do host (ver `fonts/README.md`). O Playground registra o Geist nos dois caminhos (`apps/playground/src/fonts.ts`). |
| evidência | `tests/browser/fonts.test.ts` (4 testes × 3 motores: sem fonte não há face; com fonte a face carrega e a pilha do tema a usa; documento não registra fonte; configs inválidas rejeitadas). Imagens: `docs/phase-2.7.3/geist/prose-14-geist-*` × `prose-14-*` (com × sem). |
| impacto no bundle (medido) | Plumbing de fontes: isolated +0,2 · guest +0,3 · host +0,1 KiB. **O arquivo de fonte (24,7 KiB) não entra na conta**: `check:bundle` mede só JS/CSS gzip; a fonte é um ativo separado, baixado pelo host/Playground sob demanda (e repassado a cada guest em memória). Orçamentos não alterados. |
| limites | Só latim (sem cirílico/grego/CJK; cai para Inter/sistema). Sem itálico próprio (itálico sintético do navegador). Por padrão **nenhum host registra o Geist sozinho**: o integrador precisa passar a fonte; sem isso a pilha segue para Inter e fontes do sistema. |

## Escala e tamanho base — 14px mantido
Comparação real (`docs/phase-2.7.3/typo/prose-14-*.png` × `prose-16-*.png`, claro/escuro, 3 larguras): com `fontSize: 16` só o **texto de prosa** cresce; botões, rótulos, campos e badges continuam em `0.875rem`, quebrando a proporção entre prosa e controles. **Decisão: manter 14px como padrão de interface**, como em shadcn/Linear; documentos de leitura longa devem usar tema com `fontSize` maior (o tema `editorial` usa 17) — o token já existe. Não foi feito aumento geral.

## Escala atual (tema padrão)
h1 1.875rem/700 · h2 1.5rem/650 · h3 1.125rem/600 · corpo 14px/1.6 · rótulos e controles `text-sm` (0,875rem) · legendas `text-xs` · números tabulares nos gráficos e métricas · mono `ui-monospace`. Nada foi alterado nesta fase além do fallback de fonte de tema.

## Fallback de fonte de tema (corrigido nesta fase)
Uma fonte de tema não instalada caía sempre em sans-serif (o tema *editorial* com `Georgia` aparecia sem serifa). Agora o fallback respeita a família: serifada → `ui-serif, Georgia, serif`; mono → `ui-monospace, monospace`; demais → sans. O nome da fonte é sanitizado (sem aspas/chaves/ponto-e-vírgula). Testes: `tests/theme-fonts.test.ts`.
