# Referências examinadas — Fase 2.7.3

Regra desta fase: **não copiar implementações e não inventar comparações**. Esta tabela diz, para cada referência pedida, o que foi realmente examinado e o que não foi.

| referência | o que foi feito nesta fase | evidência | limite |
|---|---|---|---|
| shadcn/ui | Examinada na 2.7.2 com **código-fonte real** baixado do GitHub (`benchmarks/visual-compare/shadcn-src/`) e comparação lado a lado com NextMD; nesta fase serviu de régua para botão, campo, select, menu e tabela (alturas 36px, raio, sombra `xs`, anel de foco de 3px). | `benchmarks/visual-compare/`, `docs/phase-2.7.2/` | Nenhum código foi copiado; só proporções e estados foram usados como régua. |
| Tailwind CSS | É a base do renderizador (utilitários v4). O build do navegador via CDN foi usado **apenas** no harness de comparação da 2.7.2, nunca em runtime. | `benchmarks/visual-compare/` | — |
| Tailwind Plus (UI Blocks) | **Não examinada.** É um produto pago; não há acesso licenciado a esta conta/ambiente. | — | Nenhuma afirmação de comparação é feita. |
| Radix UI | **Não examinada diretamente** (código/docs não foram lidos nesta fase). Os comportamentos de teclado do Select e do Slider seguem o padrão **WAI-ARIA Authoring Practices** (combobox/listbox e slider) conforme o conhecimento do autor, e foram testados em motores reais; **não** foram verificados contra a implementação do Radix. | `tests/controls.test.tsx`, `tests/browser/controls.test.ts` | Equivalência com Radix não alegada. |
| Linear | **Não examinada** (produto fechado; sem acesso programático nesta sessão). | — | Sem comparação. |
| Vercel / Geist Design System | Só metadados públicos foram consultados: o pacote npm `geist` declara licença **SIL OFL**, repositório `vercel/geist-font`, 8,3 MB descompactado (todos os formatos). **A fonte não foi baixada** (ver `typography.md`). Páginas do design system não foram lidas. | `npm view geist` | Sem comparação visual com o Geist Design System. |

Observação: o Geist é a primeira família da pilha de fontes do tema padrão (`"Geist", "Inter", ui-sans-serif, …`). Se estiver instalada localmente no sistema de quem lê o documento, é usada sem custo; caso contrário, cai para Inter e depois para as fontes do sistema.
