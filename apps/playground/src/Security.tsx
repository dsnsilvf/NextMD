import type React from 'react';
import { useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import type { PermissionRequest } from '@nextmd/core';
import { createHost, type Instance, type LockMode, type NextMD, type RequestContext, type SecurityProfileName } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';

/**
 * Security lab. Everything here goes through the REAL SDK (`createHost`, `Instance.getPermissions / grant / revoke / lock / unlock`,
 * `onPermissionRequest`, `onSecurityViolation`, scheduler and governor snapshots): nothing is simulated in local component state.
 * The permission prompt below is HOST UI: it lives outside the document tree and shows the document's own text only as plain text.
 */
export type ProfileChoice = SecurityProfileName | 'legacy';
export interface SecConfig { profile: ProfileChoice; lock: LockMode | 'default'; patches: 'reanalyze' | 'reject-escalation'; allowEvents: string }
export const DEFAULT_SEC: SecConfig = { profile: 'legacy', lock: 'default', patches: 'reanalyze', allowEvents: '' };
export interface PendingRequest { req: PermissionRequest; info: RequestContext; at: number }

const conv = import.meta.glob('../../../examples/conversation/*.mdx2', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const PATCHES: Record<string, { label: string; text: string }> = {
  harmless: { label: 'Patch inofensivo (muda texto)', text: '@patch {\n  @set("inc", text="+1 (novo)")\n}' },
  emit: { label: 'Patch que adiciona emit("pay.now")', text: '@patch {\n  @insert(after="inc") {\n    @button("pagar", click=emit("pay.now", { amount: 10 }))\n  }\n}' },
  timer: { label: 'Patch que adiciona @timer', text: '@patch {\n  @insert(into="box") {\n    @timer(fps=10, tick=n++)\n  }\n}' },
  image: { label: 'Patch que carrega imagem externa', text: '@patch {\n  @insert(after="box") {\n    @image("https://img.example.com/track.png", alt="x")\n  }\n}' },
};
const risk: Record<string, string> = { none: 'text-muted', low: 'text-ok', medium: 'text-warn', high: 'text-err' };
const btn = 'rounded border border-line bg-surface px-2 py-0.5 text-[11px] hover:bg-surface2';

/** Re-render on runtime changes, gate changes and a slow heartbeat (for counters that change without events). */
function useLive(inst: Instance) {
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useSyncExternalStore((l) => inst.runtime.subscribe(l), () => inst.runtime.getVersion());
  useEffect(() => { const off = inst.runtime.gate.subscribe(() => bump()); const t = setInterval(bump, 500); return () => { off(); clearInterval(t); }; }, [inst]);
}

export function SecurityLab({ nm, inst, sec, setSec, requests, resolve, preview }: { nm: NextMD; inst: Instance; sec: SecConfig; setSec: (c: SecConfig) => void; requests: PendingRequest[]; resolve: (r: PendingRequest) => void; /** the live document: it must stay mounted here, otherwise it is `unmounted` and inert */ preview: React.ReactNode }) {
  useLive(inst);
  const st = inst.getSecurityState();
  const perms = inst.getPermissions();
  const requested = inst.getRequestedPermissions();
  const diag = inst.diagnostics.filter((d) => /permission|blocked|capab|escalation|timer-limit|events-throttled|handler-disabled/.test(d.code));
  const [patch, setPatch] = useState('emit');
  const [patchOut, setPatchOut] = useState('');
  const gov = nm.governor.snapshot();
  const mine = gov.perDocument.find((d) => d.id === inst.id);
  const d = inst.runtime.dispatcher.stats;
  const rs = inst.runtime.resources;
  const sel = 'rounded border border-line bg-surface px-1.5 py-0.5 text-xs';
  const section = 'rounded-lg border border-line bg-surface p-3';
  const h = 'mb-2 text-xs font-semibold uppercase tracking-wide text-muted';

  return (
    <div className="space-y-3 p-4 text-sm">
      <div className={section} aria-label="Documento">{preview}</div>
      <div className={section}>
        <div className={h}>Perfil de segurança (configuração do HOST, nunca do documento)</div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label>Perfil <select aria-label="Perfil" className={sel} value={sec.profile} onChange={(e) => setSec({ ...sec, profile: e.target.value as ProfileChoice })}>
            <option value="legacy">sem configuração (legado: tudo liberado)</option>
            <option value="preview">preview (estático, somente leitura)</option>
            <option value="untrusted">untrusted (travado, deny por padrão)</option>
            <option value="trusted">trusted (autor conhecido)</option>
            <option value="custom">custom (tudo negado até conceder)</option>
          </select></label>
          <label>Interaction Lock inicial <select aria-label="Lock inicial" className={sel} value={sec.lock} onChange={(e) => setSec({ ...sec, lock: e.target.value as SecConfig['lock'] })}>
            {['default', 'initial', 'locked', 'unlocked', 'manual'].map((m) => <option key={m}>{m}</option>)}
          </select></label>
          <label>Patches <select aria-label="Política de patches" className={sel} value={sec.patches} onChange={(e) => setSec({ ...sec, patches: e.target.value as SecConfig['patches'] })}><option>reanalyze</option><option>reject-escalation</option></select></label>
          <label>Eventos externos permitidos (allowlist) <input aria-label="Allowlist de eventos" className={`${sel} w-52`} placeholder="ex.: contact.submit, status.ping" value={sec.allowEvents} onChange={(e) => setSec({ ...sec, allowEvents: e.target.value })} /></label>
        </div>
        <p className="mt-2 text-[11px] text-muted">Mudar o perfil recria a instância (o estado do documento é preservado). Sem allowlist, nenhum evento externo sai em perfis configurados.</p>
      </div>

      <div className={section}>
        <div className={h}>Interaction Lock e ciclo de vida</div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span>Perfil efetivo: <b data-testid="sec-profile">{st.profile}</b>{st.configured ? '' : ' (legado)'}</span>
          <span>Estado: <b data-testid="sec-lifecycle">{st.lifecycle}</b></span>
          <span>Bloqueio: <b data-testid="sec-locked">{st.lock.locked ? 'travado' : 'liberado'}</b> ({st.lock.mode}{st.lock.lockable ? '' : ', permanente'})</span>
          <button className={btn} onClick={() => inst.unlock()} disabled={!st.lock.locked}>Liberar interação</button>
          <button className={btn} onClick={() => inst.lock()} disabled={st.lock.locked}>Travar</button>
          <button className={btn} onClick={() => (inst.lifecycle === 'suspended' ? inst.resume() : inst.suspend())}>{inst.lifecycle === 'suspended' ? 'Retomar' : 'Suspender'}</button>
          <button className={btn} onClick={() => inst.revokeAll()}>Revogar tudo</button>
        </div>
        <p className="mt-1 text-[11px] text-muted">Liberar não concede permissões privilegiadas: apenas deixa de bloquear o que a política já permite.</p>
      </div>

      {requests.length ? (
        <div className="rounded-lg border-2 border-warn bg-surface p-3" role="alertdialog" aria-label="Pedido de permissão (interface do host)">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-warn">Interface do host — pedido de permissão</div>
          {requests.map((r) => (
            <div key={r.req.id} className="mb-2 rounded border border-line p-2 text-xs">
              <div>Documento <code>{r.info.docId}</code> · versão {r.info.version} · impressão <code>{r.info.fingerprint}</code> · perfil {r.info.profile}</div>
              <ul className="my-1 list-disc pl-5">
                {r.req.items.map((it, i) => (
                  <li key={i}><b>{it.permission}</b> <span className={risk[it.risk]}>({it.risk})</span>
                    {it.events?.length ? <> eventos: {it.events.join(', ')}</> : null}{it.resources?.length ? <> recursos: {it.resources.join(', ')}</> : null}{it.dynamic ? <> + alvos só conhecidos em execução</> : null}
                    <div className="text-muted">{it.why}</div>
                    {it.documentNote ? <div className="text-muted">Justificativa escrita pelo documento (NÃO verificada): “{it.documentNote}”</div> : null}
                  </li>
                ))}
              </ul>
              <button className={btn} onClick={() => { r.req.approve(); resolve(r); }}>Permitir (escopo pedido)</button>{' '}
              <button className={btn} onClick={() => { r.req.approve({ ttlMs: 30_000 }); resolve(r); }}>Permitir por 30 s</button>{' '}
              <button className={btn} onClick={() => { r.req.deny(); resolve(r); }}>Negar</button>{' '}
              <button className={btn} onClick={() => { r.req.deny({ remember: true }); resolve(r); }}>Negar e lembrar</button>
            </div>
          ))}
        </div>
      ) : null}

      <div className={section}>
        <div className={h}>Permissões — solicitadas × concedidas</div>
        <div className="mb-2 flex flex-wrap gap-2 text-xs">
          <button className={btn} onClick={() => inst.requestPermissions()}>Revisar permissões solicitadas…</button>
          <span className="text-muted">{requested.length ? `Solicitadas: ${requested.map((r) => r.permission).join(', ')}` : 'O documento não usa nada além de renderizar.'}</span>
        </div>
        <table className="w-full text-left text-xs" aria-label="Permissões">
          <thead className="text-muted"><tr><th>Permissão</th><th>Risco</th><th>Pedida</th><th>Política</th><th>Efetivo</th><th>Concessões</th><th /></tr></thead>
          <tbody>
            {perms.map((p) => {
              const q = requested.find((r) => r.permission === p.permission);
              return (
                <tr key={p.permission} className="border-t border-line align-top" data-perm={p.permission}>
                  <td className="py-1 font-mono">{p.permission}{!p.available ? ' (reservada)' : ''}</td>
                  <td className={risk[p.risk]}>{p.risk}</td>
                  <td>{q ? `${q.declared ? 'declarou' : ''}${q.declared && q.used ? ' + ' : ''}${q.used ? 'usa' : ''}${q.dynamic ? ' (dinâmico)' : ''}` : '—'}</td>
                  <td>{p.policy}</td>
                  <td data-testid={`eff-${p.permission}`} className={p.effective === 'allow' ? 'text-ok' : 'text-err'}>{p.effective === 'allow' ? 'permitido' : p.reason}</td>
                  <td>{p.grants.map((g) => `${g.events?.join('|') ?? g.resources?.join('|') ?? 'total'}${g.expiresAt ? ' ⏱' : ''}${g.uses !== undefined ? ` ×${g.uses}` : ''}`).join('; ') || '—'}</td>
                  <td className="whitespace-nowrap">
                    {p.available && p.permission !== 'render' ? <>
                      <button className={btn} onClick={() => inst.grant(p.permission, q && (q.events.length || q.resources.length) ? { events: q.events.length ? q.events : undefined, resources: q.resources.length ? q.resources : undefined } : {})}>Conceder</button>{' '}
                      <button className={btn} onClick={() => inst.grant(p.permission, { uses: 1 })}>1 uso</button>{' '}
                      <button className={btn} onClick={() => inst.revoke(p.permission)}>Revogar</button>{' '}
                      <button className={btn} onClick={() => inst.revoke(p.permission, { deny: true })}>Negar</button>
                    </> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className={section}>
          <div className={h}>Operações bloqueadas ({st.violations.total})</div>
          <ul className="max-h-40 overflow-auto text-xs" aria-label="Operações bloqueadas">
            {st.violations.recent.slice().reverse().map((v, i) => <li key={i} className="border-b border-line py-0.5"><span className="text-err">{v.type}</span> {v.permission ?? ''} · {v.reason}{v.count > 1 ? ` ×${v.count}` : ''}{v.detail ? <span className="text-muted"> · {v.detail}</span> : null}</li>)}
            {!st.violations.recent.length ? <li className="text-muted">nada bloqueado até agora</li> : null}
          </ul>
        </div>
        <div className={section}>
          <div className={h}>Agendador, governador e despachante</div>
          <dl className="grid grid-cols-2 gap-x-3 text-xs" aria-label="Monitor de recursos">
            <dt>Timers ativos (doc / global)</dt><dd data-testid="timers">{inst.runtime.activeTimers} / {gov.global.timers}</dd>
            <dt>Animações (doc / global)</dt><dd data-testid="animations">{mine?.animations ?? 0} / {gov.global.animations}</dd>
            <dt>Tarefas no agendador</dt><dd>{nm.scheduler.size} · disparadas {nm.scheduler.stats.fired} · adiadas {nm.scheduler.stats.deferred}</dd>
            <dt>Recusas do governador</dt><dd>{mine?.refused ?? 0}</dd>
            <dt>Atualizações de view</dt><dd>{mine?.updates ?? 0} · agrupadas {mine?.coalescedUpdates ?? 0}</dd>
            <dt>Eventos: executados / agrupados / descartados</dt><dd>{d.ran} / {d.coalesced} / {d.dropped} (disjuntor {d.tripped})</dd>
            <dt>Requisições pendentes</dt><dd>{inst.runtime.pendingRequests}</dd>
            <dt>Recursos: em cache / pendentes / negados</dt><dd>{rs.size} / {rs.pendingCount} / {rs.stats.denied}</dd>
            <dt>Documentos ativos no host</dt><dd>{gov.documents}</dd>
          </dl>
        </div>
      </div>

      <div className={section}>
        <div className={h}>Patch que acrescenta capacidade</div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select aria-label="Patch" className={sel} value={patch} onChange={(e) => setPatch(e.target.value)}>{Object.entries(PATCHES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
          <button className={btn} onClick={() => { const r = inst.applyPatch(PATCHES[patch]!.text); setPatchOut(r.ok ? `aplicado (versão ${r.version})` : `rejeitado: ${r.diagnostics.map((x) => x.message).join('; ')}`); }}>Aplicar</button>
          <button className={btn} onClick={() => { const ok = inst.undo(); setPatchOut(ok ? 'desfeito' : 'nada para desfazer'); }}>Desfazer</button>
          <span data-testid="patch-out" className="text-muted">{patchOut}</span>
        </div>
        <pre className="mt-2 overflow-auto rounded bg-surface2 p-2 text-[11px]">{PATCHES[patch]!.text}</pre>
        <p className="text-[11px] text-muted">Use os exemplos “seg-09” (ids <code>box</code>/<code>inc</code>) ou qualquer documento com esses ids. O patch é reanalisado antes de valer: autorizações que não cobrem o novo conteúdo são invalidadas.</p>
      </div>

      <div className={section}>
        <div className={h}>Diagnósticos de segurança</div>
        <ul className="text-xs" aria-label="Diagnósticos de segurança">{diag.map((x, i) => <li key={i}><span className="text-warn">{x.code}</span> linha {x.span.start.line}: {x.message}</li>)}{!diag.length ? <li className="text-muted">nenhum</li> : null}</ul>
        <details className="mt-2 text-xs"><summary className="cursor-pointer text-muted">Auditoria (últimas {st.audit.length})</summary><ul>{st.audit.slice().reverse().map((a) => <li key={a.seq}><code>{a.kind}</code> {a.permission ?? ''} {a.reason ?? a.detail ?? ''}</li>)}</ul></details>
      </div>

      <ConversationLab />
    </div>
  );
}

/** Three independent documents, three profiles, one host (one scheduler, one governor): a "conversation" where any member is a stranger. */
function ConversationLab() {
  const nm = useMemo(() => createHost({ trustSyntheticEvents: false, legacyUnrestricted: true }), []);
  const [log, setLog] = useState<string[]>([]);
  const add = (s: string) => setLog((l) => [...l.slice(-19), s]);
  const insts = useRef<Instance[] | null>(null);
  if (!insts.current) {
    const files = Object.entries(conv).sort(([a], [b]) => a.localeCompare(b));
    const cfgs: object[] = [{ security: { profile: 'preview' } }, { security: { profile: 'untrusted', interactionLock: 'unlocked' } }, { security: { profile: 'trusted' }, events: ['poll.vote'] }];
    insts.current = files.map(([, source], i) => nm.create({ source, ...(cfgs[i] ?? {}), onEvent: (e) => { add(`mensagem ${i + 1} emitiu ${e.name}`); setTimeout(() => insts.current?.[i]?.respond(e.requestId, { data: { ok: true } }), 300); }, onSecurityViolation: (v) => add(`mensagem ${i + 1}: bloqueado ${v.permission ?? ''} (${v.reason})`) }));
  }
  useEffect(() => () => nm.destroyAll(), [nm]);
  const labels = ['preview (estranho)', 'untrusted (local)', 'trusted (enquete)'];
  return (
    <div className="rounded-lg border border-line bg-surface p-3">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Conversa com documentos independentes (host único, agendador e governador compartilhados)</div>
      <div className="space-y-2" aria-label="Conversa">
        {insts.current.map((i, k) => <Message key={i.id} inst={i} n={k + 1} label={labels[k] ?? ''} />)}
      </div>
      <ul className="mt-2 text-[11px] text-muted" aria-label="Log da conversa">{log.map((l, n) => <li key={n}>{l}</li>)}</ul>
    </div>
  );
}

function Message({ inst, n, label }: { inst: Instance; n: number; label: string }) {
  useLive(inst);
  const locked = inst.getSecurityState().lock.locked;
  return (
    <div className="rounded-lg border border-line p-2" data-message={n}>
      <div className="mb-1 flex items-center gap-2 text-[11px] text-muted"><b>Mensagem {n}</b> {label} · {locked ? 'travado' : 'liberado'}
        <button className="rounded border border-line px-1.5" onClick={() => (locked ? inst.unlock() : inst.lock())}>{locked ? 'liberar' : 'travar'}</button></div>
      <NextMDView runtime={inst.runtime} />
    </div>
  );
}
