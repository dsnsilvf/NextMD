/**
 * Reference integration for a messaging application (no product specifics).
 * Security properties by construction:
 *  - Author, timestamp, "report" and the interaction switch are DOM built by the HOST outside the iframe; a document cannot draw over them (the iframe is a clipped, sized box inside the message body).
 *  - Every document is isolated (sandboxed iframe + Worker), lazy (mounted near the viewport) and under one host-wide live budget; the rest show a static preview.
 *  - Documents start LOCKED: no event reaches the application until the user presses the host-drawn "Enable interaction" button.
 *  - Only allowlisted event names can reach `onAction`, each also needing a broker grant given at unlock time; everything else is denied by default. Documents cannot pick their profile or any privilege.
 */
import { CapabilityBroker, ResourceBroker } from './broker';
import { LiveBudget, createLazyIsolatedView, registerDefaultCapabilities, type LazyView } from './parent';

export interface MessagingAssets { guestScript: string; guestCss?: string; workerScript: string }
export interface ChatMessage { id: string; author: string; time: string; source: string; width?: number; height?: number }
export interface MessagingOptions {
  container: HTMLElement; assets: MessagingAssets;
  /** The ONLY event names documents may emit to the application, and only after the user unlocks that message. */
  allowedEvents: string[];
  onAction(a: { messageId: string; name: string; payload: unknown }): void;
  onReport?(messageId: string): void;
  maxLive?: number; resources?: ResourceBroker;
}
export interface MessagingSurface { add(m: ChatMessage): HTMLElement; remove(id: string): void; destroy(): void; liveCount(): number }

export function createMessagingSurface(o: MessagingOptions): MessagingSurface {
  const broker = new CapabilityBroker();
  const resources = o.resources ?? new ResourceBroker();
  const budget = new LiveBudget(o.maxLive ?? 6);
  const byInstance = new Map<string, string>();                           // instanceId -> messageId
  registerDefaultCapabilities(broker, resources, (e) => { const mid = byInstance.get(e.instanceId); if (mid) o.onAction({ messageId: mid, name: e.name, payload: e.payload }); return { ok: true }; });
  const items = new Map<string, { root: HTMLElement; lazy: LazyView; instanceId?: string }>();
  const track = setInterval(() => { for (const it of items.values()) { const v = it.lazy.view; if (v && !it.instanceId) { it.instanceId = v.instanceId; byInstance.set(v.instanceId, [...items].find(([, x]) => x === it)![0]); } } }, 100);

  const add = (m: ChatMessage): HTMLElement => {
    const root = document.createElement('article'); root.setAttribute('data-message', m.id);
    const head = document.createElement('header');                         // host chrome: outside the document surface
    const who = document.createElement('strong'); who.textContent = m.author;
    const when = document.createElement('time'); when.textContent = m.time;
    const report = document.createElement('button'); report.type = 'button'; report.textContent = 'Report'; report.onclick = () => o.onReport?.(m.id);
    const enable = document.createElement('button'); enable.type = 'button'; enable.textContent = 'Enable interaction'; enable.setAttribute('data-host-unlock', '');
    head.append(who, ' ', when, ' ', report, ' ', enable);
    const body = document.createElement('div'); body.style.cssText = 'overflow:clip;contain:content;position:relative';
    root.append(head, body); o.container.appendChild(root);
    const lazy = createLazyIsolatedView({
      container: body, source: m.source, guestScript: o.assets.guestScript, guestCss: o.assets.guestCss, workerScript: o.assets.workerScript, broker, resources, budget, preview: '[interactive document]',
      documentId: m.id, config: { profile: 'untrusted', surface: { type: 'inline', width: m.width ?? 360, height: m.height ?? 200 }, allowedEvents: o.allowedEvents },
    });
    const it = { root, lazy } as { root: HTMLElement; lazy: LazyView; instanceId?: string }; items.set(m.id, it);
    enable.onclick = (ev) => {                                              // the ONLY place where a grant is created, driven by a trusted user gesture on host UI
      if (!ev.isTrusted || !it.lazy.view) return;
      for (const ev of o.allowedEvents) broker.grant('events.emit', ev, it.lazy.view.instanceId);
      it.lazy.view.unlock(); enable.disabled = true; enable.textContent = 'Interaction enabled';
    };
    return root;
  };
  return {
    add,
    remove(id) { const it = items.get(id); if (!it) return; it.lazy.destroy(); it.root.remove(); items.delete(id); },
    destroy() { clearInterval(track); for (const id of [...items.keys()]) this.remove(id); },
    liveCount: () => budget.size,
  };
}
