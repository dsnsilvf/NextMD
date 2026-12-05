import { useMemo, useRef, useState, useEffect } from 'react';
import { createHost, type Instance } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';
import { hitTest, buildScene, GEOMETRY_LIMITS, type ShapeInput } from '@nextmd/canvas';
import { createDefaultRegistry } from '@nextmd/components';
import { compile, createRuntime } from '@nextmd/runtime';
import { CapabilityBroker, ResourceBroker, createIsolatedView, registerDefaultCapabilities, type IsolatedView } from '@nextmd/isolated';
import type { RElement } from '@nextmd/core';
import { geistBytes } from './fonts';

/** Labs: every control calls the public SDK (createHost, inspectStyle, setStyling, Surface, buildScene/hitTest, createIsolatedView). No lab-only behaviour. */
const box = 'rounded border border-line bg-surface p-2 text-xs';
const btn = 'rounded border border-line bg-surface px-2 py-0.5 text-[11px] hover:bg-surface2';
const pre = 'max-h-56 overflow-auto rounded bg-surface2 p-2 font-mono text-[11px]';
const SAMPLE = '@theme {\n  primary: "#4f46e5"\n}\n@style(alerta) {\n  bg: "#fee2e2"\n  fg: "#991b1b"\n  rounded: 8\n  @hover {\n    bg: "#fecaca"\n  }\n}\n@card(id=c1, style=alerta, pad=12) {\n  Olá\n  @button("Ok", id=b1)\n}';

