# B04 (SaaS landing page «Orbit») — baselines nas 5 tecnologias

Escritos nesta fase: HTML+CSS, Tailwind, Bootstrap (sem JS: FAQ com `<details>`), React+Tailwind, React+CSS, com o mesmo conteúdo e layout do NextMD (navbar, hero, 3 features, 3 planos + tabela, FAQ de 4 perguntas, footer; 3/1 colunas por largura). Renderizados no Chromium real em desktop/tablet/mobile (`benchmarks/expressiveness/screenshots/B04/`).

Tokens de **fonte autoral** (modo A), tokenizers reais `gpt-tokenizer` (OpenAI). Não são tokens de modelos Claude.

| tecnologia | arquivos | bytes | tokens o200k | tokens cl100k | vs NextMD (o200k) |
|---|---:|---:|---:|---:|---:|
| nextmd | 1 | 3805 | 1223 | 1231 | 1.00× |
| react-tailwind | 3 | 5081 | 1541 | 1510 | 1.26× |
| react-css | 3 | 5558 | 1732 | 1717 | 1.42× |
| html-css | 1 | 5797 | 1807 | 1818 | 1.48× |
| bootstrap | 1 | 6564 | 1961 | 1973 | 1.60× |
| tailwind | 2 | 7892 | 2329 | 2348 | 1.90× |

**Leitura honesta.** É UM cenário, UMA implementação por tecnologia escrita por mim (a mesma autoria do NextMD), sem rodadas de geração por IA: serve como baseline reproduzível, não como prova de superioridade. A fidelidade visual por pixel (`fidelity.mjs`) não foi reexecutada para B04. Os cenários **B05–B10 continuam sem baselines** nas outras tecnologias.

Achado do exercício: `@heading(fs=44)` era ignorado (default inline vencia a regra de classe); corrigido (`tests/style/heading-fs.test.tsx`).
