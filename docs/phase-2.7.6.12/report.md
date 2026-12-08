# Relatório — Fase 2.7.6.12: primeira rodada ao vivo no conjunto inédito (B11–B14)

Protocolo v2, 1ª rodada, 0 reparos, 1 amostra, `core.txt` + módulos automáticos, via `agy` (cota do Antigravity). Resultados brutos (arquivos novos, nenhum histórico alterado): `run-1796767177889` (Neon high), `run-1796767555495` (Neon medium), `run-1796767636477` (Sonnet 5.5 medium).
Uso medido (entrada / saída, saída inclui raciocínio): Neon high 67 717 / 102 174 (≈ 12 min); Neon medium 67 709 / 52 587 (≈ 6 min); Sonnet 100 444 / 8 974 (≈ 1,3 min). 12 chamadas.

## 1. Resultado — duas notas, e por que são duas
**Estrita (verificador pré-registrado, como congelado):** First-Pass Success Neon high 1/4 (só B14), Neon medium 0/4, Sonnet 2/4 (B11, B12).
Ao ler as saídas, **5 das 6 reprovações do Neon high e 1 do Neon medium eram defeito do verificador**, não do modelo. Corrigi o verificador (item 2) e reavaliei offline, sem chamar modelo:

| Modelo | B11 | B12 | B13 | B14 | FPS estrito → corrigido |
|---|---|---|---|---|---|
| Neon high | ok | ok | ok | ok | 1/4 → **4/4** |
| Neon medium | ok | requisitos ok, **1 aviso** (`unknown-token "error"`) | falha real | requisitos ok, **1 aviso** (`unknown-token "accent"`) | 0/4 → **1/4** |
| Sonnet 5.5 | ok | ok | falha real | falha real | 2/4 → 2/4 |

## 2. Defeitos do verificador encontrados (corrigidos depois de ver as saídas)
1. **Moeda por locale (B13 `eight-rows`, `sort-salary`, `dynamic-total`):** `format.currency` renderiza `US$ 96.000,00`; a extração só entendia `$96,000`. Agora tolera `1,234.56`, `1.234,56`, espaços e `US$`.
2. **Colunas por palavra solta (B11 `add-task`, `column-counts`):** o botão "Move to In progress" contava como cabeçalho "In progress". Agora o cabeçalho é a palavra seguida do seu contador.
3. **`@counter` não é botão (B12 `guests-stepper`):** o controle nativo com `min=1`, `max=6` e `bind` é um passo com limites; sem botões separados o verificador não o via. Passa a ser aceito por essa declaração literal.
4. **Contagem duplicada (B14):** "Best habit: Water, 6/7 days" era contado como linha de hábito. E (B13) o total mostrado duas vezes (cartão e rodapé) quebrava `splitSalariesAndTotal`.
Cada correção é uma generalização, nenhuma foi desenhada para fazer um modelo passar; B11–B14 referências, alternativas e 9+3 mutações continuam iguais (30 testes). Guarda de regressão: `tests/ai-heldout-run1.test.ts`.
**Consequência para o rigor:** esses requisitos foram ajustados **depois** de ver saídas reais; B11–B13 deixam de ser inéditos *para o verificador* (o B14 também). Registro as duas notas por isso. Qualquer medição futura precisa de cenários novos.

## 3. O que sobrou de real (não corrigido; held-out não motiva ajustes de linguagem/docs)
1. **`list.search` não está na documentação v2** e a assinatura é `(lista, consulta, campos)`. Neon medium e Sonnet chamaram `list.search(lista, "name", q)` (invertido) e o filtro por nome **não filtra** sem erro nem aviso. Dois modelos distintos, mesmo erro: candidato forte a fase própria.
2. **`format.currency` usa locale pt-BR por padrão** em documento em inglês (`US$ 96.000,00`). Mesmo achado da dívida "strings padrão em português".
3. **Tokens de tema desconhecidos** (`error`, `accent`) no Neon medium: o aviso já lista os válidos (família do `bg` da 2.7.6.9).
4. **Sonnet B14:** parâmetro `v: binding` (`days`) usado sem ser fornecido, 110 avisos; **Sonnet B13:** `list.pairs` sobre lista; `@td` com estilo visual (aviso).
5. Os modelos escreveram `todo + [item]`, `x.trim()` e `reverse(...)` e funcionaram sem erro; vale saber, não é defeito.

## 4. Limites da leitura
n=1 por célula; o verificador é nosso e foi ajustado em parte após a observação; Sonnet via `agy` não equivale ao Sonnet via CLI/API; Neon high gastou ≈ 10× mais saída que o Sonnet pelo raciocínio, o que importa para custo. Não há conclusão sobre "taxa de sucesso"; há dois padrões reprodutíveis (`list.search`, moeda) e uma lista de defeitos do verificador agora corrigidos.
