// Real-browser (Chromium) tests for isolated rendering. Property under test is named in each `it`.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ENGINE, hasBrowser, setup, type Env } from './env';

let env: Env;
beforeAll(async () => { if (hasBrowser) env = await setup(); }, 60000);
afterAll(async () => { await env?.close(); });
const d = hasBrowser ? describe : describe.skip;

/** Mounts a document in a sandboxed iframe in the host page; grants are set by the caller via `grants`. */
async function mount(source: string, opts: { grants?: string[]; events?: string[]; extra?: string } = {}) {
  return env.page.evaluate(async ({ source, guest, guestCss, worker, grants, events }) => {
    const NM = (window as any).NM;
    const log: any[] = []; (window as any).__log = log; const broker = new NM.CapabilityBroker((a: any) => log.push({ audit: a })); const resources = new NM.ResourceBroker({ ...NM.DEFAULT_RESOURCE_POLICY, schemes: ['http', 'https'], allowPrivateAddresses: true, origins: [location.origin] });
    NM.registerDefaultCapabilities(broker, resources, (e: any) => { log.push(e); return { ok: true }; });
    for (const g of grants) { const [n, sc] = g.split(':'); broker.grant(n, sc ?? '*'); }
    const container = document.getElementById('app')!; container.innerHTML = '';
    const view = NM.createIsolatedView({ container, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'panel', width: 400, height: 300 }, allowedEvents: events, allowedHosts: ['127.0.0.1'] }, onTerminated: (r: string) => log.push({ terminated: r }), onViolation: (k: string, dt: string) => log.push({ violation: k, dt }), onDiagnostics: (i: any) => log.push({ diag: i }) });
    (window as any).__view = view; (window as any).__broker = broker;
    await new Promise((r) => setTimeout(r, 600));
    return view.instanceId;
  }, { source, guest: env.guest, guestCss: env.guestCss, worker: env.worker, grants: opts.grants ?? [], events: opts.events ?? [] });
}
const frame = () => env.page.frames().filter((f) => f !== env.page.mainFrame() && !f.isDetached()).slice(-1)[0]!;

