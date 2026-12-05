import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { SPEC_VERSION, resolveCapabilities, type CapabilityInput, type Diagnostic, type Feature } from '@nextmd/core';
import { bundleProject, formatSource, mapLine, unpackBundle } from '@nextmd/parser';
import { createNextMD, type HostEvent, type Instance } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { lazy, Suspense } from 'react';
import { Chat } from './Chat';
const Labs = lazy(() => import('./Labs'));
const Gallery = lazy(() => import('./Gallery'));
import { DEFAULT_SEC, SecurityLab, type PendingRequest, type SecConfig } from './Security';
import { Editor } from './Editor';
import { examples } from './examples';
import { AstView, Problems, StateInspector } from './Panels';
import { CapsPanel, EventMonitor, Explorer, PatchPanel, ThemePanel } from './Tools';
import { listModules } from './util';
import { MeasurePanel, decodeShare } from './Measure';
import type { Symbols } from './language';

type Tab = 'preview' | 'measure' | 'gallery' | 'ast' | 'state' | 'theme' | 'explorer' | 'events' | 'patch' | 'caps' | 'security' | 'labs';
const TABS: [Tab, string][] = [['preview', 'Preview'], ['measure', 'Medidas'], ['gallery', 'Galeria'], ['ast', 'AST'], ['state', 'Estado'], ['theme', 'Tema'], ['explorer', 'Componentes'], ['events', 'Eventos'], ['security', 'Segurança'], ['labs', 'Labs'], ['patch', 'Patch'], ['caps', 'Capacidades']];
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } };
const load = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

