# Semântica de literais tipados (Fase 2.7.5, Milestone B)

**Princípio:** o valor é lido pelo *schema da propriedade*; não há obrigação global de aspas nem de ausência delas (a 2.7.4.2 mostrou que "tudo entre aspas" não melhora a precisão).

| tipo da propriedade | forma canônica | forma aceita | diagnóstico |
|---|---|---|---|
| number / boolean | `gap=4`, `disabled=true` | `"4"`, `"true"` (coerção sem perda) | **warning `quoted-scalar`** com a forma sem aspas (antes: *error* `type-mismatch` embora o runtime já coagisse) |
| number / boolean | — | `"three"`, `"yes"` | error `type-mismatch` (inalterado) |
| enum / palette | `justify=between`, `bg=red` | `"between"`, `"red"` | nenhum |
| propriedades de estilo (`w`, `pad`…) | número | `"300"`, `"50%"` | nenhum (já coagiam; tipos `length` aceitam strings por design) |
| hex | `"#e11"` entre aspas | — | `#e11` sem aspas = erro léxico (`#` não é token; documentado) |

Antes havia três comportamentos para a mesma intenção: estilo aceitava quieto, registro rejeitava com erro estático mas coagia no runtime. Agora: um só (aceita + avisa onde o schema é estrito).

Testes: `tests/literals.test.ts`. Não verificado: `array`/`object` e props de `bind`.