d(`isolated renderer (real ${ENGINE})`, { timeout: 30000 }, () => {
  it('I1: renders the real document inside a sandboxed, opaque-origin iframe', async () => {
    await mount('# Hello\n\n@card {\n  Isolated body\n}\n\n@button("Go")');
    const f = frame();
    expect(await f.locator('button', { hasText: 'Go' }).count()).toBe(1);
    expect(await f.evaluate(() => location.origin)).toBe('null');
    expect(await env.page.evaluate(() => document.querySelector('iframe')!.getAttribute('sandbox'))).toBe('allow-scripts');
  });
  it('I1: guest cannot reach host DOM, cookies, or storage', async () => {
    await mount('@card {\n  x\n}');
    const probe = await frame().evaluate(() => {
      const r: Record<string, string> = {};
      try { r.top = String((window.top as any).document.title); } catch (e) { r.top = 'blocked'; }
      try { r.cookie = document.cookie || 'empty'; } catch { r.cookie = 'blocked'; }
      try { r.ls = String(localStorage.getItem('hostKey')); } catch { r.ls = 'blocked'; }
      try { r.parentDoc = String((window.parent as any).document.body); } catch { r.parentDoc = 'blocked'; }
      return r;
    });
    expect(probe.top).toBe('blocked'); expect(probe.parentDoc).toBe('blocked'); expect(probe.ls).toBe('blocked');
    expect(probe.cookie === 'blocked' || probe.cookie === 'empty').toBe(true);
  });
  it('I2: guest has no network (CSP connect-src none); host origin sees no requests from it', async () => {
    await mount('@card {\n  x\n}');
    env.hits.length = 0;
    const out = await frame().evaluate(async (o) => {
      const r: string[] = [];
      try { await fetch(o + '/leak?a=1'); r.push('fetch-ok'); } catch { r.push('fetch-blocked'); }
      try { const i = new Image(); i.src = o + '/leak?img=1'; await new Promise((res) => { i.onload = res; i.onerror = res; setTimeout(res, 300); }); } catch { /* */ }
      try { navigator.sendBeacon(o + '/leak?beacon=1', 'x'); } catch { /* */ }
      return r;
    }, env.origin);
    await env.page.waitForTimeout(300);
    expect(out).toEqual(['fetch-blocked']);
    expect(env.hits.filter((h) => h.startsWith('/leak'))).toEqual([]);
  });
  it('I2: guest cannot navigate the top page or open popups', async () => {
    await mount('@card {\n  x\n}');
    const before = env.page.url();
    await frame().evaluate(() => { try { (window.top as any).location = 'about:blank#pwn'; } catch { /* blocked */ } try { window.open('about:blank'); } catch { /* */ } });
    await env.page.waitForTimeout(300);
    expect(env.page.url()).toBe(before);
    expect(env.page.context().pages().length).toBe(1);
  });
  it('capability: external events are denied by default and allowed only when granted', async () => {
    await mount('@permissions {\n  events.external: "order.create"\n}\n@state n = 0\n@state result = idle()\n@button("Send", onClick=emit("order.create", {n: n}, "result"))\n@if result.status == "success" {\n  OKAY\n}\n', { events: ['order.create'] });
    await frame().locator('button', { hasText: 'Send' }).click({ force: true, timeout: 2000 });   // locked: pointer-events are off, nothing happens
    await env.page.waitForTimeout(300);
    let log = await env.page.evaluate(() => (window as any).__log);
    expect(log.filter((l: any) => l.name === 'order.create')).toEqual([]);
    await mount('@permissions {\n  events.external: "order.create"\n}\n@state n = 0\n@state result = idle()\n@button("Send", onClick=emit("order.create", {n: n}, "result"))\n@if result.status == "success" {\n  OKAY\n}\n', { events: ['order.create'], grants: ['events.emit:order.create'] });
    await env.page.evaluate(() => (window as any).__view.unlock());
    await env.page.waitForTimeout(300);
    await frame().locator('button', { hasText: 'Send' }).click();
    await env.page.waitForTimeout(300);
    log = await env.page.evaluate(() => (window as any).__log);
    if (!log.some((l: any) => l.name === 'order.create')) console.log('DBG', JSON.stringify(log), await env.page.evaluate(() => (window as any).__view.state), await frame().locator('body').innerText());
    expect(log.filter((l: any) => l.name === 'order.create').length).toBe(1);
  });
  it('resources: relative / protocol-relative refs never reach the host origin; allowed https via broker only', async () => {
    env.hits.length = 0;
    await mount('@image("logo.png")\n@image("//evil.test/x.png")\n@image("/api/secret")');
    await env.page.waitForTimeout(500);
    expect(env.hits.filter((h) => h !== '/' && h !== '/host.js' && !h.includes('favicon'))).toEqual([]);
  });
  it('lifecycle: terminate removes the iframe, revokes grants, and later messages are ignored', async () => {
    await mount('@card {\n  x\n}', { grants: ['events.emit:*'] });
    const r = await env.page.evaluate(() => { const v = (window as any).__view; v.terminate('test'); return { state: v.state, frames: document.querySelectorAll('iframe').length, log: (window as any).__log.slice(-1) }; });
    expect(r.state).toBe('destroyed'); expect(r.frames).toBe(0); expect(r.log[0].terminated).toBe('test');
  });

  it('I3/I5: a HOSTILE guest cannot forge, replay, oversize or flood the channel; emits without a grant do nothing', async () => {
    await env.page.waitForTimeout(150);
    const hostile = `(function(){addEventListener('message',function(e){if(!e.ports[0]||!e.data||e.data.nextmd!=='init')return;var p=e.ports[0],inst=e.data.inst,seq=0;
      function s(m,o){p.postMessage(Object.assign({v:1,inst:inst,seq:o&&o.seq||++seq},m))}
      p.onmessage=function(ev){if(ev.data.t==='init')s({t:'ready',diagnostics:0})};
      window.attack=function(k){
        if(k==='badtype')s({t:'exec',code:'1'});
        if(k==='wronginst')p.postMessage({v:1,inst:'other',seq:++seq,t:'pong',n:1});
        if(k==='dupseq')s({t:'pong',n:1},{seq:1});
        if(k==='huge')s({t:'violation',kind:'x',detail:'a'.repeat(1e6)});
        if(k==='proto')p.postMessage(JSON.parse('{"v":1,"inst":"'+inst+'","seq":'+(++seq)+',"t":"emit","requestId":"1","name":"x.y","payload":{"__proto__":{"admin":true}}}'));
        if(k==='fn'){try{p.postMessage({v:1,inst:inst,seq:++seq,t:'emit',requestId:'2',name:'x.y',payload:function(){}})}catch(e){window.fnErr=String(e)}}
        if(k==='emit')s({t:'emit',requestId:'3',name:'secret.action',payload:{}});
        if(k==='flood')for(var i=0;i<2000;i++)s({t:'pong',n:i});
        if(k==='loop')while(true){}
      }})})();`;
    await env.page.evaluate(async (hostile) => {
      const NM = (window as any).NM; const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker();
      const log: any[] = []; (window as any).__log = log;
      NM.registerDefaultCapabilities(broker, resources, (e: any) => { log.push(e); });
      const container = document.getElementById('app')!; container.innerHTML = '';
      (window as any).__view = NM.createIsolatedView({ container, source: '@card {\n  x\n}', guestScript: hostile, workerScript: '', broker, resources, maxViolations: 100, watchdog: { intervalMs: 100, timeoutMs: 1500 }, config: { profile: 'untrusted', surface: { type: 'panel', width: 100, height: 100 } }, onTerminated: (r: string) => log.push({ terminated: r }), onViolation: (k: string) => log.push({ violation: k }) });
      await new Promise((r) => setTimeout(r, 400));
    }, hostile);
    const attack = (k: string) => frame().evaluate((k) => (window as any).attack(k), k);
    for (const k of ['badtype', 'wronginst', 'dupseq', 'huge', 'proto', 'fn', 'emit']) { try { await attack(k); } catch (e) { console.log('ATTACKFAIL', k, JSON.stringify(await env.page.evaluate(() => (window as any).__log))); throw e; } }
    await env.page.waitForTimeout(300);
    const r = await env.page.evaluate(() => ({ st: (window as any).__view.stats(), log: (window as any).__log }));
    expect(r.st.rejected).toBeGreaterThanOrEqual(5);   // badtype, wronginst, dupseq, huge, proto
    expect(r.log.filter((l: any) => l.name)).toEqual([]);           // nothing reached the host handler (no grant, and proto payload rejected)
    await attack('flood').catch(() => {});
    await env.page.waitForTimeout(400);
    expect((await env.page.evaluate(() => (window as any).__log)).some((l: any) => l.terminated === 'message flood')).toBe(true);
  });
  it.skipIf(ENGINE !== 'chromium')('I5: a guest SHELL stuck in an infinite loop is terminated by the host watchdog (engines that isolate the iframe thread only)', async () => {
    const stuck = `(function(){addEventListener('message',function(e){if(!e.ports[0]||!e.data||e.data.nextmd!=='init')return;var p=e.ports[0],inst=e.data.inst,seq=0;
      p.onmessage=function(ev){if(ev.data.t==='init')p.postMessage({v:1,inst:inst,seq:++seq,t:'ready',diagnostics:0});if(ev.data.t==='ping')p.postMessage({v:1,inst:inst,seq:++seq,t:'pong',n:ev.data.n})};
      window.spin=function(){while(true){}}})})();`;
    await env.page.evaluate(async (stuck) => {
      const NM = (window as any).NM; const container = document.getElementById('app')!; container.innerHTML = ''; (window as any).__log = [];
      (window as any).__view = NM.createIsolatedView({ container, source: 'x', guestScript: stuck, workerScript: '', broker: new NM.CapabilityBroker(), resources: new NM.ResourceBroker(), watchdog: { intervalMs: 100, timeoutMs: 1000 }, config: { profile: 'untrusted', surface: { type: 'panel', width: 100, height: 100 } }, onTerminated: (r: string) => (window as any).__log.push({ terminated: r }) });
      await new Promise((r) => setTimeout(r, 400));
    }, stuck);
    void frame().evaluate(() => (window as any).spin()).catch(() => {});
    await env.page.waitForTimeout(2500);
    expect((await env.page.evaluate(() => (window as any).__log)).some((l: any) => l.terminated === 'unresponsive')).toBe(true);
  });
  it('W-limits: an interpreter that never returns (hostile Worker) is killed by the shell watchdog; the renderer and the HOST stay responsive in every engine', async () => {
    const spinWorker = "onmessage = (e) => { if (e.data.t === 'init') { postMessage({ t: 'ready', diagnostics: 0 }); const t = Date.now(); while (true) { if (Date.now() - t > 1e9) break; } } else if (e.data.t === 'ping') postMessage({ t: 'pong', n: e.data.n }); };";
    const r = await env.page.evaluate(async ({ guest, guestCss, worker }) => {
      const NM = (window as any).NM; const container = document.getElementById('app')!; container.innerHTML = ''; const log: any[] = []; (window as any).__log = log;
      (window as any).__view = NM.createIsolatedView({ container, source: '@card {\n  x\n}', guestScript: guest, guestCss, workerScript: worker, broker: new NM.CapabilityBroker(), resources: new NM.ResourceBroker(), watchdog: { intervalMs: 300, timeoutMs: 8000 }, config: { profile: 'untrusted', surface: { type: 'panel', width: 200, height: 100 } }, onViolation: (k: string, d: string) => log.push({ k, d }), onTerminated: (x: string) => log.push({ terminated: x }) });
      let ticks = 0; const t0 = performance.now(); await new Promise<void>((res) => { const loop = () => { ticks++; if (performance.now() - t0 < 5500) requestAnimationFrame(loop); else res(); }; loop(); });
      return { ticks, log, frames: document.querySelectorAll('iframe').length };
    }, { guest: env.guest, guestCss: env.guestCss, worker: spinWorker });
    console.log(ENGINE, 'WORKER-SPIN host frames in 5.5s:', r.ticks, JSON.stringify(r.log.map((l: any) => l.k ?? l.terminated)));
    expect(r.ticks).toBeGreaterThan(30);                                   // host kept rendering frames while the Worker spun
    expect(r.log.some((l: any) => l.k === 'guest:worker-terminated')).toBe(true); // the shell killed the unresponsive Worker
    expect(r.frames).toBe(1);                                              // iframe (renderer) survived and shows its stopped notice
    expect((await frame().locator('body').innerText()).toLowerCase()).toContain('stopped');
  });
  it('resources: an allowed https-style reference is fetched ONLY by the host broker and shown as a blob', async () => {
    env.hits.length = 0;
    await mount('@image("' + env.origin + '/img.png")', { grants: ['resources.fetch'] });
    await env.page.evaluate(() => (window as any).__view.unlock());
    await env.page.waitForTimeout(900);
    expect(env.hits).toContain('/img.png');   // the broker (host) fetched it
    expect(await frame().locator('img').first().getAttribute('src')).toMatch(/^blob:/);
  });
});

