# Automated accessibility audit — firefox

Rendered inside the sandbox. Name = approximate accessible-name computation (aria-label/labelledby, label, content, title, alt). Contrast = WCAG ratio of text vs effective opaque background (gradients/images skipped), AA 4.5 / 3.0 large. Focus ring checked only when :focus-visible matches. Not a conformance claim.

| example | interactive | unnamed | text runs checked | low contrast | tab stops | stops w/o indicator | heading skips | img w/o alt |
|---|---:|---:|---:|---:|---:|---:|---|---:|
| examples/button-states.mdx2 | 12 | 0 | 19 | 0 | 13 | 0 | yes | 0 |
| examples/calculator.mdx2 | 5 | 0 | 19 | 0 | 6 | 0 | yes | 0 |
| examples/carousel.mdx2 | 8 | 0 | 33 | 0 | 10 | 0 | yes | 0 |
| examples/collections.mdx2 | 4 | 0 | 42 | 0 | 6 | 0 | — | 0 |
| examples/components.mdx2 | 0 | 0 | 19 | 0 | 2 | 0 | yes | 0 |
| examples/controlled-modals.mdx2 | 8 | 0 | 14 | 0 | 9 | 0 | — | 0 |
| examples/custom-params.mdx2 | 8 | 0 | 19 | 0 | 9 | 0 | yes | 0 |
| examples/dashboard.mdx2 | 0 | 0 | 79 | 0 | 2 | 0 | yes | 0 |
| examples/diagram.mdx2 | 0 | 0 | 11 | 0 | 0 | 0 | — | 0 |
| examples/errors.mdx2 | 1 | 0 | 10 | 0 | 2 | 0 | yes | 0 |
| examples/external-states.mdx2 | 3 | 0 | 16 | 0 | 4 | 0 | yes | 0 |
| examples/form-events.mdx2 | 3 | 0 | 5 | 0 | 4 | 0 | — | 0 |
| examples/forms-advanced.mdx2 | 11 | 0 | 17 | 0 | 12 | 0 | — | 0 |
| examples/markdown-mix.mdx2 | 5 | 0 | 28 | 0 | 6 | 0 | — | 0 |
| examples/modules.mdx2 | 0 | 0 | 5 | 0 | 0 | 0 | — | 0 |
| examples/multiselect.mdx2 | 19 | 0 | 32 | 0 | 20 | 0 | yes | 0 |
| examples/service-orders.mdx2 | 30 | 0 | 90 | 0 | 31 | 0 | yes | 0 |
| examples/simulator.mdx2 | 3 | 0 | 11 | 0 | 5 | 0 | — | 0 |
| examples/streaming.mdx2 | 0 | 0 | 5 | 0 | 0 | 0 | yes | 0 |
| examples/strict-tolerant.mdx2 | 3 | 0 | 5 | 0 | 4 | 0 | — | 0 |
| examples/themed.mdx2 | 7 | 0 | 38 | 0 | 8 | 0 | yes | 0 |
| examples/todo.mdx2 | 4 | 0 | 11 | 0 | 5 | 0 | — | 0 |
| examples/style/01-tema-escuro-claro.mdx2 | 1 | 0 | 3 | 0 | 2 | 0 | — | 0 |
| examples/style/02-estilos-nomeados.mdx2 | 0 | 0 | 1 | 0 | 0 | 0 | — | 0 |
| examples/style/03-variantes.mdx2 | 2 | 0 | 2 | 0 | 3 | 0 | — | 0 |
| examples/style/04-escopo-de-tema.mdx2 | 0 | 0 | 2 | 0 | 0 | 0 | — | 0 |
| examples/style/05-shell-navegacao.mdx2 | 2 | 0 | 5 | 0 | 3 | 0 | — | 0 |
| examples/style/06-geometria.mdx2 | 1 | 0 | 2 | 0 | 2 | 0 | — | 0 |
| examples/style/07-dashboard-responsivo.mdx2 | 0 | 0 | 8 | 0 | 0 | 0 | — | 0 |
| examples/style/08-posicionamento-livre.mdx2 | 1 | 0 | 3 | 0 | 2 | 0 | — | 0 |
| examples/style/09-componentes-e-slots.mdx2 | 1 | 0 | 7 | 0 | 2 | 0 | — | 0 |
| examples/style/10-tema-substituido.mdx2 | 1 | 0 | 2 | 0 | 2 | 0 | — | 0 |
| examples/style/11-modo-unstyled.mdx2 | 2 | 0 | 3 | 0 | 3 | 0 | — | 0 |
| examples/style/12-estados-reativos.mdx2 | 2 | 0 | 2 | 0 | 3 | 0 | — | 0 |
| examples/style/13-canvas-interativo.mdx2 | 3 | 0 | 2 | 0 | 4 | 0 | — | 0 |
| examples/style/14-alto-contraste-e-execucao-isolada.mdx2 | 2 | 0 | 4 | 0 | 3 | 0 | — | 0 |
| examples/style/usa-tema-externo.mdx2 | 2 | 0 | 6 | 0 | 3 | 0 | — | 0 |
| benchmarks/visual/interfaces/components/controls-probe.mdx2 | 7 | 0 | 39 | 0 | 9 | 0 | — | 0 |
| benchmarks/visual/interfaces/components/custom-components.mdx2 | 1 | 0 | 24 | 0 | 3 | 0 | — | 0 |
| benchmarks/visual/interfaces/custom/editorial-auth.mdx2 | 4 | 0 | 8 | 0 | 6 | 0 | — | 0 |
| benchmarks/visual/interfaces/custom/editorial-dashboard.mdx2 | 0 | 0 | 28 | 0 | 2 | 0 | yes | 0 |
| benchmarks/visual/interfaces/custom/editorial-settings.mdx2 | 4 | 0 | 8 | 0 | 5 | 0 | yes | 0 |
| benchmarks/visual/interfaces/custom/saas-auth.mdx2 | 4 | 0 | 6 | 0 | 5 | 0 | — | 0 |
| benchmarks/visual/interfaces/custom/saas-dashboard.mdx2 | 3 | 0 | 49 | 0 | 4 | 0 | — | 0 |
| benchmarks/visual/interfaces/custom/saas-settings.mdx2 | 5 | 0 | 7 | 0 | 6 | 0 | — | 0 |
| benchmarks/visual/interfaces/custom/terminal-auth.mdx2 | 4 | 0 | 7 | 0 | 5 | 0 | — | 0 |
| benchmarks/visual/interfaces/custom/terminal-dashboard.mdx2 | 0 | 0 | 50 | 0 | 2 | 0 | — | 0 |
| benchmarks/visual/interfaces/custom/terminal-settings.mdx2 | 5 | 0 | 7 | 0 | 6 | 0 | — | 0 |
