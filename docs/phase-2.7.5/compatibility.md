# Compatibilidade (Fase 2.7.5)

Nenhuma sintaxe foi removida ou criada; nenhum documento válido passa a inválido. Mudanças de comportamento:

| mudança | antes | agora | risco |
|---|---|---|---|
| 9 apelidos de estilo (`padding`…) | `unknown-prop` + ignorados pelo renderer | aceitos, equivalentes aos curtos | documentos que os escreviam e *dependiam* de serem ignorados passam a ter o estilo aplicado |
| `gap="4"`, `disabled="true"` | erro `type-mismatch` (runtime coagia) | aviso `quoted-scalar` | só relaxa; `--strict` ainda falha |
| `s.toUpperCase()` e 13 outros métodos | erro `unknown-function` | permitidos (allowlist) | só amplia |
| `"... {{ x }} ..."` em argumento string | silencioso (literal) | aviso `interpolation-in-string` | só aviso |
| `cols=1, md.cols=2, lg.cols=4` | silencioso | aviso `breakpoint-mobile-first` | só aviso; execução inalterada |
| diagnósticos de estilo | posição 1:1 | posição do valor | consumidores que dependiam de 1:1 (nenhum no repositório) |
| `str.replace` | todas as ocorrências | inalterado; `replaceFirst` novo; `s.replace` (método) = primeira ocorrência | `s.replace` ≠ `str.replace` por desenho (como JavaScript); documentado |
| `nextmd fmt` | só legível | `--compact` opcional | nenhum |

Fixtures que usavam `{{ }}` em strings (f06, f09) foram reescritos; um teste do laboratório de IA (g3) agora espera o aviso. Suíte: 1.291 → 1.363 testes, todos passando.