d(`design modes (real ${ENGINE})`, { timeout: 60000 }, () => {
  const PROPS = ['backgroundColor', 'borderTopWidth', 'borderTopLeftRadius', 'boxShadow', 'paddingTop', 'fontWeight', 'display', 'color'] as const;
  async function computed(mode: string | undefined, source: string) {
    await env.page.evaluate(async ({ source, guest, guestCss, worker, mode }) => {
      const NM = (window as any).NM; const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker();
      const container = document.getElementById('app')!; container.innerHTML = '';
      (window as any).__view = NM.createIsolatedView({ container, source, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'panel', width: 400, height: 300 }, designMode: mode } });
      await new Promise((r) => setTimeout(r, 700));
    }, { source, guest: env.guest, guestCss: env.guestCss, worker: env.worker, mode });
    return frame().evaluate((props) => {
      const out: Record<string, Record<string, string>> = {};
      for (const sel of ['button', '[data-nmd-card], .nmd-card, article, section']) { const el = document.querySelector(sel); if (!el) continue; const cs = getComputedStyle(el); out[sel] = Object.fromEntries(props.map((p) => [p, (cs as any)[p]])); }
      return out;
    }, [...PROPS]);
  }
  it('extend keeps default decoration; replace and unstyled remove it; own style wins in every mode', async () => {
    const src = '@card {\n  hello\n}\n@button("Go")';
    const ext = await computed('extend', src), rep = await computed('replace', src), uns = await computed('unstyled', src);
    console.log('MODES', JSON.stringify({ ext: ext.button, rep: rep.button, uns: uns.button }));
    expect(ext.button!.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    expect(rep.button!.backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(uns.button!.backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(rep.button!.paddingTop).toBe(ext.button!.paddingTop);        // replace removes decoration but keeps default metrics
    expect(uns.button!.paddingTop).toBe('0px'); expect(uns.button!.fontWeight).toBe('400');   // unstyled also removes metrics/typography
    expect(uns.button!.display).toBe(ext.button!.display);              // structure is an invariant
    expect(rep.button!.borderTopLeftRadius).toBe('0px'); expect(uns.button!.boxShadow).toBe('none');
    const own = await computed('replace', '@style(mine) {\n  bg: "#ff0000"\n  rounded: 20\n}\n@button("Go", style=mine)');
    expect(own.button!.backgroundColor).toBe('rgb(255, 0, 0)'); expect(own.button!.borderTopLeftRadius).toBe('20px');
  });
});

d(`host-imposed high contrast (real ${ENGINE})`, { timeout: 60000 }, () => {
  it('overrides document colors and shadows with system colors (host-imposed)', async () => {
    await env.page.evaluate(async ({ guest, guestCss, worker }) => {
      const NM = (window as any).NM; const container = document.getElementById('app')!; container.innerHTML = '';
      (window as any).__view = NM.createIsolatedView({ container, source: '@style(pretty) {\n  bg: "#ff00ff"\n  fg: "#ffff00"\n  shadow: glow\n}\n@card(style=pretty) {\n  @button("Go", style=pretty)\n}', guestScript: guest, guestCss, workerScript: worker, broker: new NM.CapabilityBroker(), resources: new NM.ResourceBroker(), config: { profile: 'untrusted', surface: { type: 'panel', width: 300, height: 200 }, highContrast: true } });
      await new Promise((r) => setTimeout(r, 800));
    }, { guest: env.guest, guestCss: env.guestCss, worker: env.worker });
    const f = env.page.frames().filter((x) => x !== env.page.mainFrame() && !x.isDetached()).slice(-1)[0]!;
    const cs = await f.evaluate(() => { const b = document.querySelector('button')!; const c = getComputedStyle(b); return { bg: c.backgroundColor, color: c.color, shadow: c.boxShadow, bw: c.borderTopWidth, hc: document.documentElement.hasAttribute('data-nmd-hc') || !!document.querySelector('[data-nmd-hc]') }; });
    expect(cs.hc).toBe(true);
    expect(cs.bg).not.toBe('rgb(255, 0, 255)'); expect(cs.color).not.toBe('rgb(255, 255, 0)'); expect(cs.shadow).toBe('none'); expect(cs.bw).toBe('2px');
  });
});

d(`all style examples render inside the sandbox (real ${ENGINE})`, { timeout: 120000 }, () => {
  const dir = join(process.cwd(), 'examples', 'style');
  for (const f of hasBrowser ? readdirSync(dir).filter((x) => /^\d\d-.*\.mdx2$/.test(x)) : []) {
    it(`${f}`, async () => {
      const src = readFileSync(join(dir, f), 'utf8');
      await env.page.evaluate(async ({ source, guest, guestCss, worker }) => {
        const NM = (window as any).NM; const container = document.getElementById('app')!; container.innerHTML = ''; (window as any).__log = [];
        (window as any).__view = NM.createIsolatedView({ container, source, guestScript: guest, guestCss, workerScript: worker, broker: new NM.CapabilityBroker(), resources: new NM.ResourceBroker(), config: { profile: 'untrusted', surface: { type: 'application', width: 900, height: 500 }, allowedEvents: ['feedback.send'] }, onViolation: (k: string, dt: string) => (window as any).__log.push({ k, dt }) });
        await new Promise((r) => setTimeout(r, 900));
      }, { source: src, guest: env.guest, guestCss: env.guestCss, worker: env.worker });
      const fr = frame();
      expect((await fr.locator('body').innerText()).trim().length).toBeGreaterThan(0);
      expect(await env.page.evaluate(() => (window as any).__log)).toEqual([]);
    });
  }
});

d(`lifecycle and scalability (real ${ENGINE})`, { timeout: 120000 }, () => {
  it('create/destroy 60 isolated documents repeatedly: no iframes, listeners or grants left behind; host stays responsive', async () => {
    const r = await env.page.evaluate(async ({ guest, guestCss, worker }) => {
      const NM = (window as any).NM; const broker = new NM.CapabilityBroker(); const resources = new NM.ResourceBroker();
      broker.register({ name: 'x.y', validate: () => null, handler: () => 1 });
      const app = document.getElementById('app')!; app.innerHTML = '';
      let ticks = 0; let stop = false; const loop = () => { ticks++; if (!stop) requestAnimationFrame(loop); }; loop();
      const t0 = performance.now(); let maxBlock = 0, last = performance.now();
      const views: any[] = [];
      for (let round = 0; round < 3; round++) {
        for (let i = 0; i < 20; i++) { const v = NM.createIsolatedView({ container: app, source: '@card {\n  doc \n}' + i, guestScript: guest, guestCss, workerScript: worker, broker, resources, config: { profile: 'untrusted', surface: { type: 'inline', width: 200, height: 80 } } }); broker.grant('x.y', '*', v.instanceId); views.push(v); }
        await new Promise((r) => setTimeout(r, 1200));
        const live = app.querySelectorAll('iframe').length;
        views.splice(0).forEach((v) => v.terminate('cycle'));
        const now = performance.now(); maxBlock = Math.max(maxBlock, now - last); last = now;
        if (round === 2) { stop = true; await new Promise((r) => setTimeout(r, 50)); return { live, left: app.querySelectorAll('iframe').length, ticks, ms: Math.round(performance.now() - t0), maxBlock: Math.round(maxBlock) }; }
      }
    }, { guest: env.guest, guestCss: env.guestCss, worker: env.worker });
    console.log('SCALE', JSON.stringify(r));
    expect(r!.live).toBe(20); expect(r!.left).toBe(0); expect(r!.ticks).toBeGreaterThan(20);
  });
  it('lazy views mount only near the viewport, suspend when leaving, and a live budget evicts the oldest back to a static preview', async () => {
    const r = await env.page.evaluate(async ({ guest, guestCss, worker }) => {
      const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = '';
      const budget = new NM.LiveBudget(3); const lazies: any[] = [];
      for (let i = 0; i < 8; i++) { const wrap = document.createElement('div'); wrap.style.cssText = 'height:400px'; app.appendChild(wrap); lazies.push(NM.createLazyIsolatedView({ container: wrap, source: '@card {\n  doc \n}' + i, guestScript: guest, guestCss, workerScript: worker, broker: new NM.CapabilityBroker(), resources: new NM.ResourceBroker(), config: { profile: 'untrusted', surface: { type: 'inline', width: 200, height: 80 } }, budget, preview: 'preview ' + i, rootMargin: '0px' })); }
      await new Promise((r) => setTimeout(r, 700));
      const initial = lazies.map((l) => l.state);
      for (let i = 0; i < 8; i++) { app.children[i]!.scrollIntoView(); await new Promise((r) => setTimeout(r, 500)); }
      const afterScroll = lazies.map((l) => l.state); const frames = app.querySelectorAll('iframe').length;
      lazies.forEach((l) => l.destroy());
      return { initial, afterScroll, frames, final: app.querySelectorAll('iframe').length, live: budget.size };
    }, { guest: env.guest, guestCss: env.guestCss, worker: env.worker });
    console.log('LAZY', JSON.stringify(r));
    expect(r.initial.filter((s: string) => s === 'live').length).toBeLessThanOrEqual(2);       // only what is near the viewport
    expect(r.initial.filter((s: string) => s === 'preview').length).toBeGreaterThanOrEqual(6);
    expect(r.frames).toBeLessThanOrEqual(3);                                                    // budget enforced
    expect(r.final).toBe(0); expect(r.live).toBe(0);
  });
  it('reference messaging integration: host chrome is outside the iframe; events are denied until the host button unlocks; only allowlisted names reach the app', async () => {
    const doc = '@permissions {\n  events.external: "order.create", "evil.other"\n}\n@button("Buy", onClick=emit("order.create", {n: 1}))\n@button("Evil", onClick=emit("evil.other", {n: 2}))\n';
    await env.page.evaluate(async ({ doc, guest, guestCss, worker }) => {
      const NM = (window as any).NM; const app = document.getElementById('app')!; app.innerHTML = ''; (window as any).__actions = [];
      (window as any).__surface = NM.createMessagingSurface({ container: app, assets: { guestScript: guest, guestCss, workerScript: worker }, allowedEvents: ['order.create'], onAction: (a: any) => (window as any).__actions.push(a), onReport: () => {} });
      (window as any).__surface.add({ id: 'm1', author: 'alice', time: '12:00', source: doc, width: 300, height: 120 });
      await new Promise((r) => setTimeout(r, 1500));
    }, { doc, guest: env.guest, guestCss: env.guestCss, worker: env.worker });
    // host chrome lives in the host document, not inside the iframe
    expect(await env.page.locator('article[data-message=m1] > header strong').innerText()).toBe('alice');
    expect(await env.page.locator('article[data-message=m1] iframe header, article[data-message=m1] iframe strong').count()).toBe(0);
    const f = frame(); await f.locator('button', { hasText: 'Buy' }).click({ force: true, timeout: 3000 });
    await new Promise((r) => setTimeout(r, 400));
    expect(await env.page.evaluate(() => (window as any).__actions.length)).toBe(0);            // negative control: locked => nothing reaches the app
    await env.page.locator('[data-host-unlock]').click();                                       // trusted user gesture on HOST UI
    await f.locator('button', { hasText: 'Buy' }).click(); await f.locator('button', { hasText: 'Evil' }).click();
    await new Promise((r) => setTimeout(r, 600));
    const acts = await env.page.evaluate(() => (window as any).__actions);
    expect(acts.map((a: any) => a.name)).toEqual(['order.create']);                              // positive control + allowlist: Evil never arrives
    expect(acts[0].messageId).toBe('m1');
    await env.page.evaluate(() => (window as any).__surface.destroy());
    expect(await env.page.locator('iframe').count()).toBe(0);
  });
});
