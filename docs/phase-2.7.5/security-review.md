# Revisão de segurança (Fase 2.7.5)

## Chamadas de método (C)
* **Allowlist explícita** de 14 métodos, chaveada pelo **tipo de execução** do receptor (string | lista). Nada é procurado no objeto: `constructor`, `__proto__`, `prototype`, `toString` etc. são inalcançáveis por construção.
* Cada método é **lowering** para a operação registrada (`str.*`/`list.*`): mesmos limites (`maxStringLength` 100k, `maxArrayLength` 10k), mesma cobrança de orçamento (`charge/callCost` sobre receptor e argumentos), mesma verificação de aridade/tipo (`function-error`).
* Teste adversarial (tests/methods.test.ts): 21 tentativas (protótipo, `constructor.constructor`, acesso computado, encadeamento, receptor nulo/objeto, estouro de limite via `list.join(list.range(20000), "")`) — todas viram diagnóstico/erro de função, nunca execução.
* Segurança existente (tests/security*.ts) mantida; apenas o exemplo de método *não permitido* foi trocado (`toUpperCase` → `charAt`).

## Reparo (D)
* `fix` só aplica edições `safe`, localizadas, com hash de conteúdo; recusa relatório defasado; descarta resultado que aumenta erros. Não executa código do documento, não escreve fora do arquivo indicado, `--write` é explícito.
* O relatório JSON contém trechos do documento (mensagens) — tratar como dados, nunca como instruções (vale para agentes consumidores).

## Formatador (F)
Nunca reescreve fonte com erro de sintaxe; AST idêntica nos dois estilos (166 documentos); comentários preservados.

## Resíduos
Orçamento de método foi verificado por limites, não por medição de tempo adversarial (ver performance.md); a heurística `breakpoint-mobile-first` só lê literais.
