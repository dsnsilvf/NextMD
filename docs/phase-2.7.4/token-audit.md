# Auditoria de tokens — Fase 2.7.4

Contagem com `@nextmd/tokens` (módulo real do repositório). Tokenizadores usados, cada um identificado:
* **o200k_base** (OpenAI GPT-4o/4.1) e **cl100k_base** (GPT-4/3.5): contagens **exatas para essas famílias**, usadas aqui como *proxy* — não são o tokenizador dos modelos Claude atuais.
* **claudeLegacy** (`@anthropic-ai/tokenizer`): BPE legado da era Claude 2; **não** representa nenhum modelo Claude atual; presente só nos JSON por continuidade.
* Contagem **oficial** de Claude (`/v1/messages/count_tokens`, `benchmarks/tokens-official.ts`): **não executada** (exige chave de API e envia texto à API; sem autorização). Todo número abaixo é, portanto, proxy.

## Documentação para IA (o200k)
| artefato | tokens | observação |
|---|---:|---|
| `docs/ai/llms.txt` (referência da 2.7.3 enviada pelo harness) | 5207 | catálogo gerado + guia manual + exemplos |
| `docs/ai/guide.txt` | 2215 | |
| `docs/ai/catalog.generated.txt` | 2972 | |
| **`docs/ai/v2/core.txt` (2.7.4, Core Reference)** | **3163** | meta ≤ 4.000: **atingida**; autossuficiente, validada |
| módulos (`docs/ai/v2/modules/*.txt`) | 151–3683 cada | assinaturas geradas do registro + notas + exemplos validados |
| `docs/ai/v2/complete.txt` (core + todos os módulos + todo o registro) | 21177 | referência completa |
| `docs/components.md` (referência humana completa) | 38583 | preservada |
| `docs/spec.md` | 6963 | preservada |

## O “~19 mil tokens de documentação” da 2.7.1 — correção de leitura
Nos dados brutos da 2.7.3 (`benchmarks/ai-harness/results/run-1796474812829.json`) a mediana de **entrada** por chamada NextMD é 39.978 tokens, mas as chamadas **HTML sem nenhuma referência** já têm mediana de **12.248** tokens de entrada. Ou seja, **~12 mil tokens são sobrecarga fixa do cliente (CLI)**, não de documentação. O `llms.txt` pesa **5207 tokens (o200k)**. As 19.450 de entrada da primeira rodada de 2.7.1 ≈ sobrecarga fixa (~12k) + documentação (~5–7k, conforme o tokenizador) + tarefa. A afirmação “19 mil tokens de documentação” **misturava sobrecarga do cliente com documentação**; o Core novo reduz a documentação em ~39% (proxy), mas a sobrecarga do CLI não depende do NextMD. Os números por tokenizador Claude oficial continuam **pendentes**.

## Onde os tokens vão em documentos (2.7.3)
Documentos dos exemplos (o200k): dashboard 254, calculadora 264, service-orders 1756. As causas de custo medidas nesta fase: ver `reuse-modes.md` (estilo repetido em linha vs. tokens de tema/componentes) e `failure-analysis.md` (reparos). **Não foi presumido** que nomes mais curtos economizam: nenhuma abreviação nova foi introduzida (a sintaxe da linguagem **não mudou** nesta fase).

Dados brutos: `docs/phase-2.7.4/token-audit.json`.
