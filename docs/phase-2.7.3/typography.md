# Tipografia — decisões e evidências (Fase 2.7.3)

## Geist como fonte padrão — **pendente de decisão do dono**
| pergunta | resposta |
|---|---|
| origem e licença | Vercel (`vercel/geist-font`); pacote npm `geist` 1.9.2; **SIL Open Font License** (uso e redistribuição permitidos, com a licença junto). Verificado por `npm view`, sem baixar o pacote. |
| já está carregada? | **Não.** A pilha do tema padrão já começa por `"Geist"`, então ela é usada **se estiver instalada no sistema**. Nenhum arquivo de fonte foi adicionado ao repositório. |
| por que não foi empacotada | (1) baixar um arquivo exige autorização expressa (nome, origem, tamanho), e a única medida disponível sem baixar é 8,3 MB descompactado para *todos* os formatos; (2) um WOFF2 variável com subconjunto latino ficaria na ordem de dezenas de KiB — **não medido**; (3) CSP do sandbox: a fonte precisaria vir do host por `font-src` ou do recurso `Resource Broker`, **sem CDN e sem data URI** (restrição da fase), o que exige mudança no modo isolado; (4) os orçamentos estão praticamente cheios (host 239,5/240; agregado confiável 247,7/248). |
| custo e alternativas | Custo **não medido** (sem download). Alternativas: (a) instalar Geist no host e confiar na pilha local (custo 0, já funciona); (b) o host serve o WOFF2 e o repassa ao guest por `@font-face` com `font-src` do próprio host (requer decisão de segurança); (c) manter Inter/sistema. **Aguardando sua decisão**; nenhum orçamento foi alterado. |

## Escala e tamanho base — 14px mantido
Comparação real (`docs/phase-2.7.3/typo/prose-14-*.png` × `prose-16-*.png`, claro/escuro, 3 larguras): com `fontSize: 16` só o **texto de prosa** cresce; botões, rótulos, campos e badges continuam em `0.875rem`, quebrando a proporção entre prosa e controles. **Decisão: manter 14px como padrão de interface**, como em shadcn/Linear; documentos de leitura longa devem usar tema com `fontSize` maior (o tema `editorial` usa 17) — o token já existe. Não foi feito aumento geral.

## Escala atual (tema padrão)
h1 1.875rem/700 · h2 1.5rem/650 · h3 1.125rem/600 · corpo 14px/1.6 · rótulos e controles `text-sm` (0,875rem) · legendas `text-xs` · números tabulares nos gráficos e métricas · mono `ui-monospace`. Nada foi alterado nesta fase além do fallback de fonte de tema.

## Fallback de fonte de tema (corrigido nesta fase)
Uma fonte de tema não instalada caía sempre em sans-serif (o tema *editorial* com `Georgia` aparecia sem serifa). Agora o fallback respeita a família: serifada → `ui-serif, Georgia, serif`; mono → `ui-monospace, monospace`; demais → sans. O nome da fonte é sanitizado (sem aspas/chaves/ponto-e-vírgula). Testes: `tests/theme-fonts.test.ts`.
