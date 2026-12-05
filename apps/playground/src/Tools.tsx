import { exampleOf } from '@nextmd/components/examples';
import { useState, useSyncExternalStore } from 'react';
import { TOKEN_DEFS, themeVars, resolveScheme, type Capabilities, type ComponentSpec, type Feature, type Registry } from '@nextmd/core';
import { FEATURES } from '@nextmd/core';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';
import { NextMDView } from '@nextmd/renderer-react';
import type { HostEvent, Instance, NextMD } from '@nextmd/host';
import { estTokens, listIds, setThemeToken } from './util';

const DEMO_THEMES = import.meta.glob('../../../themes/*.nmdtheme', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const demoName = (path: string) => /([\w-]+)\.nmdtheme$/.exec(path)![1]!;
const DEMO_START = '// demo-theme:start', DEMO_END = '// demo-theme:end';
/** Replaces the previously inserted demo theme (if any) with the chosen one + its @useTheme line. Pure text edit: the theme itself is the same .nmdtheme file the tests use. */
export function applyDemoTheme(source: string, name: string, text: string): string {
  const a = source.indexOf(DEMO_START), b = source.indexOf(DEMO_END);
  const rest = a >= 0 && b > a ? source.slice(0, a) + source.slice(b + DEMO_END.length).replace(/^\n/, '') : source;
  return `${DEMO_START}\n${text.trim()}\n@useTheme("${name}")\n${DEMO_END}\n${rest}`;
}
const box = 'rounded-md border border-line bg-surface px-2 py-1 text-xs outline-none focus:border-accent';
const btn = 'rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium hover:bg-surface2';

export function ThemePanel({ inst, source, setSource }: { inst: Instance; source: string; setSource(s: string): void }) {
  useSyncExternalStore((l) => inst.subscribe(l), () => inst.runtime.getVersion());
  const theme = inst.render().theme;
  const dark = document.documentElement.classList.contains('dark');
  const eff = resolveScheme(theme.mode, { mode: 'inherit', hostDark: dark, systemDark: dark });
  const vars = themeVars(theme, eff);
  const val = (k: string) => String(({ ...theme.base, ...(eff ? theme.dark : theme.light) } as Record<string, unknown>)[k] ?? '');
  const colors = ['primary', 'secondary', 'background', 'surface', 'text'];
  return (
    <div className="space-y-4 p-3 text-xs">
      <div>
        <div className="mb-2 font-semibold uppercase tracking-wide text-muted">Editor de tema <span className="font-normal normal-case">(reescreve o bloco @theme do documento)</span></div>
        <div className="grid grid-cols-2 gap-2">
          {colors.map((c) => <label key={c} className="flex items-center gap-2"><input type="color" className="h-7 w-9 rounded border border-line bg-surface p-0.5" value={/^#[0-9a-f]{6}$/i.test(val(c)) ? val(c) : '#6366f1'} onChange={(e) => setSource(setThemeToken(source, c, e.target.value))} /><span>{c}</span></label>)}
          <label className="flex items-center gap-2"><span className="w-14">radius</span><input type="range" min={0} max={32} value={Number(val('radius')) || 8} onChange={(e) => setSource(setThemeToken(source, 'radius', e.target.value))} /><span>{val('radius') || '—'}</span></label>
          <label className="flex items-center gap-2"><span className="w-14">density</span><select className={box} value={val('density') || 'comfortable'} onChange={(e) => setSource(setThemeToken(source, 'density', e.target.value))}>{['compact', 'comfortable', 'spacious'].map((d) => <option key={d}>{d}</option>)}</select></label>
          <label className="flex items-center gap-2"><span className="w-14">mode</span><select className={box} value={theme.mode ?? 'inherit'} onChange={(e) => setSource(setThemeToken(source, 'mode', e.target.value))}>{['inherit', 'light', 'dark', 'auto'].map((d) => <option key={d}>{d}</option>)}</select></label>
          <label className="flex items-center gap-2"><span className="w-14">palette</span><select className={box} value={val('palette')} onChange={(e) => setSource(setThemeToken(source, 'palette', e.target.value))}><option value="">—</option>{['indigo', 'ocean', 'forest', 'sunset', 'rose', 'mono'].map((d) => <option key={d}>{d}</option>)}</select></label>
          <label className="flex items-center gap-2"><span className="w-14">font</span><input className={box} defaultValue={val('font')} onBlur={(e) => e.target.value && setSource(setThemeToken(source, 'font', e.target.value))} placeholder="Inter" /></label>
        </div>
      </div>
      <div>
        <div className="mb-2 font-semibold uppercase tracking-wide text-muted">Temas de demonstração <span className="font-normal normal-case">(arquivos .nmdtheme em /themes, só estilo público)</span></div>
        <div className="flex flex-wrap gap-2">
          {Object.entries(DEMO_THEMES).map(([path, text]) => <button key={path} className={btn} onClick={() => setSource(applyDemoTheme(source, demoName(path), text))}>{demoName(path)}</button>)}
        </div>
      </div>
      <div>
        <div className="mb-1 font-semibold uppercase tracking-wide text-muted">Design tokens efetivos ({eff ? 'escuro' : 'claro'})</div>
        <table className="w-full border-collapse"><tbody>
          {TOKEN_DEFS.map((d) => { const v = val(d.name); return <tr key={d.name} className="border-b border-line"><td className="py-1 pr-2 font-mono font-semibold">{d.name}</td><td className="pr-2 font-mono">{v ? <>{d.type === 'color' ? <span className="mr-1 inline-block h-3 w-3 rounded-sm border border-line align-middle" style={{ background: v }} /> : null}{v}</> : <span className="text-muted">padrão</span>}</td><td className="text-muted">{d.doc}</td></tr>; })}
        </tbody></table>
        <div className="mt-2 text-muted">CSS aplicado ao documento (isolado do app hospedeiro):</div>
        <pre className="m-0 overflow-auto rounded-md border border-line bg-surface2 p-2 font-mono text-[11px]">{Object.entries(vars).map(([k, v]) => `${k}: ${v};`).join('\n') || '/* nenhuma variável: usa o tema padrão */'}</pre>
      </div>
    </div>
  );
}

function Mini({ spec, registry }: { spec: ComponentSpec; registry: Registry }) {
  const c = compile(exampleOf(spec), registry);
  return <div className="rounded-md border border-line bg-bg p-3"><NextMDView runtime={createRuntime(c.document, registry)} /></div>;
}
export function Explorer({ registry, onInsert }: { registry: Registry; onInsert(text: string): void }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const all = registry.all().filter((s) => `${s.name} ${s.category} ${s.doc}`.toLowerCase().includes(q.toLowerCase()));
  const cur = sel ? registry.get(sel) : undefined;
  return (
    <div className="flex h-full min-h-0 text-xs">
      <div className="w-48 shrink-0 overflow-auto border-r border-line">
        <input className={`${box} m-2 w-[calc(100%-1rem)]`} placeholder="Buscar componente…" value={q} onChange={(e) => setQ(e.target.value)} />
        {[...new Set(all.map((s) => s.category))].map((cat) => (
          <div key={cat}><div className="px-3 pt-2 text-[10px] font-semibold uppercase tracking-wide text-muted">{cat}</div>
            {all.filter((s) => s.category === cat).map((s) => <button key={s.name} onClick={() => setSel(s.name)} className={`block w-full px-3 py-1 text-left font-mono hover:bg-surface2 ${sel === s.name ? 'bg-surface2 text-accent' : ''}`}>@{s.name}</button>)}</div>
        ))}
      </div>
      <div className="min-w-0 flex-1 overflow-auto p-3">
        {cur ? (
          <div className="space-y-3">
            <div><div className="font-mono text-sm font-semibold">@{cur.name}</div><div className="text-muted">{cur.doc}</div>{cur.requires ? <div className="mt-1 text-warn">requer perfil {cur.requires}</div> : null}</div>
            <table className="w-full border-collapse"><thead><tr className="text-left text-muted"><th>prop</th><th>tipo</th><th>padrão</th><th>descrição</th></tr></thead><tbody>
              {cur.props.filter((p) => p.name !== 'id').map((p) => <tr key={p.name} className="border-t border-line align-top"><td className="py-1 pr-2 font-mono font-semibold">{p.name}{p.required ? '*' : ''}{p.positional === false ? <span className="font-normal text-muted"> (nome)</span> : null}</td><td className="pr-2 font-mono text-accent">{p.type === 'enum' ? p.values!.join('|') : p.type}</td><td className="pr-2 font-mono">{p.default === undefined ? '' : JSON.stringify(p.default)}</td><td>{p.doc}</td></tr>)}
            </tbody></table>
            {exampleOf(cur) ? <><pre className="m-0 overflow-auto rounded-md border border-line bg-surface2 p-2 font-mono text-[11px]">{exampleOf(cur)}</pre><div className="flex gap-2"><button className={btn} onClick={() => onInsert(cur.example!)}>Inserir no documento</button></div><Mini spec={cur} registry={registry} /></> : null}
          </div>
        ) : <div className="text-muted">Selecione um componente para ver schema, exemplo e preview.</div>}
      </div>
    </div>
  );
}

export function EventMonitor({ events, inst, clear, autoReply, setAutoReply }: { events: HostEvent[]; inst: Instance; clear(): void; autoReply: boolean; setAutoReply(v: boolean): void }) {
  return (
    <div className="space-y-2 p-3 text-xs">
      <div className="flex items-center gap-3"><button className={btn} onClick={clear}>Limpar</button><label className="flex items-center gap-1.5"><input type="checkbox" checked={autoReply} onChange={(e) => setAutoReply(e.target.checked)} />responder automaticamente (sucesso em 800 ms)</label></div>
      <div className="text-muted">Eventos externos (<code>emit</code>) chegam aqui como o hospedeiro os receberia. O documento nunca executa rede ou operações privilegiadas — valide sempre no backend.</div>
      {events.length === 0 ? <div className="text-muted">Nenhum evento ainda. Clique em um botão com <code>emit</code> (exemplo “Formulário com eventos”).</div> : null}
      {[...events].reverse().map((e) => (
        <div key={e.requestId + e.timestamp} className="rounded-md border border-line bg-surface p-2">
          <div className="flex items-center gap-2"><span className="font-mono font-semibold text-accent">{e.name}</span><span className="text-muted">#{e.requestId} · {new Date(e.timestamp).toLocaleTimeString()}</span>
            <span className="ml-auto flex gap-1"><button className={btn} onClick={() => inst.respond(e.requestId, { data: { ok: true } })}>✓ responder</button><button className={btn} onClick={() => inst.respond(e.requestId, { error: 'Falha simulada' })}>✕ erro</button></span></div>
          <pre className="m-0 mt-1 overflow-auto font-mono text-[11px]">{JSON.stringify(e.payload, null, 2)}</pre>
        </div>
      ))}
    </div>
  );
}

export function PatchPanel({ inst, source }: { inst: Instance; source: string }) {
  useSyncExternalStore((l) => inst.subscribe(l), () => inst.runtime.getVersion());
  const ids = listIds(inst.compiled.ast);
  const [text, setText] = useState('@patch("revenue", title="Receita (patch)") {\n  Jan: 12000\n  Fev: 18000\n  Mar: 32000\n}');
  const [msg, setMsg] = useState<string>('');
  const apply = () => { const r = inst.applyPatch(text); setMsg(r.ok ? `✓ aplicado → versão ${r.version}` : r.diagnostics.map((d) => `✕ ${d.code}: ${d.message}`).join('\n')); };
  return (
    <div className="space-y-2 p-3 text-xs">
      <div className="text-muted">Versão do documento: <b className="text-fg">{inst.version}</b> · ids estáveis: {ids.length ? ids.map((i) => <code key={i} className="mr-1 rounded bg-surface2 px-1">{i}</code>) : <span>nenhum (adicione <code>id="x"</code> aos componentes, ex.: <code>@chart.bar(id="revenue")</code>)</span>}</div>
      <textarea spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} rows={9} className={`${box} w-full font-mono`} />
      <div className="flex flex-wrap gap-2">
        <button className={btn} onClick={apply}>Aplicar patch</button>
        <button className={btn} disabled={!inst.canUndo} onClick={() => { setMsg(inst.undo() ? '↶ revertido' : 'nada a reverter'); }}>Desfazer</button>
        <button className={btn} onClick={() => setText('@patch(base=' + inst.version + ')\n  @set("revenue", title="Novo título")\n  @insert(after="revenue") {\n    @metric("Inserido", 1)\n  }\n  @remove("clientes")')}>Exemplo em bloco</button>
        <button className={btn} onClick={() => setText('@patch(base=999) {\n  @remove("revenue")\n}')}>Exemplo de conflito</button>
      </div>
      <pre className={`m-0 whitespace-pre-wrap font-mono text-[11px] ${msg.startsWith('✓') || msg.startsWith('↶') ? 'text-ok' : 'text-err'}`}>{msg}</pre>
      <div className="text-muted">Patches alteram a representação interna (IR) sem regenerar o documento e preservam o estado. Editar o texto do documento recarrega a partir do código-fonte. Tamanho do documento: {estTokens(source)} tokens ≈ vs. patch: {estTokens(text)} ≈.</div>
    </div>
  );
}

export function CapsPanel({ nm, caps, setCaps }: { nm: NextMD; caps: Capabilities; setCaps(c: { profile?: 'basic' | 'interactive' | 'full'; allow?: Feature[]; deny?: Feature[] }): void }) {
  const catalog = nm.catalog({ allow: [...caps.features] });
  return (
    <div className="space-y-3 p-3 text-xs">
      <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">Perfil do cliente:</span>
        {(['basic', 'interactive', 'full'] as const).map((p) => <button key={p} onClick={() => setCaps({ profile: p })} className={`${btn} ${caps.profile === p ? 'border-accent text-accent' : ''}`}>{p}</button>)}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1">{FEATURES.map((f) => <label key={f} className="flex items-center gap-1"><input type="checkbox" checked={caps.features.has(f)} onChange={(e) => setCaps(e.target.checked ? { allow: [...caps.features, f] } : { allow: [...caps.features].filter((x) => x !== f) })} />{f}</label>)}</div>
      <div className="text-muted">Recursos não suportados degradam com elegância (o conteúdo continua visível). O documento não consegue ampliar estas permissões.</div>
      <div className="font-semibold">Catálogo para a IA <span className="font-normal text-muted">({catalog.length} caracteres ≈ {estTokens(catalog)} tokens)</span></div>
      <pre className="m-0 max-h-80 overflow-auto whitespace-pre-wrap rounded-md border border-line bg-surface2 p-2 font-mono text-[11px]">{catalog}</pre>
    </div>
  );
}
export { createDefaultRegistry };
