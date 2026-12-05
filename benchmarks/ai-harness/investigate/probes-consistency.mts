/** Phase 2.7.4.1 — executable evidence for the language-consistency findings (no model calls). Output: docs/phase-2.7.4.1/data/probes-consistency.txt */
import { writeFileSync } from 'node:fs';
import { createHost } from '@nextmd/host';
const out: string[] = [];
const t = (id: string, src: string) => { const inst = createHost({ security: { profile: 'trusted' } } as never).create({ source: src } as never); inst.runtime.setSurface({ width: 800 }); const d = [...inst.diagnostics, ...inst.runtime.render().diagnostics].filter((x) => x.severity !== 'info'); out.push(`${(d.length ? d[0]!.severity.toUpperCase() : 'OK').padEnd(8)} ${id.padEnd(34)} ${src.replace(/\n/g, ' ⏎ ')}${d.length ? '   -> ' + d.slice(0, 2).map((x: any) => `${x.code}: ${x.message.slice(0, 80)}`).join(' | ') : ''}`); };
const B = (a: string) => `@box(${a}) {\n@badge("a")\n}`, C = (s: string) => `@canvas(100,100) {\n${s}\n}`;
t('hyphen-enum-bare', B('ease=ease-in-out, transition=200')); t('hyphen-enum-quoted', B('ease="ease-in-out", transition=200'));
t('two-word-enum-bare', B('origin=top left')); t('two-word-enum-quoted', B('origin="top left"'));
t('row-items+align', '@row(items=center, align=end) {\n@badge("a")\n}'); t('box-align', B('align=center'));
t('variant-button-danger', '@button("x", variant=danger)'); t('variant-button-destructive', '@button("x", variant=destructive)');
t('variant-badge-danger', '@badge("x", variant=danger)'); t('variant-badge-destructive', '@badge("x", variant=destructive)');
t('none-on-box-shadow', B('shadow=none')); t('none-on-shape-shadow', C('@rect(0,0,10,10, shadow=none)')); t('none-on-shape-fill', C('@rect(0,0,10,10, fill=none)'));
t('star-rotation', C('@star(50,50,20, rotation=10)')); t('star-rotate', C('@star(50,50,20, rotate=10)')); t('ellipse-rotation', C('@ellipse(50,50,20,10, rotation=10)')); t('ellipse-rotate', C('@ellipse(50,50,20,10, rotate=10)'));
t('canvas-text-color-bold', C('@text(50,50,"hi", color="#f00", bold=true)')); t('canvas-text-fg', C('@text(50,50,"hi", fg="#f00")')); t('canvas-text-weight', C('@text(50,50,"hi", weight=bold)'));
t('flow-text-color-bold', '@text("hi", color="#f00", bold=true)'); t('flow-text-fg-weight', '@text("hi", fg="#f00", weight=bold)');
t('box-w-h', B('w=100, h=50')); t('canvas-w-h', '@canvas(w=100, h=50) {\n@circle(5,5,2)\n}'); t('rect-w-h', C('@rect(0,0,w=10,h=10)')); t('chart-height', '@chart.bar(height=200)\nA: 1'); t('chart-h', '@chart.bar(h=200)\nA: 1'); t('shell-height', '@shell(height=300) {\n@main {\n@badge("a")\n}\n}'); t('shell-h', '@shell(h=300) {\n@main {\n@badge("a")\n}\n}');
t('stroke-color', C('@circle(50,50,20, stroke="#000", strokeWidth=3)')); t('stroke-as-width', C('@circle(50,50,20, stroke=3)')); t('box-border-bw', B('border="#000", bw=3'));
t('interp-md-line', '@state n = 1\nCount: {{ n }}'); t('interp-string-arg', '@state n = 1\n@badge("Count: {{ n }}")'); t('interp-concat', '@state n = 1\n@badge("Count: " + n)');
writeFileSync('docs/phase-2.7.4.1/data/probes-consistency.txt', out.join('\n') + '\n'); console.log(out.join('\n'));
