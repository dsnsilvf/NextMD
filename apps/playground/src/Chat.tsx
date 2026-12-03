import { useEffect, useMemo, useRef, useState } from 'react';
import { NextMDView } from '@nextmd/renderer-react';
import type { HostEvent, Instance, NextMD, SavedState } from '@nextmd/host';
import { examples } from './examples';

interface Msg { id: string; role: 'user' | 'ai'; text?: string; source?: string }
const btn = 'rounded-md border border-line bg-surface px-2 py-0.5 text-[11px] font-medium hover:bg-surface2';

/** A message document that exists only while visible: it is destroyed offscreen and restored (state included) when it returns. */
function LazyDoc({ nm, msg, saved, onEvent }: { nm: NextMD; msg: Msg; saved: Map<string, SavedState>; onEvent(e: HostEvent): void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [inst, setInst] = useState<Instance | null>(null);
  const [visible, setVisible] = useState(true);
  const [streaming, setStreaming] = useState(false);
  const height = useRef(120);
  const instRef = useRef<Instance | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(!!e?.isIntersecting), { rootMargin: '600px' });
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (visible && !instRef.current) {
      const i = nm.create({ id: msg.id, source: msg.source, restore: saved.get(msg.id), capabilities: 'full', onEvent });
      instRef.current = i; setInst(i);
    } else if (!visible && instRef.current && !streaming) {
      height.current = ref.current?.offsetHeight ?? height.current;
      saved.set(msg.id, instRef.current.getState());
      nm.destroy(msg.id); instRef.current = null; setInst(null);
    }
  }, [visible, nm, msg, saved, onEvent, streaming]);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); if (instRef.current) { saved.set(msg.id, instRef.current.getState()); nm.destroy(msg.id); instRef.current = null; } }, [nm, msg.id, saved]);

  const stream = () => {
    if (!msg.source) return;
    if (instRef.current) nm.destroy(msg.id);
    saved.delete(msg.id);
    const i = nm.create({ id: msg.id, capabilities: 'full', onEvent });
    instRef.current = i; setInst(i); setStreaming(true);
    const s = i.createStream(); let pos = 0;
    timer.current = setInterval(() => {
      s.write(msg.source!.slice(pos, pos + 7)); pos += 7;
      if (pos >= msg.source!.length) { clearInterval(timer.current!); s.finish(); setStreaming(false); }
    }, 40);
  };
  const remount = () => { if (!instRef.current) return; saved.set(msg.id, instRef.current.getState()); nm.destroy(msg.id); const i = nm.create({ id: msg.id, source: msg.source, restore: saved.get(msg.id), capabilities: 'full', onEvent }); instRef.current = i; setInst(i); };
  return (
    <div ref={ref} style={{ minHeight: inst ? undefined : height.current }}>
      {inst ? <NextMDView runtime={inst.runtime} /> : <div className="text-xs text-muted">(documento fora da tela — desmontado, estado salvo)</div>}
      {inst ? <div className="mt-2 flex gap-1.5 border-t border-line pt-2"><button className={btn} onClick={stream} disabled={streaming}>▶ streaming</button><button className={btn} onClick={remount}>↻ desmontar/remontar</button><span className="ml-auto font-mono text-[10px] text-muted">{msg.id}</span></div> : null}
    </div>
  );
}

export function Chat({ nm }: { nm: NextMD }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [pick, setPick] = useState('calculator');
  const [events, setEvents] = useState<HostEvent[]>([]);
  const saved = useMemo(() => new Map<string, SavedState>(), []);
  const n = useRef(0);
  const bottom = useRef<HTMLDivElement>(null);
  const onEvent = useMemo(() => (e: HostEvent) => setEvents((x) => [...x.slice(-19), e]), []);
  const add = (m: Omit<Msg, 'id'>) => setMsgs((x) => [...x, { ...m, id: `msg-${++n.current}` }]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);
  const ex = examples.filter((e) => e.id !== 'errors' && e.id !== 'streaming');
  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 space-y-4 overflow-auto p-4">
          {msgs.length === 0 ? <div className="mx-auto max-w-md pt-10 text-center text-sm text-muted">Modo chat: cada resposta da “IA” é um documento NextMD independente (estado, tema e ciclo de vida próprios). Adicione o mesmo exemplo duas vezes e interaja — os estados não se misturam. Role para longe e volte: o documento é desmontado e restaurado.</div> : null}
          {msgs.map((m) => (
            <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : ''}`}>
              <div className={`max-w-[min(100%,46rem)] rounded-2xl border border-line p-3 ${m.role === 'user' ? 'bg-accent text-white' : 'w-full bg-surface'}`}>
                {m.role === 'user' ? <div className="whitespace-pre-wrap text-sm">{m.text}</div> : <LazyDoc nm={nm} msg={m} saved={saved} onEvent={onEvent} />}
              </div>
            </div>
          ))}
          <div ref={bottom} />
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line bg-surface p-2">
          <input className="min-w-0 flex-1 rounded-md border border-line bg-bg px-3 py-1.5 text-sm outline-none focus:border-accent" placeholder="Mensagem…" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && text.trim()) { add({ role: 'user', text }); setText(''); } }} />
          <select aria-label="Exemplo" className="rounded-md border border-line bg-surface px-2 py-1.5 text-xs" value={pick} onChange={(e) => setPick(e.target.value)}>{ex.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}</select>
          <button className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white" onClick={() => add({ role: 'ai', source: examples.find((e) => e.id === pick)?.source })}>+ Resposta da IA</button>
        </div>
      </div>
      <aside className="max-h-48 w-full shrink-0 overflow-auto border-t border-line bg-surface p-3 text-xs md:max-h-none md:w-72 md:border-l md:border-t-0">
        <div className="mb-1 font-semibold uppercase tracking-wide text-muted">Eventos recebidos pelo app</div>
        {events.length === 0 ? <div className="text-muted">Interaja com um formulário que usa <code>emit</code>.</div> : [...events].reverse().map((e) => <div key={e.requestId + e.timestamp} className="mb-1.5 rounded border border-line p-1.5"><b className="font-mono text-accent">{e.name}</b> <span className="text-muted">de {e.instanceId}</span><pre className="m-0 font-mono text-[10px]">{JSON.stringify(e.payload)}</pre></div>)}
      </aside>
    </div>
  );
}