export function ThemeLab() {
  const [src, setSrc] = useState(SAMPLE), [mode, setMode] = useState<'extend' | 'replace' | 'unstyled'>('extend'), [node, setNode] = useState('c1'), [hc, setHc] = useState(false);
  const nm = useMemo(() => createHost({ security: { profile: 'trusted' } }), []);
  const inst: Instance = useMemo(() => nm.create({ source: src }), [nm, src]);
  useEffect(() => { inst.setStyling({ mode }); }, [inst, mode]);
  const report = useMemo(() => inst.accessibilityReport(), [inst]);
  return <div className="grid gap-2 p-2 md:grid-cols-2">
    <div className="grid gap-2"><textarea className={`${box} h-48 font-mono`} value={src} onChange={(e) => setSrc(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2">{(['extend', 'replace', 'unstyled'] as const).map((m) => <button key={m} className={`${btn} ${mode === m ? 'bg-accent text-white' : ''}`} onClick={() => setMode(m)}>{m}</button>)}
        <label className="text-[11px]"><input type="checkbox" checked={hc} onChange={(e) => setHc(e.target.checked)} /> alto contraste (host)</label></div>
      <div className={box}><NextMDView runtime={inst.runtime} highContrast={hc} /></div></div>
    <div className="grid gap-2"><label className="text-[11px]">Nó (id=) <input className="rounded border border-line bg-surface px-1" value={node} onChange={(e) => setNode(e.target.value)} /></label>
      <pre className={pre}>{JSON.stringify(inst.inspectStyle(node), (k, v) => (k === 'schema' ? undefined : v), 1)}</pre>
      <div className={box}>Acessibilidade: {report.issues.length} problema(s), {report.checked} par(es) de cor verificados, {report.skipped} ignorados<pre className={pre}>{JSON.stringify(report.issues, null, 1)}</pre></div></div></div>;
}

export function SurfaceLab() {
  const [type, setType] = useState<'inline' | 'panel' | 'application' | 'canvas'>('panel'), [w, setW] = useState(600);
  const nm = useMemo(() => createHost({ security: { profile: 'trusted' } }), []);
  const src = '@grid(cols=surface.width < 500 ? 1 : 3) {\n  @card {\n    A\n  }\n  @card {\n    B\n  }\n  @card {\n    C\n  }\n}\n@shell {\n  @main {\n    surface: {{ surface.type }} {{ surface.width }}px\n  }\n}';
  const inst = useMemo(() => nm.create({ source: src, surface: nm.createSurface({ type, maxWidth: 900, maxHeight: 600 }) }), [nm, type]);
  useEffect(() => { inst.runtime.setSurface({ width: w, height: 400 } as never); }, [inst, w]);
  return <div className="grid gap-2 p-2"><div className="flex items-center gap-2">{(['inline', 'panel', 'application', 'canvas'] as const).map((t) => <button key={t} className={`${btn} ${type === t ? 'bg-accent text-white' : ''}`} onClick={() => setType(t)}>{t}</button>)}
    <input type="range" min={200} max={900} value={w} onChange={(e) => setW(+e.target.value)} /><span className="text-[11px]">{w}px</span></div>
    <div className={box} style={{ width: w, maxWidth: '100%' }}><NextMDView runtime={inst.runtime} /></div>
    <pre className={pre}>{JSON.stringify(inst.inspectPrivileged(), null, 1)}</pre></div>;
}

export function GeometryLab() {
  const [src, setSrc] = useState('@canvas(300, 140) {\n  @rect(10, 10, 90, 90, id=a, fill=teal, radius=12)\n  @star(160, 55, 38, id=b, fill=gold, dash=[4,3], stroke=black)\n  @ring(250, 55, 40, inner=22, sweep=270, id=c, fill=indigo)\n}'), [hit, setHit] = useState('');
  const reg = useMemo(() => createDefaultRegistry(), []);
  const scene = useMemo(() => { const c = compile(src, reg); const cv = createRuntime(c.document, reg).render().nodes.find((n): n is RElement => n.type === 'element' && n.name === 'canvas'); return cv ? buildScene(cv as unknown as ShapeInput) : undefined; }, [src, reg]);
  const nm = useMemo(() => createHost({ security: { profile: 'trusted' } }), []); const inst = useMemo(() => nm.create({ source: src }), [nm, src]);
  const onMove = (e: React.MouseEvent) => { const svg = (e.currentTarget as HTMLElement).querySelector('svg'); if (!svg || !scene) return; const r = svg.getBoundingClientRect(); const [vx, vy, vw, vh] = scene.viewBox; const x = vx + ((e.clientX - r.left) / r.width) * vw, y = vy + ((e.clientY - r.top) / r.height) * vh; const h = hitTest(scene, { x, y }, { tolerance: 2 }); setHit(`(${x.toFixed(1)}, ${y.toFixed(1)}) → ${h.id ?? 'nada'} · testados ${h.tested}${h.exceeded ? ' (orçamento esgotado)' : ''}`); };
  return <div className="grid gap-2 p-2 md:grid-cols-2"><textarea className={`${box} h-48 font-mono`} value={src} onChange={(e) => setSrc(e.target.value)} />
    <div className="grid gap-2"><div className={box} onMouseMove={onMove}><NextMDView runtime={inst.runtime} /></div><div className={box}>{hit || 'mova o mouse sobre o desenho'}</div>
      <pre className={pre}>{JSON.stringify({ limites: GEOMETRY_LIMITS, diagnosticos: scene?.diagnostics }, null, 1)}</pre></div></div>;
}

export function IsolationLab() {
  const host = useRef<HTMLDivElement>(null); const view = useRef<IsolatedView | undefined>(undefined);
  const [log, setLog] = useState<string[]>([]), [grant, setGrant] = useState(false), [state, setState] = useState('—'), [hc, setHc] = useState(false);
  const [src, setSrc] = useState('@permissions {\n  events.external: "feedback.send"\n}\n@state r = idle()\n@card {\n  # Dentro do sandbox\n  @button("Enviar", click=emit("feedback.send", { ok: true }, "r"))\n}\n@if r.status == "success" {\n  Recebido\n}');
  const push = (m: string) => setLog((l) => [m, ...l].slice(0, 30));
  const mount = async () => {
    view.current?.terminate('remount');
    const [{ default: js }, { default: css }, { default: wk }] = await Promise.all([import('./guest.generated.js?raw'), import('./guest.generated.css?raw'), import('./guest.generated.worker.js?raw')]);
    const broker = new CapabilityBroker((a) => push(`audit ${a.capability}:${a.scope} → ${a.outcome}`)), resources = new ResourceBroker();
    registerDefaultCapabilities(broker, resources, (e) => { push(`host recebeu ${e.name}`); return { ok: true }; });
    if (grant) broker.grant('events.emit', 'feedback.send');
    const gb = await geistBytes(), fonts = gb ? [{ family: 'Geist', data: gb.slice(0), weight: '100 900' }] : undefined;
    view.current = createIsolatedView({ container: host.current!, source: src, guestScript: js, guestCss: css, workerScript: wk, broker, resources, watchdog: { intervalMs: 500, timeoutMs: 4000 }, config: { profile: 'untrusted', surface: { type: 'panel', width: 420, height: 260 }, allowedEvents: ['feedback.send'], highContrast: hc, fonts }, onTerminated: (r) => { push(`terminado: ${r}`); setState('destroyed'); }, onViolation: (k, d) => push(`violação ${k}: ${d}`), onReady: () => setState('locked') });
    setState('montando');
  };
  useEffect(() => () => view.current?.terminate('unmount'), []);
  return <div className="grid gap-2 p-2 md:grid-cols-2"><div className="grid gap-2"><textarea className={`${box} h-40 font-mono`} value={src} onChange={(e) => setSrc(e.target.value)} />
    <div className="flex flex-wrap items-center gap-2"><label className="text-[11px]"><input type="checkbox" checked={grant} onChange={(e) => setGrant(e.target.checked)} /> conceder events.emit:feedback.send</label>
      <label className="text-[11px]"><input type="checkbox" checked={hc} onChange={(e) => setHc(e.target.checked)} /> alto contraste</label>
      <button className={btn} onClick={mount}>Montar isolado</button><button className={btn} onClick={() => { view.current?.unlock(); setState('active'); }}>Desbloquear</button>
      <button className={btn} onClick={() => view.current?.suspend()}>Suspender</button><button className={btn} onClick={() => view.current?.resume()}>Retomar</button><button className={btn} onClick={() => view.current?.terminate('manual')}>Terminar</button></div>
    <div className="text-[11px]">estado: {state} · sandbox=&quot;allow-scripts&quot;, origem opaca, CSP sem rede</div></div>
    <div className="grid gap-2"><div className={`${box} min-h-[280px]`} ref={host} /><pre className={pre}>{log.join('\n') || 'sem eventos'}</pre></div></div>;
}

export function Labs() {
  const [t, setT] = useState<'theme' | 'surface' | 'geometry' | 'isolation'>('theme');
  return <div><div className="flex gap-1 border-b border-line p-1">{(['theme', 'surface', 'geometry', 'isolation'] as const).map((k) => <button key={k} className={`${btn} ${t === k ? 'bg-accent text-white' : ''}`} onClick={() => setT(k)}>{({ theme: 'Theme Lab', surface: 'Surface Lab', geometry: 'Geometry Lab', isolation: 'Isolation Lab' })[k]}</button>)}</div>
    {t === 'theme' ? <ThemeLab /> : t === 'surface' ? <SurfaceLab /> : t === 'geometry' ? <GeometryLab /> : <IsolationLab />}</div>;
}
export default Labs;