export function App() {
  const nm = useMemo(() => createNextMD({ security: { profile: 'trusted' } }), []);
  const [view, setView] = useState<'editor' | 'chat'>('editor');
  const [source, setSource] = useState(() => decodeShare(location.hash) ?? load('nextmd-source') ?? examples[0]?.source ?? '');
  const [width, setWidth] = useState<number | null>(null);
  const [project, setProject] = useState<Record<string, string> | null>(null);
  const [active, setActive] = useState('main.mdx2');
  const [tab, setTab] = useState<Tab>('preview');
  const [mobilePane, setMobilePane] = useState<'editor' | 'preview'>('editor');
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const [showProblems, setShowProblems] = useState(true);
  const [jump, setJump] = useState<{ line: number; col: number; n: number } | null>(null);
  const [streamPos, setStreamPos] = useState<number | null>(null);
  const [speed, setSpeed] = useState(8);
  const [caps, setCaps] = useState<CapabilityInput>('full');
  const [strict, setStrict] = useState(false);
  const [events, setEvents] = useState<HostEvent[]>([]);
  const [autoReply, setAutoReply] = useState(false);
  const autoRef = useRef(autoReply); autoRef.current = autoReply;
  const [sec, setSec] = useState<SecConfig>(DEFAULT_SEC);
  const [requests, setRequests] = useState<PendingRequest[]>([]);

  useEffect(() => { document.documentElement.classList.toggle('dark', dark); save('nextmd-theme', dark ? 'dark' : 'light'); }, [dark]);
  useEffect(() => { if (!project) save('nextmd-source', source); }, [source, project]);

  const bundle = useMemo(() => (project ? bundleProject(project) : null), [project]);
  const fullText = bundle ? bundle.source : source;
  const deferred = useDeferredValue(fullText);
  const editorValue = project ? project[active] ?? '' : source;
  const setEditorValue = (v: string) => { if (project) setProject({ ...project, [active]: v }); else setSource(v); };

  // ---- the document instance (real host API) ----
  const prev = useRef<Instance | null>(null);
  const lastSrc = useRef('');
  const inst = useMemo(() => {
    lastSrc.current = deferred;
    const events = sec.allowEvents.split(',').map((x) => x.trim()).filter(Boolean);
    const i: Instance = nm.create({
      source: deferred, capabilities: caps, mode: strict ? 'strict' : 'tolerant', restore: prev.current?.getState(),
      security: sec.profile === 'legacy' ? undefined : { profile: sec.profile, patches: sec.patches, ...(sec.lock !== 'default' ? { interactionLock: sec.lock } : {}) },
      ...(sec.profile === 'legacy' && !events.length ? {} : { events }),
      onPermissionRequest: (req, info) => setRequests((x) => [...x, { req, info, at: Date.now() }]),
      onEvent: (e) => { setEvents((x) => [...x.slice(-49), e]); if (autoRef.current) setTimeout(() => i.respond(e.requestId, { data: { ok: true } }), 800); },
    });
    return i;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nm, caps, strict, sec]);
  useEffect(() => { prev.current = inst; return () => nm.destroy(inst.id); }, [inst, nm]);
  useEffect(() => { if (streamPos === null && lastSrc.current !== deferred) { lastSrc.current = deferred; inst.update(deferred); } }, [inst, deferred, streamPos]);

  // ---- streaming simulator (instance.createStream) ----
  const streamRef = useRef<{ inst: Instance; stream: ReturnType<Instance['createStream']> } | null>(null);
  const [streamInst, setStreamInst] = useState<Instance | null>(null);
  const startStream = () => {
    const i = nm.create({ capabilities: caps, mode: strict ? 'strict' : 'tolerant', onEvent: (e) => setEvents((x) => [...x.slice(-49), e]) });
    streamRef.current = { inst: i, stream: i.createStream() }; setStreamInst(i); setStreamPos(0); setTab('preview'); setMobilePane('preview');
  };
  useEffect(() => {
    if (streamPos === null || !streamRef.current) return;
    if (streamPos >= fullText.length) { streamRef.current.stream.finish(); const t = setTimeout(() => { setStreamPos(null); setStreamInst(null); nm.destroy(streamRef.current!.inst.id); streamRef.current = null; }, 900); return () => clearTimeout(t); }
    const t = setTimeout(() => { streamRef.current!.stream.write(fullText.slice(streamPos, streamPos + speed)); setStreamPos(streamPos + speed); }, 40);
    return () => clearTimeout(t);
  }, [streamPos, speed, fullText, nm]);

  const shown = streamInst ?? inst;
  useSyncExternalStore((l) => shown.subscribe(l), () => shown.runtime.getVersion());
  const rendered = shown.render();
  const rawDiags = useMemo<Diagnostic[]>(() => {
    const seen = new Set<string>();
    return shown.diagnostics.filter((d) => { const k = `${d.code}:${d.span.start.line}:${d.span.start.col}:${d.message}`; return seen.has(k) ? false : (seen.add(k), true); })
      .sort((a, b) => a.span.start.line - b.span.start.line || a.span.start.col - b.span.start.col);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, rendered]);
  const located = rawDiags.map((d) => { const m = bundle ? mapLine(bundle.map, d.span.start.line) : null; return { d, file: m?.file, line: m ? m.line : d.span.start.line }; });
  const editorDiags = located.filter((x) => !bundle || x.file === active).map((x) => ({ ...x.d, span: { start: { ...x.d.span.start, line: x.line }, end: { ...x.d.span.end, line: x.d.span.end.line - (x.d.span.start.line - x.line) } } }));
  const counts = { error: rawDiags.filter((d) => d.severity === 'error').length, warning: rawDiags.filter((d) => d.severity === 'warning').length };

  const symbolsRef = useRef<Symbols>({ states: [], computeds: [], components: [] });
  symbolsRef.current = { states: inst.runtime.store.stateNames(), computeds: inst.runtime.store.computedNames(), components: inst.compiled.ast.children.flatMap((n) => (n.type === 'Component' ? [n.name] : [])) };
  const getSymbols = useCallback(() => symbolsRef.current, []);

  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([fullText], { type: 'text/plain;charset=utf-8' }));
    Object.assign(document.createElement('a'), { href: url, download: 'document.mdx2' }).click(); URL.revokeObjectURL(url);
  };
  const importFile = (f: File | undefined) => { f?.text().then((t) => { setProject(null); setSource(t); }); };
  const btn = 'rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium hover:bg-surface2 transition';
  const resolved = resolveCapabilities(caps);
  const setCapsX = (c: { profile?: 'basic' | 'interactive' | 'full'; allow?: Feature[]; deny?: Feature[] }) => setCaps(c.profile && !c.allow && !c.deny ? c.profile : c);
  const modules = project ? [] : listModules(source);
  const insert = (t: string) => setEditorValue(editorValue.replace(/\n*$/, '\n\n') + t + '\n');

  return (
    <div className="flex h-full flex-col bg-bg text-fg">
      <header className="flex flex-wrap items-center gap-2 border-b border-line bg-surface px-3 py-2">
        <div className="mr-2 flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-sm font-bold text-white">N</span>
          <div className="leading-tight"><div className="text-sm font-semibold">NextMD <span className="font-normal text-muted">Playground</span></div><div className="hidden text-[11px] text-muted sm:block">A reactive, AI-native document language</div></div>
        </div>
        <div className="flex overflow-hidden rounded-md border border-line text-xs font-medium">
          {(['editor', 'chat'] as const).map((v) => <button key={v} onClick={() => setView(v)} className={`px-2.5 py-1 ${view === v ? 'bg-accent text-white' : 'bg-surface hover:bg-surface2'}`}>{v === 'editor' ? 'Editor' : 'Chat'}</button>)}
        </div>
        {view === 'editor' ? <>
          <select aria-label="Exemplos" className={btn} value="" onChange={(e) => { const ex = examples.find((x) => x.id === e.target.value); if (ex) { setProject(null); setSource(ex.source); setStreamPos(null); } }}>
            <option value="" disabled>Exemplos…</option>
            {examples.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
          </select>
          <button className={btn} onClick={startStream} title="Envia o documento ao instance.createStream() em pedaços">▶ Streaming</button>
          <label className="flex items-center gap-1 text-[11px] text-muted">vel.<input type="range" min={1} max={60} value={speed} onChange={(e) => setSpeed(+e.target.value)} className="w-16" />{speed} c/tick</label>
          <button className={btn} onClick={() => { const f = unpackBundle(fullText); setProject(f); setActive(f['main.mdx2'] ? 'main.mdx2' : Object.keys(f)[0]!); }} title="Cada @module vira um arquivo">Dividir em arquivos</button>
          {project ? <button className={btn} onClick={() => { setSource(bundle!.source); setProject(null); }} title="Une os arquivos em um único documento">Gerar documento único</button> : null}
          <label className={`${btn} cursor-pointer`}>Importar<input type="file" accept=".mdx2,.md,.txt" className="hidden" onChange={(e) => importFile(e.target.files?.[0])} /></label>
          <button className={btn} onClick={() => { const r = formatSource(editorValue); if (r.ok) setEditorValue(r.text); else alert('Não formatado: o documento tem erros de sintaxe.\n' + (r.diagnostics.find((d) => d.severity === 'error')?.message ?? '')); }} title="Formata o documento (idêntico a `nextmd fmt`)">Formatar</button>
          <button className={btn} onClick={exportFile}>Exportar .mdx2</button>
        </> : null}
        <div className="ml-auto flex items-center gap-2">
          <button className={btn} onClick={() => setStrict(!strict)} title="Tolerante: renderiza o que for válido (edição/streaming). Strict: todo aviso é erro e documentos com erro não são renderizados.">Validação: {strict ? 'strict' : 'tolerante'}</button>
          <span className="hidden text-[11px] text-muted sm:inline">spec v{SPEC_VERSION} · perfil {resolved.profile}</span>
          <button className={btn} onClick={() => setDark(!dark)} aria-label="Alternar tema">{dark ? '☀ Claro' : '☾ Escuro'}</button>
        </div>
      </header>

      {view === 'chat' ? <main className="min-h-0 flex-1"><Chat nm={nm} /></main> : <>
        <div className="flex border-b border-line md:hidden">
          {(['editor', 'preview'] as const).map((p) => <button key={p} onClick={() => setMobilePane(p)} className={`flex-1 py-2 text-sm font-medium ${mobilePane === p ? 'border-b-2 border-accent' : 'text-muted'}`}>{p === 'editor' ? 'Editor' : 'Preview'}</button>)}
        </div>
        <main className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-2">
          <section className={`${mobilePane === 'editor' ? 'flex' : 'hidden'} min-h-0 flex-col border-line md:flex md:border-r`}>
            {project || modules.length ? (
              <div className="flex flex-wrap items-center gap-1 border-b border-line bg-surface px-2 py-1 text-xs">
                {project ? Object.keys(project).map((f) => <button key={f} onClick={() => setActive(f)} className={`rounded px-2 py-0.5 font-mono ${f === active ? 'bg-accent text-white' : 'hover:bg-surface2'}`}>{f}</button>)
                  : <><span className="text-muted">módulos virtuais:</span>{modules.map((m) => <button key={m.name} onClick={() => setJump({ line: m.line, col: 1, n: Math.random() })} className="rounded px-2 py-0.5 font-mono hover:bg-surface2">{m.name}</button>)}</>}
              </div>
            ) : null}
            <div className="min-h-0 flex-1"><Editor value={editorValue} onChange={(v) => { setEditorValue(v); if (streamPos !== null) { setStreamPos(null); setStreamInst(null); } }} diagnostics={editorDiags} registry={nm.registry} getSymbols={getSymbols} jump={jump} /></div>
            <div className="border-t border-line bg-surface">
              <button onClick={() => setShowProblems(!showProblems)} className="flex w-full items-center gap-3 px-3 py-1.5 text-left text-xs font-medium">
                <span>{showProblems ? '▾' : '▸'} Problemas</span>
                <span className="text-err">● {counts.error}</span><span className="text-warn">▲ {counts.warning}</span>
                {streamPos !== null ? <span className="text-info">streaming… {Math.round((streamPos / Math.max(1, fullText.length)) * 100)}%</span> : null}
              </button>
              {showProblems ? <div className="max-h-44 overflow-auto border-t border-line"><Problems items={located.map((x) => ({ ...x.d, message: (x.file ? `[${x.file}] ` : '') + x.d.message }))} onJump={(d) => { const loc = located.find((x) => x.d.code === d.code && x.d.span === d.span || x.d.span === d.span); if (loc?.file) setActive(loc.file); setMobilePane('editor'); setJump({ line: loc?.line ?? d.span.start.line, col: d.span.start.col, n: Math.random() }); }} /></div> : null}
            </div>
          </section>

          <section className={`${mobilePane === 'preview' ? 'flex' : 'hidden'} min-h-0 flex-col md:flex`}>
            <div className="flex gap-1 overflow-x-auto border-b border-line bg-surface px-2 pt-1.5" role="tablist">
              {TABS.map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`-mb-px shrink-0 rounded-t-md border-b-2 px-3 py-1.5 text-xs font-medium ${tab === id ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg'}`}>{label}</button>)}
            </div>
            <div className="min-h-0 flex-1 overflow-auto">
              {tab === 'preview' ? <div className="mx-auto p-5" style={{ maxWidth: width ?? 896 }}><div className="mb-2 flex gap-1 text-xs" role="group" aria-label="Largura da superfície">{([['Auto', null], ['390', 390], ['768', 768], ['1024', 1024]] as const).map(([l, w]) => <button key={l} aria-pressed={width === w} onClick={() => setWidth(w)} className={`rounded border px-2 py-0.5 ${width === w ? 'border-accent text-fg' : 'border-line text-muted'}`}>{l}</button>)}</div>{shown.rejected ? <div role="alert" className="mb-3 rounded-md border border-err/40 bg-err/10 px-3 py-2 text-sm text-err">Documento rejeitado pelo modo strict: corrija os erros listados em Problemas.</div> : null}<NextMDView runtime={shown.runtime} /></div> : null}
              {tab === 'measure' ? <MeasurePanel source={editorValue} setSource={setEditorValue} inst={shown} /> : null}
              {tab === 'ast' ? <AstView doc={shown.compiled.ast} /> : null}
              {tab === 'state' ? <StateInspector rt={shown.runtime} /> : null}
              {tab === 'theme' ? <ThemePanel inst={shown} source={editorValue} setSource={setEditorValue} /> : null}
              {tab === 'explorer' ? <Explorer registry={nm.registry} onInsert={insert} /> : null}
              {tab === 'events' ? <EventMonitor events={events} inst={shown} clear={() => setEvents([])} autoReply={autoReply} setAutoReply={setAutoReply} /> : null}
              {tab === 'security' ? <SecurityLab nm={nm} inst={shown} sec={sec} setSec={setSec} requests={requests.filter((r) => r.req.open)} resolve={(r) => setRequests((x) => x.filter((y) => y !== r))} preview={<NextMDView runtime={shown.runtime} />} /> : null}
              {tab === 'gallery' ? <Suspense fallback={null}><Gallery /></Suspense> : null}
              {tab === 'labs' ? <Suspense fallback={null}><Labs /></Suspense> : null}
              {tab === 'patch' ? <PatchPanel inst={inst} source={fullText} /> : null}
              {tab === 'caps' ? <CapsPanel nm={nm} caps={resolved} setCaps={setCapsX} /> : null}
            </div>
          </section>
        </main>
      </>}
    </div>
  );
}
