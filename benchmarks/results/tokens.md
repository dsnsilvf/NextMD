# Token benchmark (real tokenizers)

Families: **o200k** = OpenAI GPT-4o family · **cl100k** = OpenAI GPT-4 family · **claude-legacy** = `@anthropic-ai/tokenizer` (Claude 1/2 era; proxy only, current Claude tokenizers are not public) · **chars/4** = the old estimate.

## 1. The same UI in different formats (benchmarks/samples)

### calculator
| format | chars | o200k | cl100k | claude-legacy | chars/4 | chars/4 error vs o200k |
|---|---:|---:|---:|---:|---:|---:|
| json-tree | 1783 | 526 | 528 | 534 | 446 | -15 % |
| mdx | 1532 | 419 | 414 | 447 | 383 | -9 % |
| nextmd | 832 | 251 | 255 | 267 | 208 | -17 % |

> mdx/json-tree samples are hand-written approximations (see benchmarks/samples/README.md), and exclude the component library they rely on.

## 2. NextMD examples: tokens per document and tokens per rendered component

| example | chars | o200k | cl100k | claude-legacy | components in doc | o200k tokens / component |
|---|---:|---:|---:|---:|---:|---:|
| button-states.mdx2 | 1048 | 312 | 327 | 339 | 14 | 22.3 |
| calculator.mdx2 | 832 | 251 | 255 | 267 | 13 | 19.3 |
| carousel.mdx2 | 670 | 233 | 239 | 243 | 12 | 19.4 |
| collections.mdx2 | 1096 | 368 | 374 | 404 | 10 | 36.8 |
| components.mdx2 | 514 | 176 | 179 | 181 | 12 | 14.7 |
| controlled-modals.mdx2 | 717 | 228 | 234 | 258 | 18 | 12.7 |
| custom-params.mdx2 | 822 | 245 | 245 | 262 | 13 | 18.8 |
| dashboard.mdx2 | 602 | 242 | 248 | 222 | 12 | 20.2 |
| diagram.mdx2 | 1054 | 407 | 411 | 407 | 20 | 20.4 |
| errors.mdx2 | 404 | 126 | 134 | 152 | 7 | 18.0 |
| external-states.mdx2 | 1158 | 345 | 362 | 408 | 6 | 57.5 |
| form-events.mdx2 | 569 | 156 | 164 | 174 | 7 | 22.3 |
| forms-advanced.mdx2 | 1109 | 322 | 327 | 376 | 10 | 32.2 |
| markdown-mix.mdx2 | 677 | 202 | 217 | 238 | 10 | 20.2 |
| modules.mdx2 | 359 | 115 | 119 | 117 | 15 | 7.7 |
| multiselect.mdx2 | 1056 | 323 | 333 | 351 | 14 | 23.1 |
| service-orders.mdx2 | 5721 | 1705 | 1740 | 1885 | 47 | 36.3 |
| simulator.mdx2 | 760 | 293 | 296 | 294 | 12 | 24.4 |
| streaming.mdx2 | 202 | 60 | 66 | 73 | 3 | 20.0 |
| strict-tolerant.mdx2 | 315 | 93 | 97 | 113 | 3 | 31.0 |
| themed.mdx2 | 811 | 269 | 275 | 266 | 15 | 17.9 |
| todo.mdx2 | 487 | 140 | 148 | 167 | 9 | 15.6 |

## 3. Capability catalog (the teaching prompt)

| catalog | chars | o200k | cl100k | claude-legacy | chars/4 |
|---|---:|---:|---:|---:|---:|
| basic (all components) | 3120 | 1024 | 1024 | 1114 | 780 |
| interactive (all components) | 6273 | 2025 | 2025 | 2168 | 1569 |
| full (all components) | 6442 | 2079 | 2079 | 2223 | 1611 |
| need-based for dashboard (metrics + charts) (7 components) | 2650 | 743 | 744 | 799 | 663 |
| need-based for form (inputs + submit) (7 components) | 2721 | 762 | 763 | 814 | 681 |
| need-based for diagram (canvas) (10 components) | 2849 | 836 | 837 | 890 | 713 |
| need-based for service orders (interactive app) (22 components) | 3652 | 1068 | 1069 | 1140 | 913 |

> A need-based catalog lists full signatures only for the components the host expects (e.g. from the user's request or the conversation so far) and the rest by bare name. It saves tokens on every request; it costs the model the signatures of components it was not told about — the validity effect of that trade is NOT measured here (it needs live generations; see docs/performance.md, "Not measured").

## 4. Verbosity of multi-step actions (current syntax)

| form | o200k | cl100k | claude-legacy |
|---|---:|---:|---:|
| `list of assignments  click=[a = 1, b = 2, c = 3]` | 22 | 22 | 19 |
| `three separate buttons-equivalent (one assignment each)` | 33 | 33 | 35 |
| `with list ops  click=items = list.push(items, {n: 1})` | 19 | 19 | 20 |

> No new grammar is proposed: the existing list form is already the cheapest of these.

