# Semântica responsiva (Fase 2.7.5, Milestone B)

## Regra (inalterada)
Breakpoints são **max-width** (desktop-first): `sm.` ≤ 640 px, `md.` ≤ 1024 px, `lg.` ≤ 1280 px, medidos na **superfície** (o espaço dado ao documento), não na janela. O valor sem prefixo é o layout **mais largo**; o menor breakpoint que casa vence.

## Comportamento verificado (tests/responsive.test.ts, viewports determinísticos)
| largura | `cols=4, md.cols=2, sm.cols=1` |
|---|---|
| 400–640 | 1 |
| 648–1024 | 2 |
| ≥1032 | 4 |

A largura da superfície é **arredondada para 8 px** (anti-spin / anti-fingerprint, decisão existente): 641 conta como 640 e 1025 como 1024. É *intencional*; agora está documentado e testado.

## Achado
Na 2.7.4.2 a única falha da triagem (S6, em todos os perfis) foi a escada **mobile-first** `cols=1, md.cols=2, lg.cols=4`, que o runtime executa literalmente (1 coluna nas telas mais largas, 4 até 1280 px) **sem nenhum diagnóstico**: falha silenciosa.

## Mudanças
* Novo warning `breakpoint-mobile-first` (validador): escada numérica de literais com base + ≥2 prefixos cujos valores sobem estritamente a partir da base. A mensagem explica o max-width e o *hint* traz a reescrita (`cols=4, md.cols=2, sm.cols=1`). Sem falso positivo para valores iguais, não numéricos, ou um único override.
* Referência de IA (`docs/ai/v2/core.txt`): regra max-width explícita e o contra-exemplo.
* A semântica de execução **não mudou** (sem dialeto novo, sem `min.`).

## Fora de escopo / não verificado
Heurística só vê literais numéricos; escadas de strings/enums (`justify`) ou expressões não são analisadas. Breakpoints de tema (`breakpoint.x: px`) não entram na heurística.
