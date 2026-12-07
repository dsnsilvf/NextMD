# Fase 2.7.6.3.6 — `sideEffects` nos pacotes (itens 1 e 2 da investigação 2.7.6.3.3.3)

## Mudanças
- `package.json` de `canvas components core host parser renderer-react runtime`: `"sideEffects": false`; `isolated`: `["**/*.css"]` (o `guest.css` precisa ser mantido). Nenhum limite de orçamento foi alterado e nenhuma capacidade removida.
- `benchmarks/bundle-entries/host-inrealm.ts` passa a referenciar também `mount`. Sem isso, com `sideEffects:false`, o react-dom (≈ 65 KiB gz) deixaria o host orçamentado por não haver `createRoot` alcançável, **encolhendo a medição sem economia real** (hospedeiros sem React usam `mount`). O host continua medindo "com React".
- `tests/side-effects-guard.test.ts` (12): declaração presente em cada pacote; varredura por AST garante que nenhum módulo tem efeito em tempo de import fora de uma lista curta e justificada (entradas `guest.tsx`/`worker.ts`; configuração do próprio módulo em `style.ts`, `markdown.ts`, `types.ts`); nenhum inicializador toca globais; e o entry isolated fica < 9 KiB gz sem os registries de estilo.

## Auditoria de efeitos em tempo de import
Os únicos statements de topo que não são declarações: `style.ts` (indexa a própria tabela), `markdown.ts` (configura a própria instância do MarkdownIt), `types.ts` (remove 2 chaves da própria tabela) e as entradas `guest.tsx` (`boot()`) e `worker.ts` (`self.onmessage`). Todos são locais ao módulo e permanecem sempre que o módulo é incluído. O único `import` de CSS está em `guest.tsx`.

## Resultado medido (build novo; KiB gzip; antes → depois)
| Unidade | Antes | Depois |
|---|---:|---:|
| isolated | 14,9 | **6,2** |
| guest (JS+CSS) | 178,9 | **175,0** |
| worker | 86,9 | 86,9 |
| host | 249,2 | 249,3 (sem ganho real, como previsto) |
| agregado não confiável | 280,6 | **268,0** (−12,6) |
| agregado confiável | 257,4 | 257,5 |
| playground JS | 685,0 | 681,2 |
Previsto na investigação: −8,7 (isolated) e −5,3 (guest, proxy esbuild); o guest real (Vite/Rollup) rendeu −3,9.

## Verificação
vitest: 125 arquivos, 2047 testes verdes; `tsc` 0 erros; navegadores reais (suíte completa, que recompila o guest): chromium 222/222, firefox 221+1 skip, webkit 221+1 skip.

## Não feito (com motivo)
- **linkify-it (−3 KiB):** só pode ser eliminado por alias de build; o host é uma biblioteca empacotada pelo consumidor, então o alias só valeria para o guest e faria o orçamento do host divergir do que os consumidores recebem. Adiado.
- **Tabela de entidades HTML5 e documentação do host:** dependem de decisão de produto/arquitetura (ver 2.7.6.3.3.3).
